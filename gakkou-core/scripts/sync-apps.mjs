import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORE_ROOT = path.resolve(__dirname, '..');

const ID_RE = /^[a-z0-9-]+$/;

function resolveAppsRoot() {
	if (process.env.GAKKOU_APPS_ROOT) {
		return path.resolve(process.env.GAKKOU_APPS_ROOT);
	}
	const parent = path.resolve(CORE_ROOT, '../apps');
	if (fs.existsSync(parent)) return parent;
	return path.resolve(CORE_ROOT, 'apps');
}

function readManifest(appDir) {
	const manifestPath = path.join(appDir, 'manifest.json');
	if (!fs.existsSync(manifestPath)) return null;
	try {
		const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
		if (typeof raw !== 'object' || raw === null) return null;
		if (typeof raw.id !== 'string' || !ID_RE.test(raw.id)) return null;
		if (typeof raw.entry !== 'object' || raw.entry === null) return null;
		if (typeof raw.entry.routes !== 'string' || raw.entry.routes.length === 0) return null;
		return { id: raw.id, routes: raw.entry.routes };
	} catch {
		return null;
	}
}

function scanApps(appsRoot) {
	const apps = [];
	let entries;
	try {
		entries = fs.readdirSync(appsRoot, { withFileTypes: true });
	} catch {
		return apps;
	}
	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		const appDir = path.join(appsRoot, entry.name);
		const manifest = readManifest(appDir);
		if (!manifest) continue;
		const routesAbs = path.resolve(appDir, manifest.routes);
		if (!fs.existsSync(routesAbs)) {
			console.warn(`[sync-apps] skipping ${manifest.id}: entry.routes not found at ${routesAbs}`);
			continue;
		}
		apps.push({ id: manifest.id, routesAbs });
	}
	return apps;
}

function copyDir(src, dest) {
	fs.rmSync(dest, { recursive: true, force: true });
	fs.mkdirSync(dest, { recursive: true });
	for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
		const srcPath = path.join(src, entry.name);
		const destPath = path.join(dest, entry.name);
		if (entry.isDirectory()) {
			copyDir(srcPath, destPath);
		} else if (entry.isSymbolicLink()) {
			fs.symlinkSync(fs.readlinkSync(srcPath), destPath);
		} else {
			fs.copyFileSync(srcPath, destPath);
		}
	}
}

function linkOrCopy(src, dest) {
	if (fs.existsSync(dest) || fs.lstatSync(dest, { throwIfNoEntry: false })) {
		fs.rmSync(dest, { recursive: true, force: true });
	}
	try {
		const type = process.platform === 'win32' ? 'junction' : 'dir';
		fs.symlinkSync(src, dest, type);
	} catch (err) {
		console.warn(`[sync-apps] symlink failed for ${dest}, falling back to copy: ${err.message}`);
		copyDir(src, dest);
	}
}

const appsRoot = resolveAppsRoot();
const mountRoot = path.join(CORE_ROOT, 'src', 'routes', 'app');
const apps = scanApps(appsRoot);

fs.mkdirSync(mountRoot, { recursive: true });

const activeIds = new Set(apps.map((app) => app.id));

// Remove stale mounts for apps that no longer exist.
for (const entry of fs.readdirSync(mountRoot, { withFileTypes: true })) {
	if (entry.name === '[appId]') continue;
	if (!activeIds.has(entry.name)) {
		const target = path.join(mountRoot, entry.name);
		console.log(`[sync-apps] removing stale mount ${entry.name}`);
		fs.rmSync(target, { recursive: true, force: true });
	}
}

// Create/refresh mounts for each app.
for (const app of apps) {
	const target = path.join(mountRoot, app.id);
	const existing = fs.lstatSync(target, { throwIfNoEntry: false });
	if (existing && existing.isSymbolicLink()) {
		try {
			if (fs.realpathSync(target) === fs.realpathSync(app.routesAbs)) {
				continue; // already correct
			}
		} catch {
			// fall through and relink
		}
	}
	console.log(`[sync-apps] mounting ${app.id} -> ${app.routesAbs}`);
	linkOrCopy(app.routesAbs, target);
}

console.log(`[sync-apps] synced ${apps.length} app(s)`);
