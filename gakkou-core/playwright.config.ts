import path from 'node:path';
import { defineConfig } from '@playwright/test';

const FIXTURE = path.resolve('./.e2e-state');
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4173);

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: [['list']],
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'on-first-retry'
	},
	webServer: {
		command: `npm run dev -- --port ${PORT} --strictPort`,
		port: PORT,
		reuseExistingServer: false,
		timeout: 60_000,
		env: {
			CURRICULUM_STATE_ROOT: FIXTURE,
			GAKKOU_APPS_ROOT: '/home/debu/gakkou/apps',
			GAKKOU_PRACTICE_ROOT: '/home/debu/gakkou/practice'
		}
	},
	globalSetup: './e2e/global-setup.ts'
});
