import path from 'node:path';
import { defineConfig } from '@playwright/test';

const FIXTURE = path.resolve('./.e2e-state');

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: [['list']],
	use: {
		baseURL: 'http://localhost:4173',
		trace: 'on-first-retry'
	},
	webServer: {
		command: 'npm run dev -- --port 4173 --strictPort',
		port: 4173,
		reuseExistingServer: false,
		timeout: 60_000,
		env: {
			CURRICULUM_STATE_ROOT: FIXTURE
		}
	},
	globalSetup: './e2e/global-setup.ts'
});
