/**
 * Client-side helpers for talking to the app's own API.
 *
 * The server answers failures with `{ message }` and tags every response with an `x-request-id`
 * header. Logging both to the browser console lets you jump straight to the matching server
 * log lines: `journalctl -u hsk-trainer | grep rid=<id>`.
 */

/** Log a non-OK response to the console and return the server's error message. */
export async function reportApiFailure(label: string, res: Response): Promise<string> {
	let message = res.statusText || `HTTP ${res.status}`;
	try {
		const body = await res.clone().json();
		if (typeof body?.message === 'string') message = body.message;
	} catch {
		// body was not JSON, keep the status text
	}

	const rid = res.headers.get('x-request-id') ?? 'n/a';
	console.error(
		`[${label}] request failed: HTTP ${res.status} "${message}" (server request id: ${rid})`
	);
	return message;
}

/** Log an exception from a failed request (network down, invalid JSON, ...). */
export function reportClientError(label: string, err: unknown): void {
	console.error(`[${label}] request failed before a usable response arrived`, err);
}
