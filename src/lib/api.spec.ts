import { describe, expect, it } from 'vitest';
import { readTextStream } from './api';

/** A response whose body arrives in the given pieces. */
function respond(...parts: (string | Uint8Array)[]) {
	const encoder = new TextEncoder();
	return new Response(
		new ReadableStream<Uint8Array>({
			start(controller) {
				for (const part of parts) {
					controller.enqueue(typeof part === 'string' ? encoder.encode(part) : part);
				}
				controller.close();
			}
		})
	);
}

async function collect(res: Response) {
	const pieces: string[] = [];
	for await (const text of readTextStream(res)) pieces.push(text);
	return pieces;
}

describe('readTextStream', () => {
	it('returns the pieces of text until the end is confirmed', async () => {
		const res = respond('{"text":"Bǐ means "}\n{"text":"pen."}\n', '{"done":true}\n');
		expect(await collect(res)).toEqual(['Bǐ means ', 'pen.']);
	});

	it('joins lines and characters that are split between network chunks', async () => {
		const bytes = new TextEncoder().encode('{"text":"qiān bǐ"}\n{"done":true}\n');
		const res = respond(...Array.from(bytes, (byte) => new Uint8Array([byte])));
		expect(await collect(res)).toEqual(['qiān bǐ']);
	});

	it('throws the error the server reports', async () => {
		const res = respond('{"text":"Bǐ"}\n{"error":"interrupted"}\n');
		await expect(collect(res)).rejects.toThrow('interrupted');
	});

	it('throws when the connection ends before the text is complete', async () => {
		await expect(collect(respond('{"text":"Bǐ"}\n'))).rejects.toThrow('ended before');
	});
});
