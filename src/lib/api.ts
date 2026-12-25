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

/** One line of a streamed text response. `done` tells a complete text from a lost connection. */
export type TextStreamMessage = { text: string } | { done: true } | { error: string };

/** Read a streamed text response piece by piece. Throws when the text does not arrive completely. */
export async function* readTextStream(res: Response): AsyncGenerator<string, void> {
	if (!res.body) throw new Error('The response has no body');
	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';

	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) throw new Error('The response ended before the text was complete');

			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			buffer = lines.pop() ?? '';

			for (const line of lines) {
				const message = JSON.parse(line) as TextStreamMessage;
				if ('text' in message) yield message.text;
				else if ('error' in message) throw new Error(message.error);
				else return;
			}
		}
	} finally {
		// Also reached when the caller stops reading early
		reader.cancel().catch(() => {});
	}
}
