# Course Sharing over the LAN — Design & Implementation Plan

> Status: **planned, not implemented** (2026-12-06).
> Scope: a new `share` app plus the core network/transfer plumbing it needs.
> Decisions below were confirmed with the product owner.

## 1. Summary

Add a **Share** app to gakkou that lets two gakkou instances on the same local
network exchange a course. One person opens a pairing session, the other sees
them in a nearby list, both confirm a short code, the sender picks a course and
a scope (**curriculum**, **progress**, or **both** — both by default), and the
receiver imports it as a new course (or merges progress into an identical
existing course) and can continue from the sender's current lesson.

Confirmed decisions:

- **Discovery**: mDNS auto-discovery, with manual `host:port` fallback.
- **Pairing**: 6-digit code plus a derived SAS, with explicit confirmation on
  both ends (X25519-secured session; see §7.2).
- **Import**: new copy by default; merge into an identical existing course is
  offered explicitly.
- **Default scope**: curriculum + progress + practice mastery.

The feature is split into:

- **Domain/data work** in `state/curriculum.py`: a versioned course bundle and
  `export-bundle` / `import-bundle` commands. The CLI stays the single writer of
  `state/*.json`.
- **Networking** in `gakkou-core`: a lazily-started sidecar HTTP listener,
  pairing/session handling, mDNS discovery, and manual address fallback. This
  listener is **separate from the SvelteKit UI port** so the rest of the app
  (answers, workspaces, settings) is never exposed to the LAN.
- **UI** in `apps/share`: pairing, nearby peers, scope selection, incoming
  offers, import/merge preview, transfer history, and a home widget.

## 2. Goals

1. **Open to pair** from the Share app. While open, the instance advertises
   itself on the LAN and shows a short-lived 6-digit code.
2. **Discover peers** that are also looking to pair, using mDNS, with a manual
   `host:port` fallback for networks that block multicast.
3. **Pair deliberately**: the initiator enters the peer's code; the code owner
   explicitly accepts the request. No data moves before both sides confirm.
4. **Choose what to share** per transfer:
   - Curriculum content (lessons, assignments, practice module definitions).
   - Progress (lesson/assignment completion, scores, knowledge checks, history).
   - Practice mastery (streaks, mastery, attempt history).
   - Default for "both" is content + progress + practice mastery.
5. **Receive and continue**: the receiver previews the offer, imports it, and
   the course opens with the sender's completed lessons, assignment state and
   mastery intact. The next pending lesson is the point to pick up from.
6. **Never overwrite silently**: default import is a new copy; merging is an
   explicit, compatibility-checked option.
7. **No code transfer**: question-type JS/Svelte modules are never auto-installed
   from a peer; missing types are reported as warnings.
8. Keep the current invariants: CLI is the single state writer, apps import from
   `$lib`, no core domain logic beyond registration/plumbing.

## 3. Non-goals (v1)

- Internet/cloud relay or sync between networks. LAN only.
- Multi-user accounts or per-user progress in one installation.
- Editing a received course before import.
- Transferring `answer.md`, personal notes, or large reference assets
  (slides/PDFs) by default. A later opt-in "include course files" can add them.
- Transferring question-type code or custom Svelte components.
- Full TLS / certificate management (see §10 for the threat model and the
  hardening path). v1 uses a pairing code + X25519/SAS session with signed,
  encrypted messages; there are no bearer tokens on the wire.
- Windows-specific packaging; the app already targets a local Node runtime.

## 4. User experience

### 4.1 Screens

| Route | Purpose |
|---|---|
| `/app/share` | Status card (offline / pairing open / connected), nearby peer list, pending requests, recent transfers. |
| `/app/share/send` | Pick a course and scope, review the summary, send. |
| `/app/share/inbox` | Incoming offers with preview and import/merge/decline. |
| `/app/share/history` | Recent sends/receives with status and target course. |
| `/app/share/settings` | Display name, share port (display), identity reset, discovery help. |

A **`share.status`** widget is added to the home grid (small): pairing state,
nearby count, pending offers. It fetches `/app/share/api/state` (apps mount
under `/app/<id>`) and this endpoint returns a **passive snapshot** without
starting the listener.

### 4.2 Sender flow

```
Share app
  └─ [Open to pair]
       ├─ code shown: 482 913        (5-minute expiry, refresh)
       ├─ "Looking for gakkou clients…"
       └─ nearby list: Alice's laptop · Bob's PC · Add by address…
            └─ choose a peer
                 └─ [Connect] → enter that peer's code (shown on their screen)
                      └─ both screens show the same 6-digit SAS
                           ├─ codes match → both confirm
                           └─ codes differ → abort
                                └─ Connected
                                     └─ [Send a course]
                                     ├─ course picker
                                     ├─ scope: [x] Curriculum  [x] Progress  [x] Practice mastery
                                     ├─ summary: 42 lessons, 42 assignments, 4 modules, 18/42 complete
                                     └─ Send → progress → "Imported by Bob as math1231-algebra-shared"
```

### 4.3 Receiver flow

```
Share app
  └─ nearby list shows "Alice's laptop — open to pair"
       └─ [Connect] → enter 482 913
            └─ both compare the derived SAS and confirm
                 └─ Connected
                      └─ incoming offer appears
                           ├─ course: MATH1231 Algebra
                           ├─ from: Alice's laptop
                           ├─ scope: curriculum + progress + practice
                           ├─ target: math1231-algebra-shared (new copy)
                           ├─ warnings: 0
                           └─ [Import as new course] [Merge…] [Decline]
                                └─ Imported → [Open course]
```

### 4.4 Pairing rules

- `Open to pair` creates a pairing session with a **6-digit code**, valid for
  **5 minutes**. The code is shown only in the local UI, never in mDNS.
- A peer may request pairing with the code. The host sees
  "**Bob's PC** wants to pair" with the peer's name and address; the host must
  click **Accept** (or **Decline**).
- The code authorizes the request, but it is **not** the only proof. The
  handshake derives a **6-digit SAS** that both screens display; both users
  compare it and confirm. Only then is the session active. A spoofed mDNS peer
  produces different SAS values and is rejected.
- The typed code is sent as a keyed tag (HMAC over the X25519 secret), not in
  cleartext, so a passive sniffer cannot simply reuse it.
- The typed **pairing code** and the derived **security code (SAS)** are
  different values; label them distinctly in the UI so users do not compare the
  wrong digits.
- On confirm, **both sides** close their pairing sessions (advertising stops) and
  hold directional session keys. Reopen to pair with someone else.
- Five failed code attempts per pairing/IP rotate the code and apply
  exponential backoff; the session is not globally killed by one attacker.
- Sessions end when either instance closes the app, clicks **Disconnect**, or
  after 2 hours of inactivity / 8 hours absolute.

### 4.5 Scope semantics

The UI exposes three checkboxes; "both" is the default:

| Scope | Includes | Notes |
|---|---|---|
| **Curriculum** | Curriculum metadata, lesson definitions (`id/title/core_idea/type/units/requires/combines` and course metadata), assignment titles/triggers and `README.md` bodies, practice `modules.json`. | Required when importing as a new copy. |
| **Progress** | Lesson status/completion dates, knowledge-check results, Anki IDs, content summaries, assignment status/scores, pace (optional), history. | Can be sent alone to merge into an existing identical course. |
| **Practice mastery** | `state/<id>.practice.json`: module status, streak, best streak, attempts, history, threshold. | Sub-option of progress; on by default. |

- **New copy**: curriculum must be on. Progress is optional.
- **Merge**: only progress is applied; content must be compatible (see §8).
- **Progress-only** sends are allowed, but the receiver can import them only if
  it already has an identical course (same id and content hash); otherwise the
  preview says so and offers to ask the sender for the content.
- `answer.md`, extra workspace files, and reference assets are **not** sent in
  v1. The preview lists this explicitly.

## 5. Architecture

### 5.1 Why a separate listener?

gakkou currently runs its SvelteKit UI on localhost. Exposing that port to the
LAN just to share a course would also expose assignment answers, workspaces and
every other local route. Instead, the sharing service opens a **second HTTP
listener on its own port** (default `4747`) that serves only the small sharing
protocol. The SvelteKit UI stays local.

The listener lives **inside the same Node process** as the core, started lazily
by a singleton module. This avoids a separate daemon, IPC, and an extra proxy
layer, while still isolating the network surface at the port level.

