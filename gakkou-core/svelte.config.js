import adapter from '@sveltejs/adapter-auto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter: adapter(),
		alias: {
			$practice: path.resolve(__dirname, '../practice'),
			$apps: path.resolve(__dirname, '../apps')
		}
	}
};

export default config;
