/**
 * The single entry point for every OpenAI call in the web app.
 *
 * - resolves the API key (OPENAI_API_KEY) and fixes the model (`AI_MODEL`)
 * - logs every call: operation, duration, token usage, provider status
 * - logs every failure with the provider's HTTP status, error code and request id
 * - turns failures into proper HTTP errors (503 not configured, 429 rate limit, 504 timeout, 502 other)
 *   instead of anonymous 500s, so the browser console and the journal tell the same story
 */
import { error } from '@sveltejs/kit';
import OpenAI from 'openai';
import type {
	Response,
	ResponseCreateParamsNonStreaming
} from 'openai/resources/responses/responses';
import { OPENAI_API_KEY } from '$app/env/private';
import { AI_MODEL, resolveOpenAIKey } from '#lib/server/ai-config.js';
import { createLogger, elapsedMs } from '#lib/server/logger.js';

const log = createLogger('ai');

/** Calls slower than this get a warning (flex tier can be slow, this is only a hint). */
const SLOW_CALL_MS = 15_000;

/** The configured OpenAI key, or null when OPENAI_API_KEY is unset or blank. */
export function getOpenAIKey(): string | null {
	return resolveOpenAIKey({ OPENAI_API_KEY });
}

let cached: { key: string; client: OpenAI } | undefined;

function getClient(op: string): OpenAI {
	const key = getOpenAIKey();
	if (!key) {
		log.error('OPENAI_API_KEY is not configured, AI request refused', { op });
		error(503, 'AI is not configured on the server');
	}

	if (cached?.key !== key) {
		cached = {
			key,
			client: new OpenAI({
				apiKey: key,
				// Surface SDK-internal events (retries after 429/5xx, connection errors) in our log format.
				// Its "succeeded" lines duplicate our own "AI request ok" line, so they stay at debug level;
				// everything else the SDK reports at info level (retries, failures) is worth a warning.
				logLevel: 'info',
				logger: {
					debug: (msg) => log.debug(`sdk: ${msg}`),
					info: (msg) =>
						msg.includes(' succeeded with status ')
							? log.debug(`sdk: ${msg}`)
							: log.warn(`sdk: ${msg}`),
					warn: (msg) => log.warn(`sdk: ${msg}`),
					error: (msg) => log.error(`sdk: ${msg}`)
				}
			})
		};
	}
	return cached.client;
}

function hintFor(e: InstanceType<typeof OpenAI.APIError>): string | undefined {
	if (e.status === 401) return 'OpenAI rejected the API key: check the secret on the host';
	if (e.status === 403) return 'The API key has no access to this model or project';
	if (e.status === 404 || e.code === 'model_not_found')
		return `Model ${AI_MODEL} not found or not available for this key`;
	if (e.status === 429) return 'Rate limit or quota exceeded (or flex capacity unavailable)';
	return undefined;
}

function rethrowAsHttpError(op: string, e: unknown, ms: number): never {
	if (e instanceof OpenAI.APIConnectionTimeoutError) {
		log.error('AI request timed out', { op, model: AI_MODEL, ms, err: e });
		error(504, 'AI request timed out');
	}
	if (e instanceof OpenAI.APIConnectionError) {
		log.error('AI request could not reach OpenAI', { op, model: AI_MODEL, ms, err: e });
		error(502, 'Could not reach the AI provider');
	}
	if (e instanceof OpenAI.APIError) {
		log.error('AI request rejected by OpenAI', {
			op,
			model: AI_MODEL,
			ms,
			hint: hintFor(e),
			err: e
		});
		if (e.status === 429) error(429, 'AI provider rate limit reached, try again shortly');
		error(502, `AI provider error${e.status ? ` (${e.status})` : ''}`);
	}

	log.error('AI request failed unexpectedly', { op, model: AI_MODEL, ms, err: e });
	error(502, 'AI request failed');
}

type GenerateParams = Omit<ResponseCreateParamsNonStreaming, 'model' | 'store' | 'stream'>;

/**
 * Log the outcome of a finished call.
 * Throws a SvelteKit HTTP error when the call produced no text.
 */
function logOutcome(op: string, response: Response, text: string, ms: number, firstMs?: number) {
	const usage = response.usage;
	const fields = {
		op,
		model: response.model,
		tier: response.service_tier ?? undefined,
		status: response.status,
		ms,
		first_text_ms: firstMs,
		tokens_in: usage?.input_tokens,
		tokens_out: usage?.output_tokens,
		tokens_reasoning: usage?.output_tokens_details?.reasoning_tokens,
		chars: text.length,
		response_id: response.id
	};

	if (!text) {
		// Typical cause: reasoning ate the whole max_output_tokens budget.
		log.error('AI returned no text', {
			...fields,
			incomplete_reason: response.incomplete_details?.reason,
			api_error: response.error?.message
		});
		error(502, 'AI returned an empty response');
	}

	if (response.status && response.status !== 'completed') {
		log.warn('AI response is incomplete, using partial text', {
			...fields,
			incomplete_reason: response.incomplete_details?.reason
		});
	} else if (ms > SLOW_CALL_MS) {
		log.warn('AI request was slow', fields);
	} else {
		log.info('AI request ok', fields);
	}
}

/**
 * Run one `responses.create` call and return the trimmed output text.
 * Throws a SvelteKit HTTP error (already logged) on any failure, including an empty answer.
 */
export async function generateText(op: string, params: GenerateParams): Promise<string> {
	const client = getClient(op);
	const started = performance.now();

	let response;
	try {
		response = await client.responses.create({ ...params, model: AI_MODEL, store: false });
	} catch (e) {
		rethrowAsHttpError(op, e, elapsedMs(started));
	}

	const text = (response.output_text ?? '').trim();
	logOutcome(op, response, text, elapsedMs(started));
	return text;
}

async function* readText(op: string, params: GenerateParams): AsyncGenerator<string, void> {
	const client = getClient(op);
	const started = performance.now();

	let text = '';
	let firstMs: number | undefined;
	let response: Response | undefined;
	try {
		const events = await client.responses.create({
			...params,
			model: AI_MODEL,
			store: false,
			stream: true
		});
		for await (const event of events) {
			switch (event.type) {
				case 'response.output_text.delta':
					firstMs ??= elapsedMs(started);
					text += event.delta;
					yield event.delta;
					break;
				case 'response.completed':
				case 'response.incomplete':
					response = event.response;
					break;
				case 'response.failed':
					throw new Error(`OpenAI failed the response: ${event.response.error?.message}`);
				case 'error':
					throw new Error(`OpenAI stream error: ${event.message}`);
			}
		}
		if (!response) throw new Error('OpenAI ended the stream without finishing the response');
	} catch (e) {
		rethrowAsHttpError(op, e, elapsedMs(started));
	}

	logOutcome(op, response, text.trim(), elapsedMs(started), firstMs);
}

/**
 * Like `generateText`, but returns the text piece by piece while the model writes it.
 *
 * Resolves when the first piece is there, so everything that fails before that (no key, rate limit,
 * provider down, empty answer) still throws a SvelteKit HTTP error and can become the status of the
 * response. A failure after that throws the same error, already logged, while iterating.
 */
export async function streamText(
	op: string,
	params: GenerateParams
): Promise<AsyncGenerator<string, void>> {
	const pieces = readText(op, params);
	const first = await pieces.next();

	return (async function* () {
		if (!first.done) yield first.value;
		yield* pieces;
	})();
}