```
┌────────────────────────── gakkou-core process ──────────────────────────┐
│                                                                          │
│  SvelteKit UI (localhost:5173 / 3000)                                    │
│   /app/share/...  ──────────────┐                                       │
│                                 │ direct function calls                  │
│  apps/share routes ─────────────┤                                       │
│                                 ▼                                       │
│  src/lib/server/share/service.ts  (singleton on globalThis)            │
│   ├─ pairing sessions + codes                                            │
│   ├─ peer registry + manual peers                                        │
│   ├─ transfer/offer store + staging                                      │
│   ├─ mDNS advertise/browse (bonjour-service)                             │
│   └─ node:http listener on 0.0.0.0:4747  ──── LAN ────► peer listener     │
│                                                                          │
│  curriculum.py wrappers ── spawn ──► state/curriculum.py                 │
│                                        (export-bundle / import-bundle)  │
└──────────────────────────────────────────────────────────────────────────┘
```

- The listener binds `0.0.0.0` but only responds under `/gakkou/v1/*`.
- The UI is never bound to the LAN by this feature. (If the user separately runs
  `vite --host`, that is their choice and unrelated.)
- Production hosting needs a stable Node server. `adapter-auto` is effectively
  a no-op on a bare Linux box (it only warns and emits nothing), so sharing
  must **degrade gracefully** ("sharing unavailable: run the Node build") when
  the runtime is not a long-lived Node process. For production, switch to
  `@sveltejs/adapter-node@^5.5.8` (the Kit-2-compatible line; 6.x requires
  SvelteKit 3) and run with `HOST=127.0.0.1` for the UI; the share listener binds
  independently. adapter-node defaults `HOST=0.0.0.0`, so put
  `HOST=127.0.0.1` in the start script and warn/refuse if the UI is bound to a
  non-loopback address.
- Dev works without adapter changes because the singleton lives in the Vite SSR
  process.
- **HMR safety**: store the *entire* service object (state maps, HTTP server,
  bonjour handles) on `globalThis` under a `Symbol`, not a module-level `let`.
  Vite can replace the module instance on edit while the old listener keeps its
  old closures; returning the global object prevents duplicate sessions and
  peer registries. Route every import through `$lib/server/share/service` (never
  a relative path) so one module id is used.

### 5.2 Lifecycle

1. The Share app's server load calls `getShareService()`.
2. The service starts the sidecar listener if not already running. It is idle
   (no pairing, minimal unauthenticated `/info`) until **Open to pair**.
3. **Open to pair** creates a pairing session and starts mDNS advertising.
4. **Close** stops advertising and invalidates the code; established sessions
   stay until disconnected or timeout.
5. On `SIGINT`/`SIGTERM` (and best-effort `process.on('exit')`), close the HTTP
   server and mDNS browser. Do **not** rely on `beforeExit`: the listening socket
   keeps the loop alive, so it never fires. Register with `process.once` and
   cooperate with adapter-node's own shutdown handlers. On `EADDRINUSE`, try
   `4748…4759` and advertise the actual port.
6. Advertising continues while pairing is open even if the Share page is
   closed (the code expires after 5 minutes). The home widget reads a **passive**
   snapshot and never starts the listener just because the home page loaded; it
   shows "Sharing off" until the app is opened.
7. When there is no pairing session and no established session, close the
   listener after a 10-minute idle TTL; the next Share app load restarts it. This
   keeps the LAN port closed when sharing is not in use.

### 5.3 New/changed files

```
state/curriculum.py                                  + export-bundle, import-bundle, lock, validation
gakkou-core/package.json                             + bonjour-service
gakkou-core/svelte.config.js                         adapter-node (production prerequisite; see §5.1)
gakkou-core/src/hooks.server.ts                       NEW  CSP/security headers + cleanup; no listener start
gakkou-core/src/lib/share/protocol.ts                NEW  wire types, versions, scope (client-safe)
gakkou-core/src/lib/share/bundle.ts                  NEW  bundle types + runtime validation (client-safe)
gakkou-core/src/lib/server/share/identity.ts         NEW  instance id/name, .gakkou paths
gakkou-core/src/lib/server/share/pairing.ts          NEW  codes, requests, sessions
gakkou-core/src/lib/server/share/peers.ts            NEW  discovered/manual peer registry
gakkou-core/src/lib/server/share/discovery.ts        NEW  mDNS advertise/browse
gakkou-core/src/lib/server/share/transfers.ts        NEW  offers, staging, import
gakkou-core/src/lib/server/share/http.ts             NEW  tiny router, auth, body limits
gakkou-core/src/lib/server/share/service.ts          NEW  singleton + local API
gakkou-core/src/lib/server/shareCli.ts               NEW  CLI wrappers
gakkou-core/src/lib/server/state.ts                  + course summaries for export
gakkou-core/src/lib/markdown/safe.ts                  NEW  escape raw HTML / restrict URLs
gakkou-core/src/lib/widgets/manifest.ts              type-only import for the passive widget
gakkou-core/gakkou.config.json                       + share.status widget
gakkou-core/.gitignore                              + .gakkou/
apps/share/manifest.json                             NEW
apps/share/src/routes/+page.svelte                   NEW  status + peers
apps/share/src/routes/+page.server.ts                NEW
apps/share/src/routes/api/state/+server.ts           NEW  polling snapshot
apps/share/src/routes/send/+page.svelte              NEW
apps/share/src/routes/inbox/+page.svelte             NEW
apps/share/src/routes/history/+page.svelte           NEW
apps/share/src/routes/settings/+page.svelte          NEW
apps/share/src/routes/_components/*.svelte           NEW
apps/share/src/widgets/ShareWidget.svelte            NEW
gakkou-core/src/lib/share/*.test.ts                   NEW  protocol/bundle unit tests
gakkou-core/src/lib/server/share/*.test.ts            NEW  service/pairing/merge unit tests
gakkou-core/e2e/share.spec.ts                         NEW  two-instance UI/transfer test
```

Runtime data (per-instance, gitignored):

```
<CURRICULUM_STATE_ROOT>/.gakkou/        # or GAKKOU_SHARE_ROOT
├── identity.json        # persistent instance_id, alias (generated once)
├── settings.json        # UI-editable alias/port preference
├── peers.json           # manual + completed pairing peers
├── transfers.json       # counts + alias only (no scores/history)
├── imports.json         # receiver-computed idempotency keys
└── incoming/<uuid>.json # staged bundles, 0600, 1h TTL
```

Add `.gakkou/` to `.gitignore` (root and/or `gakkou-core`). Rooting it under
`CURRICULUM_STATE_ROOT` (not `cwd`) keeps two test instances distinct and
survives `node build` being launched from another directory. Create the
directory `0700`, files `0600`, and `identity.json` with `O_EXCL` so two
processes cannot mint different ids.

### 5.4 Configuration

| Var / file | Purpose | Default |
|---|---|---|
| `GAKKOU_SHARE_PORT` | Share listener port. `0` = ephemeral (integration tests). | `4747` (fallback 4748–4759) |
| `GAKKOU_SHARE_BIND` | Bind address (use `127.0.0.1` for local-only tests). | `0.0.0.0` |
| `GAKKOU_SHARE_NAME` | Display alias override. | generated alias (`Gakkou device 4c1e`) |
| `GAKKOU_SHARE_ROOT` | Runtime directory for identity/peers/incoming. Must be per-instance. | `<CURRICULUM_STATE_ROOT>/.gakkou` |
| `GAKKOU_SHARE_NO_MDNS` | Disable mDNS (tests/CI). | unset |
| `CURRICULUM_STATE_ROOT` | State root used by both the TS helpers and `curriculum.py`. | `<repo>/state` |
| `GAKKOU_PRACTICE_ROOT` | Practice modules root, shared with the TS loader. | `<state>/../practice` |
| `GAKKOU_WORKSPACE_ROOT` | Assignment workspace root for the CLI. | `<state>/workspace` |
| `.gakkou/settings.json` | UI-editable display name/port preference. | generated |

The UI writes only `.gakkou/settings.json`; a port change takes effect on the
next app start. `state/curriculum.py` must honor `CURRICULUM_STATE_ROOT`,
`GAKKOU_PRACTICE_ROOT`, and `GAKKOU_WORKSPACE_ROOT` so e2e and packaged runs can
isolate every root.

## 6. Discovery

