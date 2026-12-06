/**
 * Derive the mounted app's base path from a request URL pathname.
 *
 * Apps are mounted under `/app/<appId>/...`. Given a pathname like
 * `/app/assignments/math-intro/3`, this returns `/app/assignments`. On any path
 * that is not under an app (e.g. `/` or `/curriculum/...`), it returns ''.
 */
export function appBase(pathname: string): string {
	const seg = pathname.split('/');
	if (seg[1] === 'app' && seg[2]) {
		return `/app/${seg[2]}`;
	}
	return '';
}
