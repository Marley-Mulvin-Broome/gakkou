#!/usr/bin/env python3
"""Minimal MCP stdio client for ElevenLabs TTS.

Lets the shell (and the agent) drive the official `elevenlabs-mcp` server
directly, without waiting for an editor restart. Talks JSON-RPC over stdio to
`uvx --from elevenlabs-mcp elevenlabs-mcp`.

Examples
--------
    python scripts/mcp_tts.py voices
    python scripts/mcp_tts.py say --text "神社に参拝します。" --out audio/sanpai.mp3
    python scripts/mcp_tts.py say --text "..." --voice-id <id> --out x.mp3

Auth: reads ELEVENLABS_API_KEY, or the file named by ELEVENLABS_ENV_FILE
(default ~/.config/opencode/elevenlabs.env).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

SERVER_CMD = ["uvx", "--from", "elevenlabs-mcp", "elevenlabs-mcp"]
DEFAULT_VOICE_ID = os.environ.get("ELEVENLABS_VOICE_ID", "cgSgspJ2msm6clMCkdW9")
DEFAULT_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
ENV_FILE = Path(
    os.environ.get("ELEVENLABS_ENV_FILE", Path.home() / ".config/opencode/elevenlabs.env")
)


def load_key() -> str:
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if key:
        return key
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("ELEVENLABS_API_KEY="):
                return line.split("=", 1)[1].strip().strip("'\"")
    raise SystemExit(
        "ELEVENLABS_API_KEY is not set. Put it in "
        f"{ENV_FILE} as ELEVENLABS_API_KEY=... (chmod 600) or export it."
    )


class MCP:
    def __init__(self, env: dict[str, str]):
        self.proc = subprocess.Popen(
            SERVER_CMD,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
            env=env,
        )
        self._id = 0

    def _send(self, payload: dict) -> None:
        assert self.proc.stdin
        self.proc.stdin.write(json.dumps(payload) + "\n")
        self.proc.stdin.flush()

    def _read(self, want_id: int, timeout: float = 180.0) -> dict:
        assert self.proc.stdout
        deadline = time.time() + timeout
        while time.time() < deadline:
            line = self.proc.stdout.readline()
            if not line:
                err = self.proc.stderr.read() if self.proc.stderr else ""
                raise SystemExit(f"MCP server closed the stream.\n{err}")
            line = line.strip()
            if not line.startswith("{"):
                continue  # server banner noise
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue
            if msg.get("id") == want_id:
                return msg
        raise SystemExit("timed out waiting for MCP response")

    def request(self, method: str, params: dict | None = None) -> dict:
        self._id += 1
        msg_id = self._id
        self._send({"jsonrpc": "2.0", "id": msg_id, "method": method, "params": params or {}})
        out = self._read(msg_id)
        if "error" in out:
            raise SystemExit(f"MCP error: {out['error']}")
        return out.get("result", {})

    def initialize(self) -> dict:
        result = self.request(
            "initialize",
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "gakkou", "version": "1.0"},
            },
        )
        self._send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        return result

    def close(self) -> None:
        try:
            if self.proc.stdin:
                self.proc.stdin.close()
            self.proc.terminate()
            self.proc.wait(timeout=10)
        except Exception:
            self.proc.kill()

    def __enter__(self) -> "MCP":
        self.initialize()
        return self

    def __exit__(self, *exc) -> None:
        self.close()


def make_env(key: str, base_path: Path) -> dict[str, str]:
    env = dict(os.environ)
    env["ELEVENLABS_API_KEY"] = key
    env["ELEVENLABS_MCP_OUTPUT_MODE"] = "files"
    env["ELEVENLABS_MCP_BASE_PATH"] = str(base_path)
    return env


def text_of(result: dict) -> str:
    chunks = []
    for item in result.get("content", []):
        if isinstance(item, dict) and item.get("type") == "text":
            chunks.append(item.get("text", ""))
    return "\n".join(chunks)


def cmd_voices(args) -> int:
    key = load_key()
    with MCP(make_env(key, Path(args.out_dir).resolve())) as mcp:
        tools = [t["name"] for t in mcp.request("tools/list").get("tools", [])]
        print("tools:", ", ".join(tools))
        if args.search:
            res = mcp.request(
                "tools/call", {"name": "search_voices", "arguments": {"search": args.search}}
            )
        else:
            res = mcp.request("tools/call", {"name": "search_voices", "arguments": {}})
        print(text_of(res))
        for item in res.get("content", []):
            if isinstance(item, dict) and item.get("type") == "resource":
                print(item.get("resource", {}).get("text", "")[:800])
    return 0


def cmd_say(args) -> int:
    key = load_key() if args.engine != "edge" else ""
    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)

    if args.engine == "edge" or (args.engine == "auto" and is_edge_voice(args.voice_id)):
        _say_via_edge(args, out)
        return 0

    # The server writes into base_path; generate there, then move into place.
    staging = out.parent / ".mcp-staging"
    staging.mkdir(exist_ok=True)

    arguments: dict = {
        "text": args.text,
        "language": args.language,
        "output_directory": str(staging),
        "output_format": args.format,
    }
    if args.voice_id:
        arguments["voice_id"] = args.voice_id
    if args.voice_name:
        arguments["voice_name"] = args.voice_name
    if args.model:
        arguments["model_id"] = args.model

    try:
        _say_via_mcp(key, args, arguments, staging, out)
    except SystemExit as exc:
        message = str(exc)
        needs_lookup = args.voice_id or args.voice_name
        if not (args.direct or (needs_lookup and "voices_read" in message)):
            raise
        print("falling back to the REST endpoint (voice lookup unavailable)", file=sys.stderr)
        _say_via_rest(key, args, out)
    return 0


def is_edge_voice(voice_id: str) -> bool:
    """Edge TTS voices look like ja-JP-KeitaNeural."""
    return bool(re.fullmatch(r"[a-z]{2}-[A-Z]{2}-\w+Neural", voice_id or ""))


def _say_via_edge(args, out: Path) -> None:
    voice = args.voice_id or "ja-JP-KeitaNeural"
    cmd = [
        "uvx",
        "edge-tts",
        "--voice", voice,
        "--text", args.text,
        "--write-media", str(out),
    ]
    if args.rate:
        cmd += ["--rate", args.rate]
    if args.pitch:
        cmd += ["--pitch", args.pitch]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
    print(f"wrote {out} ({out.stat().st_size} bytes) via edge-tts, voice {voice}")


def _say_via_mcp(key: str, args, arguments: dict, staging: Path, out: Path) -> None:
    with MCP(make_env(key, staging)) as mcp:
        try:
            result = mcp.request(
                "tools/call", {"name": "text_to_speech", "arguments": arguments}
            )
        except SystemExit:
            raise
        txt = text_of(result)
        if "voices_read" in txt or "missing_permissions" in txt:
            raise SystemExit(txt)
        print(txt)
        for item in result.get("content", []):
            if isinstance(item, dict) and item.get("type") == "resource":
                uri = item.get("resource", {}).get("uri", "")
                if uri.startswith("file://"):
                    Path(uri[7:]).replace(out)
                    print(f"wrote {out} ({out.stat().st_size} bytes)")
                    return
        produced = sorted(staging.glob("*.mp3"))
        if not produced:
            raise SystemExit("no audio produced")
        produced[-1].replace(out)
        print(f"wrote {out} ({out.stat().st_size} bytes)")


def _say_via_rest(key: str, args, out: Path) -> None:
    import urllib.request

    voice = args.voice_id or DEFAULT_VOICE_ID
    url = (
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}"
        f"?output_format={args.format}"
    )
    body = {
        "text": args.text,
        "model_id": args.model or DEFAULT_MODEL,
        "language_code": args.language,
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
            "style": 0.0,
            "use_speaker_boost": True,
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={"xi-api-key": key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        out.write_bytes(resp.read())
    print(f"wrote {out} ({out.stat().st_size} bytes) via REST, voice {voice}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("voices", help="list tools and search voices")
    p.add_argument("--search", default="")
    p.add_argument("--out-dir", default="/tmp/opencode/tts")
    p.set_defaults(func=cmd_voices)

    p = sub.add_parser("say", help="generate speech for one line of text")
    p.add_argument("--text", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--voice-id", default="")
    p.add_argument("--voice-name", default="")
    p.add_argument("--model", default="")
    p.add_argument("--language", default="ja")
    p.add_argument("--format", default="mp3_44100_128")
    p.add_argument(
        "--engine",
        default="auto",
        choices=["auto", "elevenlabs", "edge"],
        help="auto: use edge-tts for xx-XX-*Neural voices, ElevenLabs otherwise",
    )
    p.add_argument("--rate", default="", help="edge-tts rate, e.g. -5%%")
    p.add_argument("--pitch", default="", help="edge-tts pitch, e.g. -2Hz")
    p.add_argument(
        "--direct",
        action="store_true",
        help="skip the MCP and call the REST endpoint (needed when the key lacks voices_read)",
    )
    p.add_argument("--out-dir", default="/tmp/opencode/tts", help=argparse.SUPPRESS)
    p.set_defaults(func=cmd_say)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