Use [`bonjour-service`](https://www.npmjs.com/package/bonjour-service)
(1.4.4, updated 2026-07-28; pure JS over `multicast-dns`, no native build).

### 6.1 Advertisement

Service type: `gakkou`, protocol `tcp`. `bonjour-service` expands this to
`_gakkou._tcp.local`; pass `{ type: 'gakkou', protocol: 'tcp' }` to both
`publish()` and `find()` (do **not** pass `'_gakkou._tcp'` — it becomes
`__gakkou._tcp._tcp.local`).

| TXT key | Value |
|---|---|
| `proto` | `1` |
| `pid` | **ephemeral** pairing-session id while open (public, not the code) |
| `alias` | sanitized display alias (user-chosen, not the OS hostname) |
| `pairing` | `1` while open, omitted/`0` when idle |
| `addrs` | optional comma-separated LAN IPv4 addresses (fallback for multi-NIC/SRV issues) |
| `port` | actual share port |

Only advertise while pairing is open. Publishing stops on close, expiry, or
process exit. Do not put the persistent instance id, course names/counts, app
version, or the code in TXT records. Use a default import
(`import Bonjour from 'bonjour-service'`) and pass the constructor error callback
so `EACCES`/`EADDRINUSE` cannot crash the process; keep it in `dependencies`
(adapter-node externalizes runtime deps).

### 6.2 Browsing

- Start the browser when the Share app is opened; stop it when leaving the app
  for more than 10 minutes and no pairing/session is active.
- Key discovered peers by the **ephemeral pairing id + address**, update
  alias/addresses on each `up` event, expire entries after 60 seconds without an
  update, and cap the registry size. The persistent instance id becomes known
  only after a signed session is established.
- Filter the UI to `pairing=1` ("looking to pair"). Show known/paired peers in a
  separate section with a **Connect** action. Never let a spoofed mDNS `up` event
  silently replace a saved manual peer's address; show "address changed" and
  require re-pairing.
- If binding multicast fails, show a one-line warning and keep manual mode.
  Do not persist mDNS-only peers; persist only manual entries and completed
  pairings.

### 6.3 Manual fallback

- **Add by address** accepts `host` or `host:port` (default `4747`).
- The service calls `GET /gakkou/v1/info` with a 3-second timeout, validates the
  protocol, and adds the peer to the registry with `source: manual`.
- Manual peers are persisted in `<GAKKOU_SHARE_ROOT>/peers.json` and shown even
  when mDNS is blocked.
- Discovery help text: same Wi-Fi/LAN, firewall allows the share port, AP
  isolation disabled.

## 7. Protocol

Base path: `/gakkou/v1`. JSON bodies, `Content-Type: application/json`.
Bundle bodies may be gzip-encoded.

### 7.1 Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/info` | none | While idle: `{proto:1, ok:true}` only. While open: pairing id/expiry + alias; no course data, no persistent ids. |
| `GET` | `/pair/:pairingId/challenge` | none | Returns `pk_host`, `nonce_host`, expiry for the ephemeral X25519 exchange. |
| `POST` | `/pair/:pairingId/requests` | code tag | Start pairing: client ephemeral key, nonce, `code_tag`, alias, share port. No bearer token. |
| `GET` | `/pair/:pairingId/requests/:requestId` | request id* | Poll status and retrieve the host's acceptance MAC. |
| `POST` | `/pair/:pairingId/requests/:requestId/confirm` | request id* | Client confirms the SAS match; host's Accept sets the other flag. |
| `GET` | `/courses` | session MAC | Course summaries (future pull flow); optional in v1. |
| `POST` | `/offers` | session MAC | Create an offer: metadata only. Returns a receiver-issued `upload_id` + byte cap. |
| `PUT` | `/offers/:uploadId/bundle` | session MAC | Upload the encrypted, gzip-compressed bundle. |
| `GET` | `/offers/:uploadId` | session MAC | Sender polls status (`pending/accepted/declined/imported/failed`). |
| `POST` | `/offers/:uploadId/result` | session MAC | Receiver reports the final import result to the sender. |
| `POST` | `/session/close` | session MAC | Disconnect and revoke keys on both sides. |

\* Request ids are 32-byte CSPRNG capabilities; unknown pairing/request ids
return a uniform 404. The poll endpoint leaks only status to someone holding the
request id.

**Transport**: all session requests are signed with a per-direction HMAC
(§7.4); offer bodies are encrypted with AES-256-GCM. There are **no reusable
bearer tokens on the wire**.

### 7.2 Pairing sequence (X25519 + SAS)

```
A (code owner)                              B (initiator)
  Open to pair
    pairing_id, code, expiry,
    sk_A/pk_A, nonce_A
    start listener + mDNS
                                          discover A (mDNS / manual)
                                          GET /info -> pairing open
                                          GET /pair/:id/challenge
                                            <- { pk_A, nonce_A, expires_at }
                                          generate sk_B/pk_B, nonce_B
                                          k = HKDF-SHA256(
                                                X25519(sk_B, pk_A),
                                                salt="gakkou/v1",
                                                info=pairing_id|pk_A|pk_B|nonce_A|nonce_B)
                                          sas = 6 digits of HKDF(k, "sas")
                                          session_id = HMAC(HKDF(k,"sid"),
                                                           transcript)[:16]
                                          code_tag = HMAC(HKDF(k,"code"),
                                                          "gakkou-pair"|pairing_id|code)
                                          POST /pair/:id/requests
                                            { pk_B, nonce_B, code_tag,
                                              client:{alias, port} }
    <──────────────────────────────────────┘
    A verifies the code (rate-limited), derives k,
    verifies code_tag, computes the same SAS
    A UI: "B wants to pair · SAS 482 913"
    B UI:                              "SAS 482 913"
    ── both users compare the SAS and click Match/Accept ──
    A Accept sets host sas_ok
                                          POST /pair/:id/requests/:rid/confirm
                                            { sas_ack = HMAC(HKDF(k,"sas-ack"),
                                                             session_id|rid) }
    A verifies sas_ack, sets client sas_ok
                                          GET /pair/:id/requests/:rid
                                            <- { active,
                                                 mac = HMAC(HKDF(k,"accept"),
                                                            session_id|rid) }
                                          B verifies mac
    k_AB = HKDF(k,"a2b")   (A -> B)
    k_BA = HKDF(k,"b2a")   (B -> A)
    ─────────────── connected ───────────────
```

- The **typed 6-digit code** authorizes the pairing request and is sent as a
  keyed tag, never in cleartext. It is an authorization gate, not the
  mutual-authentication factor.
- The **derived 6-digit SAS** is shown on both screens and is the actual
  mutual-authentication check. Both users must compare
  it and confirm. An mDNS-spoofing MITM sees different SAS values on each side,
  so the comparison fails. The session is not usable until both `sas_ok` flags
  are set; a mismatch aborts and zeroizes keys.
- **Roles are symmetric** — the diagram shows B initiating against A's code; if
  A initiates against B's code, swap the labels. The person who opens to pair is
  not necessarily the sender.
- Either direction has its own key, so either side can send the first offer; in
  the requested flow, the person who chose the peer then picks a course and
  sends.
- Use `crypto.randomInt(0, 1_000_000)` for the code (leading zeros preserved),
  `timingSafeEqual` for tags, and an ephemeral per-pairing `pk_A`/`nonce_A`.
- **State machine**: pending requests expire with the code; Accept is atomic and
  idempotent (double-click/two tabs), accepting one auto-declines the rest, and
  the accepted request record survives for at least 60 s so a poll cannot 404
  after the host shows "connected". A second simultaneous session is rejected
  with 409 (or deterministically tie-broken). `session/close` notifies the peer
  and revokes keys locally immediately; an unacknowledged close still expires by
  timeout.

### 7.3 Transfer sequence (push)

```
A (sender)                                  B (receiver)
  select course + scope
  CLI export-bundle -> JSON + hashes
  POST /offers (signed A->B)
    { offer_id, course:{id,name}, scope,
      content_hash, size, payload_sha256 }
                                          create offer with a local random
                                          upload_id; enforce caps
    <──────────────────────────────────────┘
                                          201 { upload_id, max_bytes }
  PUT /offers/:uploadId/bundle (signed, AES-GCM)
    ciphertext(gzip(bundle))
                                          verify tag, stream to staging with
                                          a byte cap, decrypt, gunzip with
                                          maxOutputLength, validate, CLI dry-run
    <──────────────────────────────────────┘
                                          202 { status: pending, preview }
  A UI: "Waiting for Bob…"
                                          B UI: offer preview
                                          B clicks Import / Merge / Decline
                                          CLI import-bundle (dry-run -> write)
                                          POST /offers/:uploadId/result (signed B->A)
    <──────────────────────────────────────┘
  A UI: "Imported as <new id>"             B UI: "Open course"
```

- `PUT /offers/:uploadId/bundle` uses
  `Content-Type: application/octet-stream`; the body is
  `iv[12] || tag[16] || ciphertext`, where the plaintext is gzip(JSON)
  (compression is inside the ciphertext, so no `Content-Encoding` header).
  Reject other content types/encodings and wrong-length framing.
- The receiver generates the staging filename from its own random `upload_id`;
  it never uses the sender's `offer_id`, alias, or course id in a path.
- The offer is one-time and expires after **1 hour** (review time); staged
  plaintext is deleted on import/decline/close/startup and never lives longer
  than 1 hour.
- The receiver always previews and explicitly accepts. A sender cannot force an
  import.
- Staged bundles live outside `state/`; the CLI is invoked only on accept.
- The local send endpoint creates a transfer record and returns immediately; the
  UI polls `/api/state` for `sending / pending / imported / failed`, so a slow
  or sleeping peer never holds a browser request open.

### 7.4 Session keys and request signing

- Each direction has a 32-byte key: `k_AB` (A→B) and `k_BA` (B→A), derived with
  HKDF-SHA256 from the X25519 secret and the pairing transcript.
- Every request carries `X-Gakkou-Session`, a monotonic `X-Gakkou-Seq`, a
  `X-Gakkou-Ts` (Unix seconds, ±300 s window), and
  `X-Gakkou-Sig = HMAC-SHA256(k_dir, seq|ts|method|path|sha256(body))`, where
  `body` is the exact raw request bytes (the ciphertext for offer uploads).
- The receiver keeps a replay window per direction, rejects reused/old
  sequence numbers, and compares with `timingSafeEqual`.
- Offer bodies are AES-256-GCM encrypted with `k_dir`, a random 12-byte IV, and
  `AAD = session_id|seq|method|path`. Responses carry `X-Gakkou-Seq` and
  `X-Gakkou-Sig = HMAC(k_dir, seq|status|sha256(body))`; the client verifies
  both before using a token, preview, or status.
- A session is bound to the X25519 transcript, not to a self-asserted instance
  id. The peer's alias is display metadata only.
- **Peer endpoint discovery**: the initiator connects to the address it
  discovered; the code owner learns the initiator's address from the **TCP
  source address** plus the declared share port (validated `1024..65535`). Never
  trust a peer-supplied hostname/URL, and never call back to a different host
  than the observed source; this prevents key/token exfiltration to an
  arbitrary destination.
- Sessions have a 2-hour inactivity timeout and an **8-hour absolute cap**.
  `POST /session/close` notifies the peer; local keys are zeroized on close,
  expiry, SAS mismatch, or process exit.
- If a reduced "trusted LAN only" variant is ever shipped, it must use bearer
  tokens and the UI must explicitly say "traffic is unencrypted; use only on a
  network you trust". That is a different, weaker product claim; the default
  plan is the signed/encrypted session above.

## 8. Bundle format & data model

The bundle is **snake_case** JSON to match the existing state files and keep the
Python CLI as the source of truth. It is gzip-compressed on the wire.

```jsonc
{
  "format": "gakkou.course",
  "format_version": 1,
  "bundle_id": "b_9f2c…",
  "exported_at": "2026-12-06T05:12:00Z",
  "source": {
    "alias": "Marley's laptop",
    "app_version": "0.1.0",
    "protocol_version": 1
  },
  "scope": { "content": true, "progress": true, "practice": true },
  "curriculum": {
    "id": "math1231-algebra",
    "name": "MATH1231 Algebra",
    "content_hash": "sha256:…",
    "created_at": "2026-09-22T08:26:04Z",
    "lessons": [
      {
        "id": 1,
        "title": "Vectors and Closure Under Addition",
        "core_idea": "…",
        "type": "unit",
        "units": [],
        "requires": [],
        "combines": [],
        "module": "Module 0",
        "lectures": "Lecture 1",
        "slides": "0-welcome.pdf PDF pp. 1-38",
        "readings": "…",
        "source": "…",
        "focus": "exam-priority"
      }
    ],
    "assignments": [
      {
        "id": 1,
        "title": "…",
        "spec": "…",
        "trigger_lessons": [1],
        "files": {
          "README.md": "---\nassignment_id: 1\n…\n---\n\n…"
        }
      }
    ]
  },
  "practice": {
    "modules": [
      {
        "id": "closure",
        "title": "Closure",
        "order": 1,
        "questionTypes": ["set-membership", "closure-property"],
        "masteryThreshold": 3,
        "questionsPerRun": 6
      }
    ],
    "question_type_refs": [
      { "id": "set-membership", "manifest_hash": "sha256:…" }
    ]
  },
  "progress": {
    "lessons": {
      "1": {
        "status": "completed",
        "completed_at": "2026-10-06T11:03:51Z",
        "knowledge_check_results": [
          { "date": "2026-10-06T11:03:51Z", "score": "5/5", "mistakes": ["Q3"] }
        ],
        "anki_cards_created": ["1791284628951"],
        "content_summary": "…"
      }
    },
    "assignments": {
      "1": { "status": "completed", "completed_at": "…", "score": "13.5/14" }
    },
    "practice": {
      "modules": {
        "closure": {
          "status": "practicing",
          "streak": 1,
          "bestStreak": 1,
          "attempts": 1,
          "masteryThreshold": 3,
          "history": [
            { "ts": "2026-10-07T02:07:22Z", "score": "6/6", "questionType": "set-membership" }
          ]
        }
      }
    },
    "pace": null,
    "history": [
      { "timestamp": "…", "action": "lesson_completed", "lesson_id": 1, "score": "5/5" }
    ]
  },
  "fingerprints": {
    "payload": "sha256:…"
  }
}
```

### 8.1 Content vs progress

| Included in content | Included in progress |
|---|---|
| Curriculum `id`, `name`, lesson content fields, course metadata | Lesson `status`, `completed_at`, `knowledge_check_results`, `anki_cards_created`, `content_summary` |
| Assignment `id`, `title`, `spec`, `trigger_lessons`, `README.md` files | Assignment `status`, `completed_at`, `score` |
| Practice module definitions (`modules.json`) | `state/<id>.practice.json` |
| Question-type **references** (id + manifest hash) | Practice history, streaks, mastery |
| — | `pace`, `history` (optional) |

**Never included:** `answer.md`, extra workspace files, reference assets,
absolute `workspace_path` values, question-type code/components, local
usernames/paths, persistent instance ids, session keys/signatures, `provenance`.

### 8.2 Scope variants

- `content=true, progress=false`: full bundle, no progress maps.
- `content=false, progress=true`: progress-only bundle. It still carries
  `curriculum.id`, `name`, `content_hash`, `lesson_ids`, `assignment_ids`, and
  `module_ids` so the receiver can check compatibility; it carries no lesson
  text or README bodies.
- `content=true, progress=true`: default ("both").
- `practice=false`: omit practice **mastery progress** only. Module definitions
  are content (no code) and still travel when curriculum is on, so the receiver
  can launch practice sessions. If curriculum is off, there is nothing to run;
  the UI nests the Practice mastery checkbox under Progress and disables it when
  Progress is off.

### 8.3 Content fingerprint

`content_hash` is SHA-256 over canonical JSON of the **full ordered content**,
not a lossy projection:

- lessons: the ordered array (position and id must agree); every content field
  (`title`, `core_idea`, `type`, `units` with titles/summaries, `requires`,
  `combines`, `integrative_idea`, `module`, `lectures`, `slides`, `readings`,
  `source`, `focus`); no runtime fields;
- assignments: in bundle order (the validator requires array order to match
  ascending id), including `title`, `spec`, `trigger_lessons`, and a per-file
  manifest of allowlisted files with SHA-256 of each file's **body after front
  matter** and normalized line endings (not the whole README, whose front matter
  is rewritten on import);
- practice: full `modules.json` module objects in order, plus the question-type
  reference ids and manifest hashes;
- optional course metadata that is content, not progress.

Exclude progress, timestamps, provenance, pace, and the raw README front matter.
A pure reorder is a content change; do not sort by id when hashing.

`payload` is SHA-256 over the exact canonical bundle bytes with the
`fingerprints` object removed. **Both hashes are computed and verified by
`curriculum.py` only**; TypeScript treats them as opaque strings and does only
structural/limit validation before staging. Canonicalization: UTF-8,
`sort_keys=True`, `separators=(',', ':')`, `ensure_ascii=False`, no insignificant
whitespace, `allow_nan=False`.

The receiver **recomputes** `content_hash` from the received content before
offering merge. A progress-only bundle carries only the sender's claimed hash;
the receiver must either require the content or clearly label the merge
"content unverified" and refuse by default. Store the receiver-computed hash in
`provenance`. A hash is an **integrity** check, not a signature; authenticity
comes from the paired X25519/SAS session (§7.2).

### 8.4 Provenance

On import, add a top-level `provenance` object to the local curriculum state:

```jsonc
"provenance": {
  "source_alias": "Marley's laptop",
  "source_instance_pseudonym": "p_4c1e…",
  "bundle_id": "b_9f2c…",
  "imported_at": "2026-12-06T05:15:00Z",
  "original_id": "math1231-algebra",
  "original_created_at": "2026-09-22T08:26:04Z",
  "content_hash": "sha256:…",
  "content_hash_verified": true
}
```

- Use a per-installation pseudonym (`HMAC(local_secret, remote_instance_id)`)
  rather than the peer's persistent id, so provenance is not a tracking key if
  the course is shared again. `provenance` is **never exported** in a bundle.
- If a merge already has provenance, append to a list or keep the newest entry;
  never silently overwrite the original source.
- The UI can show "Shared by Marley's laptop". Existing readers ignore unknown
  top-level fields.

## 9. Import & merge

### 9.1 New copy (default)

- Target id: `<source_id>-shared`; if taken, `<source_id>-shared-2`, `-3`, …
  (must match `^[a-z0-9-]+$`, max 64 chars). Collision checks cover
  `state/<id>.json`, `state/<id>.practice.json` and `practice/<id>/`.
- Preserve lesson/unit/assignment/module IDs and order exactly. Only the
  curriculum id changes.
- Rewrite `curriculum_id` in assignment README front matter, in
  `practice/<target>/modules.json`, and in practice state; rewrite every
  `workspace_path` to the local
  `state/workspace/<target>/assignment-<id>` directory.
- **Content-only imports must strip progress from the copied README front
  matter** and reset statuses: lessons `pending`, assignments `locked`, or
  `available` when they have no triggers. Progress imports preserve the remote
  statuses and re-sync the front matter afterwards.
- Create assignment directories and copy allowlisted files (`README.md`,
  additional `.md` files if present in the bundle). Cap each file at 1 MB.
- Write `practice/<target>/modules.json` (content) via `_write_modules` and, if
  progress is present, `state/<target>.practice.json` via `_write_practice`.
- Keep the **source `created_at`** as course provenance and set `updated_at` to
  import time; record `imported_at` in `provenance`. Do not set `created_at` to
  import time, or completed lessons can predate the course.
- Regenerate assignment front matter from the validated JSON; never trust the
  peer's front matter (it may contain injected keys or a spoofed status).
- Reset `archived` to `false` so the imported course appears; drop the legacy
  top-level `deadline` (use `pace` only).
- `pace` is dropped by default (the receiver should not be instantly overdue).
  An opt-in "adopt sender's pace/deadline" can restore it later.
- Sanitize `name` (trim, collapse whitespace, cap at 200 chars, reject control
  characters) before writing or displaying it.
- Append a `curriculum_imported` history entry with the source instance, bundle
  id and scope.

### 9.2 Merge (opt-in)

Merge is offered only when **all** of the following hold:

- a local course with the same id exists (v1; the preview may also list another
  local course with an identical receiver-computed content hash as an explicit
  merge target);
- its receiver-computed `content_hash` equals the bundle's content hash;
- lesson/assignment/module key sets and order match.

If content differs, the UI offers "import as new copy" instead and explains
why. Progress-only sends are accepted only against a compatible local course; if
the sender did not include content, the merge is labeled "content unverified" and
is refused by default (the user must explicitly opt in).

Merge precedence (never downgrade):

| Field | Rule |
|---|---|
| Lesson status | `pending < in_progress < completed`; take the maximum. Reject unknown values. |
| Active lesson | Exactly one `in_progress` lesson may remain. If both sides have one, keep the one with the latest `lesson_started` history (local wins on a tie); demote the others to `pending` and warn. |
| `completed_at` | Set from remote when local was not completed; if both completed, keep the earlier timestamp (normalized). |
| `knowledge_check_results` | Union by `(normalized date, score, mistakes)`; normalize `mistakes` absent vs `[]`. |
| `anki_cards_created` | **Do not union into the local set**; the receiver does not have the sender's Anki notes. Keep the remote list under `provenance.anki_cards_created_remote` and warn. |
| `content_summary` | Keep local if non-empty, else take remote; a differing remote summary produces a warning (do not drop it silently). |
| Assignment status | `completed` is always accepted. `in_progress` is accepted only if local was `available`/`in_progress`; otherwise keep local and warn. `locked`/`available` never override a reachable local status. |
| Assignment `completed_at` | As lessons. |
| Assignment `score` | If both parse as `X/Y` with the same denominator, keep the higher; otherwise keep local and emit a conflict. Never coerce silently. |
| Practice `status` | `mastered` if either is mastered. |
| `bestStreak` | `max(local, remote, recomputed from the merged history tail)`. |
| `streak` | **Recompute** from the tail of the timestamp-sorted merged history; never `max(local, remote)`, which can fabricate a streak. |
| `attempts` | `len(union history)`; never sum or max, which double-counts or undercounts. |
| Practice `history` | Union with normalized timestamps and per-entry source/id, sorted by timestamp. |
| `masteryThreshold` | Local `modules.json` value wins. |
| `pace` | Keep local; adopt remote only with the explicit option and a future deadline. |
| `history` | Normalize timestamps to epoch for sorting; tag imported entries with `source: "import"`; preserve the remote timeline as a block; dedupe `curriculum_imported` by bundle id. Missing `action`/`timestamp` is a validation error, not a crash. |

After merge:

- Ensure exactly one active lesson, then recompute assignment unlock state from
  merged lesson completion and `trigger_lessons`, but only **unlock**, never lock
  (matching current CLI behavior).
- Re-sync assignment README front matter from the merged JSON.
- Do not delete local answers, extra files, or local-only history.
- Return a conflict/warning list to the UI (including Anki ids, score conflicts,
  demoted active lessons, and differing summaries).

### 9.3 Idempotency

- Key duplicate detection on the **receiver-computed**
  `(content_hash, scope, progress_digest)`, not on sender-chosen `bundle_id` or
  `payload_hash` (changing `exported_at` would otherwise look new). Keep
  `bundle_id` for audit only.
- Write a `pending` record **before** touching files, update it to `done` after
  the state commit, and sweep pending records on startup. Do the check and the
  commit inside the import lock so two concurrent imports cannot both pass.
- A retried `POST /offers` with the same `(session, sender offer_id)` returns the
  existing preview with 200 (idempotent), not an error. The same key with a
  different payload is corrupt and rejected.
- A crash mid-import can leave a partially written course because the CLI is not
  atomic. `import-bundle` writes a `state/.import-in-progress` marker, stages
  assignment dirs/files under `state/workspace/.import-<id>/`, and writes the
  state JSON **last** as the commit point; on the next start, the UI surfaces the
  marker and offers a dry-run reconciliation/discard. It never auto-deletes a
  partially imported course.

### 9.4 Picking up where the other left off

- Preserved `status` values make `curriculum.py next --id <new>` and the app's
  existing "next lesson" logic land on the sender's active or first pending
  lesson.
- Preserved assignment statuses/scores make the assignment list match.
- Preserved practice state keeps mastery badges and streaks.
- The course page shows "Shared by … · imported …".
- The import result includes `next_lesson_id`, and the UI offers **Open course**.

## 10. Security & privacy

### 10.1 Threat model

Protect against:

- accidental sharing to the wrong nearby device (typed code + derived SAS +
  explicit accept on both sides);
- passive LAN sniffing (ephemeral X25519 keys, HMAC-signed requests,
  AES-256-GCM-encrypted bundles; the typed code travels only as a keyed tag);
- mDNS spoofing / active MITM (the SAS comparison yields different digits on
  each side and aborts the session);
- unauthenticated LAN clients reading course data (no course endpoints before a
  session; every after-pairing request is signed);
- replay of captured requests (monotonic sequence, timestamp window, signature);
- path traversal, absolute paths, symlinks, and malicious file names;
- oversized or compressed-payload bombs;
- execution of peer code (no question-type JS/components are transferred);
- script execution through malicious course markdown (safe rendering + escaped
  raw HTML + CSP);
- exposing the SvelteKit UI/answers to the LAN (separate listener/port only);
- duplicate or replayed offers (ids, sequence, TTLs, idempotency records).

Not protected in v1:

- a compromised endpoint (malware/keylogger) or a malicious OS-level attacker;
- a paired peer sending **misleading but valid** course content; import still
  requires local confirmation and the preview shows counts/warnings;
- the peer's **alias/identity claim**: the SAS proves both devices share the
  same channel, not that the person is who the alias says; treat aliases as
  labels, not verified identities;
- a user who ignores a SAS mismatch and clicks through; the UI must block the
  session on mismatch and make "codes differ" the obvious action;
- traffic analysis (mDNS presence, transfer sizes/timing);
- denial of service by a LAN attacker who floods the port; rate limits and
  timeouts reduce but do not eliminate this;
- a deliberately reduced "trusted LAN only" build with bearer tokens and no
  encryption; that variant must be clearly labeled insecure.

### 10.2 Mitigations

- **Pairing**: 6-digit code from `crypto.randomInt`, `timingSafeEqual`, 5
  attempts **per pairing/IP** with exponential backoff, 5-minute expiry, code
  rotation, and a derived SAS that both users compare.
- **Session**: X25519 ephemeral exchange; HKDF-SHA256 with the full transcript as
  info; distinct `k_AB`/`k_BA`; per-request HMAC with monotonic sequence,
  ±300 s timestamp, and replay window; AES-256-GCM for offer bodies with
  `AAD = session|seq|method|path`; zeroize keys on close/expiry/mismatch.
- **No bearer tokens on the wire.** The UI snapshot never contains keys,
  signatures, or tokens.
- **Limits**: 16 MB compressed / 64 MB decompressed per bundle, `zlib.gunzip`
  with `maxOutputLength`, JSON depth/size caps, 30 s request timeout, 10 s header
  timeout, bounded `maxConnections`, one decompression per session and a small
  global cap, max 3 pending offers per session, 256 MB total staging.
- **Path safety**: one `_validate_id()` in Python
  (`^[a-z0-9][a-z0-9-]{0,63}$`, no `_`, uppercase, `.`, `..`, `/`, `\`, NUL,
  newline, Unicode slash/confusable lookalikes, Windows reserved names);
  assert the resolved path's parent is exactly `STATE_DIR` (or the workspace
  root); use `O_CREAT|O_EXCL|O_NOFOLLOW`, `lstat` every component, reject
  symlinks, and verify `realpath` is under the expected root.
- **Staging**: the receiver generates the filename (`randomUUID()`), mode
  `0600`, directory `0700`; never use the sender's `offer_id`/name/course id in a
  path. Delete on import/decline/close/startup; 1-hour TTL.
- **Front matter**: discard peer front matter and regenerate it from validated
  JSON; quote every scalar; validate `score` against a strict `X/Y` pattern; cap
  front-matter size; use a safe YAML loader and reject aliases/anchors and
  duplicate keys; wrap `matter(raw)` in try/catch so one bad README cannot 500
  an assignment page.
- **Markdown/HTML safety**: imported course text is untrusted. Escape raw HTML
  before `marked`, restrict link/image protocols to `http(s)`/`mailto`/`#`, add
  `rel="noopener noreferrer"`, keep KaTeX `trust: false` with `maxExpand`/
  `maxSize`, and never pass peer content to `{@html}` without this safe renderer.
  Add a CSP (`object-src 'none'; frame-src 'none'; base-uri 'none'; img-src
  'self' data:; connect-src 'self'`) via `hooks.server.ts`; account for the
  inline theme bootstrap in `app.html` with a nonce/hash and for Vite dev HMR.
  Remote images in a README are a tracking-pixel/IP leak; strip them by default.
  Route **all** course/assignment markdown (not just the Share app) through the
  safe renderer; `MarkdownView.svelte` currently uses `{@html}` on raw
  `marked` output.
- **YAML/JSON**: `allow_nan=False`; reject `__proto__`, `prototype`, `constructor`
  keys anywhere; merge with explicit field allowlists and
  `Object.create(null)` maps for peer-keyed ids.
- **HTTP strictness**: require `Content-Type: application/json`; reject browser
  `Origin` on the share listener (403), no CORS, `OPTIONS` → 405; validate `Host`
  against configured local addresses (DNS-rebinding defense); reject conflicting
  `Content-Length`/`Transfer-Encoding`; `Cache-Control: no-store` on pairing
  responses; `server.on('clientError')` must not crash the process.
- **Local UI**: mutation endpoints require same-origin and JSON content type
  (plus SvelteKit form CSRF); a `Host` check blunts DNS rebinding. Keep the UI
  bound to loopback; `adapter-node` defaults `HOST=0.0.0.0`, so put
  `HOST=127.0.0.1` in the start script and warn/refuse if the UI is non-loopback.
- **Metadata**: advertise an **ephemeral per-pairing id**, not the persistent
  instance id; default the display name to a user alias, not the OS hostname;
  drop app version/address lists from TXT unless needed; `/info` returns only
  `{proto:1, ok:true}` when idle and pairing id/alias only while open; rate-limit
  it and set `Cache-Control: no-store`.
- **Privacy**: `transfers.json` stores counts and a peer alias only (no scores,
  lesson ids, or history); clear button + TTL; `.gakkou/` is `0700`, files `0600`;
  provenance uses a per-installation pseudonym and is never exported; error
  messages map CLI stderr to codes and never echo absolute paths.
- **DoS hygiene**: cap pending pairing requests (~3–5, dedupe by peer), cap peer
  registry size/TXT length, expire mDNS entries, and wrap every handler in
  try/catch so a malformed request cannot kill the UI process.
- **Logging**: never log headers, bodies, keys, signatures, or peer-supplied
  strings; log `{method, path template, status, duration}` only. Ignore
  `X-Forwarded-For`; rate-limit by socket address and aggregate IPv6 by /64.

### 10.3 Hardening path (post-v1)

1. **TLS** with a self-signed certificate; show the fingerprint as the pairing
   code and pin it for the session (replaces the application-layer key
   exchange if desired).
2. **Signed bundles** (Ed25519) and a trusted-peer allowlist for repeat sharing.
3. **PAKE/SPAKE2** to avoid the code's low-entropy offline-guess surface during
   the pairing exchange (SAS already detects mismatch).
4. Optional **workspace/asset transfer** with an explicit file picker and size
   budget.
5. **Worker/cluster isolation** for the share listener so a parser bug cannot
   take down the UI process.

## 11. Failure handling

| Situation | Behavior |
|---|---|
| No peers found | Explain multicast/firewall/AP isolation; offer manual add. |
| Share port busy | Try 4748–4759, advertise the chosen port. |
| Code expired | Show "Code expired"; one click to generate a new one. |
| SAS differs | Abort immediately, zeroize keys, show "Codes do not match — someone may be intercepting"; never allow a send. |
| Signature/replay failure | 401/409, drop the request, log only a method/status; session may be closed by either side. |
| Decryption/decompression failure | 400, delete the staging file, never import; cap output before parsing. |
| Peer disappears | Mark peer offline; pending poll times out; offer stays pending until TTL. |
| Transfer interrupted | Offer remains `pending`; receiver can retry; staged partials are discarded. |
| Bundle too large | Reject with the actual size and limit; suggest curriculum-only scope. |
| Content conflict on merge | Disable merge, explain, offer new copy. |
| Missing question types | Import succeeds; affected modules are flagged "question type not installed"; practice launch is disabled for them. |
| Duplicate import | Warn; require "Import again". |
| Version mismatch | Reject with "Peer needs a newer gakkou"; require `proto=1`. |
| mDNS bind fails | Warn once; keep the app usable via manual add. |
| Receiver app closed | Sender sees timeout; nothing imported. |
| No long-lived Node runtime | Hide/disable sharing with "run the Node build"; never start a listener in a serverless adapter. |
| UI bound to a non-loopback host | Loud warning in the Share app and logs; the sidecar is still the only share port. |
| `bonjour-service` constructor error | Catch the error callback, log once, and continue with manual mode; never crash the process. |

## 12. CLI changes

### 12.1 New commands

```bash
# Export a versioned bundle (stdout or --out).
python state/curriculum.py export-bundle --id math1231-algebra \
  --scope both --out /tmp/bundle.json

# Preview without writing.
python state/curriculum.py import-bundle --file /tmp/bundle.json --dry-run

# Import as a new copy (auto target id) or merge into an existing course.
python state/curriculum.py import-bundle --file /tmp/bundle.json \
  --as auto
python state/curriculum.py import-bundle --file /tmp/bundle.json \
  --merge math1231-algebra
```

- `--scope curriculum|progress|both` (default `both`).
- `--no-practice` omits practice **mastery progress**; module definitions still
  travel with curriculum content.
- `--as <id>|auto` (default `auto` for new copies).
- `--merge <existing-id>` applies only progress to a compatible course.
- `--adopt-pace` (off by default).
- `--dry-run` prints a JSON preview: `proposed_target_id`, `mode`
  (`new`/`merge`), `merge_compatible`, counts, warnings, conflicts, missing
  question types, and content-hash match. The UI passes the previewed target id
  back on accept; if it was taken meanwhile, the CLI renames and reports it.
- `--json` for machine-readable results in all cases.

### 12.2 Validation performed by the CLI

1. `format == "gakkou.course"` and `format_version == 1`.
2. `payload` hash matches; when content is present, `content_hash` is
   recomputed from the received content and compared.
3. **String ids** (curriculum, target, module, question type) pass one
   `_validate_id()`: `^[a-z0-9][a-z0-9-]{0,63}$`, no `_`, uppercase, `.`, `..`,
   `/`, `\`, NUL/newline, Unicode slash/confusable lookalikes, or Windows
   reserved names. Assert `_state_path(target).parent == STATE_DIR` and
   `_practice_path(target).parent == STATE_DIR`; reject absolute paths.
   Lesson/assignment ids are positive ints (item 6); unit ids match
   `u_<lesson>_<index>`.
4. Ids are unique and referentially complete (`requires`, `combines`,
   `trigger_lessons`). Duplicate lesson ids are rejected (fixes the current
   `cmd_init` gap).
5. Lesson and assignment statuses are exactly in the known vocabularies; reject
   unknown values instead of defaulting.
6. Numeric fields use `type(x) is int` (reject bools/floats) and bounds:
   assignment ids `1..100000`, `masteryThreshold` `1..100`,
   `questionsPerRun` `1..50`; `allow_nan=False` and reject non-finite input.
7. Assignment file names are allowlisted (`README.md`, `*.md`); no paths,
   symlinks, `..`, device names, or alternate data streams. Cap each file at
   1 MB and the front matter at 64 KB.
8. Practice thresholds and question counts are positive; module ids unique;
   question-type references either exist locally or are reported as warnings
   (with manifest hashes).
9. Bundle size limits are enforced before parsing; JSON depth/array lengths are
   capped; `__proto__`/`prototype`/`constructor` keys are rejected everywhere.
10. Content compatibility for `--merge`: the receiver-computed content hash and
    ordered key sets must match. Progress-only merges are refused by default or
    labeled "content unverified".
11. Score strings remain strings (`"13.5/14"`), match a strict `X/Y` pattern, and
    are quoted in front matter; never coerced to numbers.
12. Names are trimmed, length-capped, stripped of control/bidi characters, and
    reject YAML metacharacters where they are interpolated.
13. History entries have `action` and `timestamp`; missing keys are a validation
    error, not a crash. Timestamps are parsed/normalized (accept `Z` and
    `+00:00`) before sorting/dedupe.

**Export-side validation** (do not trust local state blindly):

- The curriculum `id` must match the validator and the state filename stem;
  otherwise fail with an actionable "normalize this course id" error.
- Every assignment `workspace_path` must resolve inside the workspace root;
  reject/skip paths outside it rather than reading arbitrary files. Use an
  **allowlist** of exported fields (not the current blacklist), so future fields
  such as notes or absolute paths cannot leak.
- Cap README/file sizes and lesson/assignment/module counts.
- Raw `*-plan.json` files are not shipped; the materialized state is the source
  of truth and the bundle is its content projection.
- Exclude `answer.md`, other workspace files, reference assets, and `provenance`
  in v1.

### 12.3 Writing

- **Lock every writer, not just import.** `curriculum.py` is read-modify-write
  and all mutating commands (`complete`, `assignment-complete`, `practice-record`,
  `pace`, `init`, `add-assignment`, import) must share one advisory lock
  (`state/.lock`, `fcntl.flock`) around the read-modify-write, or inside the
  write helpers. Import holds it for the whole operation. On Windows use
  `msvcrt.locking` or a lockfile fallback; a lock that only import honors is
  ineffective.
- Write through the existing `_write_state` / `_write_practice` helpers (and a
  new `_write_modules`); do not bypass them from TypeScript. Upgrade them to
  write a UTF-8 temp file in the same directory (`mkstemp`, `flush`, `fsync`),
  `os.replace` it into place, `fsync` the directory, and keep one `.bak`, so a
  crash cannot leave a half-written JSON file.
- **Stage multi-file imports**: write assignment dirs/files under
  `<workspace-root>/.import-<uuid>/`, verify every path, then move into place and
  write the state JSON **last** as the commit point. A
  `STATE_DIR/.import-in-progress` marker lets a startup sweep detect and
  reconcile orphans.
- Recompute the assignment path unconditionally from
  `STATE_DIR/workspace/<validated-target>/assignment-<validated-int>`. `lstat`
  every component, refuse symlinks, create with `O_CREAT|O_EXCL|O_NOFOLLOW`, and
  verify `realpath` stays under the workspace root. Never trust a peer-supplied
  or legacy `workspace_path` during import/merge.
- Write `practice/<target>/modules.json` for a new copy via `_write_modules`.
  For a merge, do **not** rewrite module definitions: the content-hash check
  already guarantees they match; if they do not, merge is refused.
- Append `curriculum_imported` to `history`, deduped by bundle id, with
  `source: "import"`.
- Sync front matter after applying progress, from the merged JSON (never from
  peer-supplied front matter).

### 12.4 Prerequisite cleanups

These existing gaps should be fixed in the same phase because sharing makes them
user-visible:

- **Make `curriculum.py` roots env-overridable and standardize**:
  `CURRICULUM_STATE_ROOT` (instead of `Path(__file__).resolve().parent`),
  `GAKKOU_PRACTICE_ROOT` (instead of `STATE_DIR.parent/"practice"`), and
  `GAKKOU_WORKSPACE_ROOT` (default `STATE_DIR/workspace`, instead of
  `Path.cwd()/"workspace"`; keep a legacy fallback for old absolute paths).
  Without this, the e2e fixture at `gakkou-core/.e2e-state` resolves
  practice/workspace to the wrong sibling directories, and two instances cannot
  be isolated.
- Add `GAKKOU_SHARE_ROOT` for the app's `.gakkou/` runtime directory; default it
  to `<CURRICULUM_STATE_ROOT>/.gakkou` so two instances never share an
  `instance_id`.
- `cmd_init` does not reject duplicate lesson ids; `import-bundle` must, and the
  shared validator should be reused.
- `cmd_init`/`add-assignment` accept ids that `_state_path` normalizes but the
  UI cannot read (`_`, uppercase, spaces, `/`). Validate the canonical
  `^[a-z0-9-]+$` and length cap at every writer, not just at import.
- Unit id format (`u_<lesson>_<index>`) is assumed but not validated at init.
- `cmd_list` counts plan/practice files; make it list only real curricula (the
  UI already filters correctly).
- Add `_write_modules()` (atomic, same lock) for `practice/<id>/modules.json`;
  today only a reader exists, so imported module definitions would otherwise be
  written outside the CLI's discipline.
- `_assignment_front_matter` interpolates `curriculum_id` and `score` unquoted;
  quote every scalar, validate `score` as `X/Y`, and regenerate front matter on
  import. `state.ts` must wrap `matter(raw)` in try/catch so bad front matter
  cannot 500 an assignment page.
- `cmd_history` assumes every entry has `action`/`timestamp`; validate or skip
  malformed entries instead of crashing.
- Reject `__proto__`/`prototype`/`constructor` keys and use explicit field
  allowlists when merging; do not spread parsed peer objects into state.
- `cmd_export` uses a runtime-field blacklist; switch to a content allowlist so
  future fields cannot leak.
- Windows: reject case-insensitive id collisions, reserved device names,
  trailing dots/spaces, and backslashes; use a lock fallback.
- Add a `provenance` field tolerance test and ensure export/import round-trips.

## 13. Testing

### 13.1 Unit (vitest, `gakkou-core/src/lib/share/*.test.ts` and `src/lib/server/share/*.test.ts`)

- Bundle schema validation: missing fields, wrong types, unknown version,
  duplicate ids, dangling references, invalid statuses, invalid paths,
  `__proto__`/`constructor` keys.
- Scope filtering: content-only, progress-only, both; no answer/workspace/
  provenance leakage.
- Content fingerprint stability: README **body** hashing, export→import→export
  produces the same content hash; ordered arrays; per-file digests; receiver
  recomputation; progress-only hash is not trusted.
- Merge precedence table: status ranks, one active lesson, timestamps, score
  conflicts, Anki ids not merged, `attempts == len(history)`, streak recompute,
  assignment gating, idempotence (merge twice = once) and randomized
  never-downgrade properties.
- Target id collision/renaming, slug validation, case-insensitive collisions.
- Pairing: X25519 transcript/KDF vectors, SAS mismatch aborts, code tag,
  expiry/attempt lockout (parallel bursts), signature/replay window, wrong
  direction key, no bearer tokens, key zeroization.
- HTTP router: method/route 404/405, missing/invalid signature, wrong content
  type, `Origin` present, `Host` mismatch, body-size and gzip-bomb limits,
  malformed HTTP `clientError`, rate limits, duplicate offer returns 200.
- mDNS TXT parsing, ephemeral pairing id (no persistent id), peer registry TTL,
  spoofed-address handling.
- Safe markdown rendering: `<script>`, `<img onerror>`, `<svg onload>`,
  `javascript:`/`data:` links, remote images, KaTeX still renders, normal links
  preserved; CSP header present.
- No keys/signatures/tokens appear in the local UI snapshot.

### 13.2 CLI (`test_curriculum.sh` / pytest)

- `export-bundle` → `import-bundle` round trip, preserving lessons, READMEs,
  assignments, module config, progress, practice mastery.
- Content-only export has no progress fields.
- Merge never downgrades completed lessons/assignments; conflicts reported;
  one active lesson remains; Anki ids stay in provenance.
- `--dry-run` writes nothing (no dirs, staging files, locks left behind).
- Invalid ids at **every** writer (`init`, `add-assignment`, `export-bundle`,
  `import-bundle`, `--as`, `--merge`), including absolute, `..`, `\`, NUL,
  Unicode slash lookalikes, Windows reserved/case collisions; pre-created
  symlinked workspace/README rejected; `O_NOFOLLOW` verified.
- Front-matter injection via `score`/`curriculum_id`/`title` rejected; duplicate
  keys/aliases; `matter()` failure does not 500.
- Oversized bundles, non-finite numbers, bool-as-int, unknown statuses,
  duplicate lesson/unit/assignment/module ids rejected.
- Atomicity: SIGKILL at each write phase leaves the previous state parseable; a
  rerun recovers; concurrent import + `complete` do not lose updates.
- Duplicate import detected via receiver-computed keys and requires force.
- Workspace/practice/state root consistency under env overrides.

### 13.3 Integration (two services, no browser)

- Start two sidecar listeners on ephemeral ports with temporary state roots and
  `GAKKOU_SHARE_NO_MDNS=1`.
- Pair via X25519 + code tag + SAS confirmation, send an offer, accept/import,
  assert the receiver's state and practice files.
- Test SAS mismatch, tampered signature/ciphertext, replay, wrong key, decline,
  expiry, key revocation, duplicate offer (idempotent retry), and manual peer
  add.

### 13.4 E2E (Playwright)

- Two gakkou instances with separate `CURRICULUM_STATE_ROOT`,
  `GAKKOU_PRACTICE_ROOT`, `GAKKOU_WORKSPACE_ROOT`, `GAKKOU_SHARE_ROOT`, and
  explicit `GAKKOU_SHARE_PORT`s, using manual peer add so CI does not depend on
  multicast. Each fixture must contain a copy of `curriculum.py` (the server
  resolves the CLI from the state root).
- Both `npm run dev` commands run `sync-apps.mjs`, which rewrites the same
  symlink tree. Run it once up front and start the servers with `vite dev`
  (or add a `GAKKOU_SKIP_SYNC=1` guard) to avoid a mount race.
- Two dev servers also share `.svelte-kit/generated`. Preferred harness: two
  ephemeral `adapter-node` builds in temp dirs with separate `.svelte-kit` and a
  symlinked `node_modules`. Pragmatic fallback: one real UI server plus a
  protocol-level peer harness, with the full two-instance transfer covered by
  the integration test above.
- UI: open to pair, read code, connect from B, compare SAS, confirm on both,
  send a course, see preview on B, import, open the course, assert the next
  lesson and mastery.
- Widget: `share.status` appears in the home grid; states update and the widget
  does not bind the share port when the app is not open.
- Theme/dark-mode and keyboard accessibility for the new screens.
- Malicious-markdown fixture renders inert (no script execution).

## 14. Phased delivery

| Phase | Deliverable | Est. |
|---|---|---|
| 0 | This doc, protocol types, final decisions | 0.5 day |
| 1 | CLI `export-bundle`/`import-bundle` + validation + atomic/locked writes + prerequisite cleanups + tests | 3–4 days |
| 2 | Core share service: identity, HTTP router, X25519/HKDF/HMAC/AES-GCM, code tag + SAS, sessions, manual peers, staging + unit/integration tests | 4–5 days |
| 3 | mDNS advertise/browse, lifecycle, port fallback, discovery warnings | 2–3 days |
| 4 | `apps/share` UI (pairing/SAS, peers, scope, preview, inbox), widget, settings, history | 3–4 days |
| 5 | Merge/preview/provenance polish, safe markdown + CSP, path/symlink hardening, conflict UX, two-instance e2e, docs | 3–4 days |
| 6 (optional) | TLS/pinning, signed bundles, trusted peers, pull/request flow, workspace assets, worker isolation | 3–5 days |

Total v1: roughly **3–4 weeks** solo, including tests and docs. The security
work (Phase 2 + parts of Phase 5) is not optional if the "both sides confirm"
claim is kept; a reduced trusted-LAN variant can drop it but must be labeled
insecure in the UI and docs.

## 15. Acceptance criteria

- [ ] Two gakkou instances on the same LAN discover each other with no manual
      configuration; manual `host:port` works when multicast is blocked.
- [ ] "Open to pair" shows a 6-digit code and advertises only while open.
- [ ] A pairing request requires the code and an explicit host **Accept**, and
      both users compare a derived SAS; a mismatch aborts. No course data moves
      before both sides confirm.
- [ ] Session messages are HMAC-signed, offer bodies are AES-GCM-encrypted, and
      no reusable bearer token is present on the wire.
- [ ] The sender can pick a discovered peer, a course, and scope; "both"
      (curriculum + progress + practice mastery) is the default.
- [ ] The receiver sees a preview (course, sender, scope, counts, target id,
      warnings) before importing.
- [ ] New-copy import preserves lessons, assignment READMEs, practice modules,
      completion state and mastery; the course's next lesson matches the
      sender's current point.
- [ ] Merge is offered only for identical content and never downgrades local
      completed progress; conflicts are reported.
- [ ] Imported `workspace_path` values and README front matter point at the new
      local course; no sender paths or usernames leak.
- [ ] Question-type code/components are never transferred; missing types are
      flagged and their modules cannot start.
- [ ] The SvelteKit UI is not exposed by this feature; only `/gakkou/v1/*` on
      the share port is reachable from the LAN.
- [ ] Malformed, oversized, replayed, tampered, or path-traversing bundles are
      rejected; symlinked workspace paths and `__proto__` keys are refused.
- [ ] Duplicate imports are detected via receiver-computed keys; repeated offers
      are idempotent and not applied twice.
- [ ] A crash during import cannot leave a truncated state file; the previous
      course remains parseable and a rerun recovers.
- [ ] Imported markdown renders with raw HTML escaped and unsafe link protocols
      dropped; CSP is present; no peer content can execute script or load remote
      tracking images.
- [ ] The UI snapshot never contains session keys, signatures, or tokens.
- [ ] Sharing is unavailable (not crashing) on a serverless/`adapter-auto`
      runtime; the UI stays loopback-only.
- [ ] Two-instance tests isolate state, practice, workspace, and share data
      roots through env vars.
- [ ] Unit, CLI, integration, and two-instance e2e tests pass; docs and widget
      updated.

## 16. Alternatives considered

| Option | Why not |
|---|---|
| Reuse the SvelteKit server/port on the LAN | Exposes the whole local app, including answer files and workspaces. |
| Separate always-running daemon + IPC/proxy | More moving parts (spawn, token file, proxy); an in-process sidecar listener already isolates the network surface. |
| Cloud relay / account sync | Violates local-first and LAN-only scope. |
| WebRTC data channels | Needs signaling and STUN; overkill for same-LAN HTTP. |
| Git-based course sync | No pairing/consent UX, poor conflict handling, not live. |
| Custom UDP file transfer | Reinvents HTTP, compression, auth, and error handling. |

## 17. Open questions / future work

- Should trusted peers be remembered for one-click re-pairing (no code/SAS)? v1
  deliberately re-pairs each time.
- Should the reduced "trusted LAN only" variant exist (bearer tokens, no
  encryption) for low-friction demos? If yes, it must be a clearly labeled
  insecure mode, not the default.
- TLS/certificate pinning vs the application-layer X25519/SAS session: keep the
  app-layer session for v1; revisit if a reverse proxy or browser-to-peer flow
  is added.
- Should `answer.md` be transferable as a separate opt-in "include my written
  work"? It is user-generated and sensitive; keep it out until there is a clear
  consent screen.
- Should the receiver be able to **request** a course (pull) instead of only
  accepting a push? The session is symmetric, so `GET /courses` + a request
  endpoint can be added without protocol changes.
- Should the sender's pace/deadline be adopted on import? Default is no.
- IPv6-only networks and multi-NIC interface selection: v1 advertises all IPv4
  addresses; add an interface picker later.
- Windows lock fallback (`msvcrt.locking`) for `import-bundle`.
- A "course pack" export/import file (no network) that reuses the same bundle
  format would be a cheap follow-on.
- A privacy sub-toggle to redact `history` timestamps and `content_summary`
  from progress (the default progress scope includes them, as chosen).
- Raw `*-plan.json` files are not transferred; the materialized state is the
  source of truth. If users want the original plan as a separate artifact, add
  it later under a `plan` field.
- The home widget should not start the network listener just because the home
  page loaded; it reads a passive status and shows "Sharing off" until the app
  is opened.
