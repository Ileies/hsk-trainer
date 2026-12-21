/**
 * Small structured logger (logfmt) for the server.
 *
 * - Output goes to stdout/stderr, so `journalctl -u hsk-trainer` shows it.
 * - Under systemd (`JOURNAL_STREAM` is set) each line gets a `<N>` syslog priority prefix, so
 *   `journalctl -p warning -u hsk-trainer` filters by level. Journald adds the timestamp itself.
 * - Elsewhere (dev) lines get an ISO timestamp instead.
 * - `LOG_LEVEL` = debug | info | warn | error (default: info).
 * - Every line inside a request automatically carries `rid` (and `user` once known), see
 *   `requestContext`. The same `rid` is sent back to the browser as the `x-request-id` header.
 * - API keys are redacted from everything that is logged.
 *
 * Uses only `process.env` and node built-ins so it also works in scripts and unit tests.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
export type LogLevel = keyof typeof LEVELS;

/** Syslog priorities understood by journald via the `<N>` line prefix. */
const SYSLOG_PRIORITY: Record<LogLevel, number> = { debug: 7, info: 6, warn: 4, error: 3 };

export type LogFields = Record<string, unknown>;

export interface RequestContext {
	rid: string;
	method: string;
	path: string;
	userId?: number;
}

/** Set by `handle` in hooks.server.ts; read by the logger so every line is correlated. */
export const requestContext = new AsyncLocalStorage<RequestContext>();

function configuredLevel(): LogLevel {
	const raw = process.env.LOG_LEVEL?.trim().toLowerCase();
	return raw && raw in LEVELS ? (raw as LogLevel) : 'info';
}

export function isLevelEnabled(level: LogLevel): boolean {
	return LEVELS[level] >= LEVELS[configuredLevel()];
}

// `\b` keeps "hsk-trainer" (the app's own name and install path) from being mistaken for a key.
const SECRET_PATTERNS = [/\bsk-[A-Za-z0-9_*-]{6,}/g, /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi];

/** Strip anything that looks like an API key or bearer token. */
export function redact(text: string): string {
	return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, '[redacted]'), text);
}

const MAX_VALUE_LENGTH = 800;

function formatValue(value: unknown): string {
	let text: string;
	if (value === null) text = 'null';
	else if (typeof value === 'string') text = value;
	else if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint')
		text = String(value);
	else if (value instanceof Date) text = value.toISOString();
	else {
		try {
			text = JSON.stringify(value) ?? String(value);
		} catch {
			text = String(value);
		}
	}

	text = redact(text);
	if (text.length > MAX_VALUE_LENGTH) text = text.slice(0, MAX_VALUE_LENGTH) + '...(truncated)';
	return text === '' || /[\s"=\\]/.test(text) ? JSON.stringify(text) : text;
}

/**
 * Flatten an error (also OpenAI `APIError`s, duck-typed) into loggable fields:
 * name, message, HTTP status, provider error code/type and request id.
 * A short stack is added only for errors without an HTTP status: for an API error the SDK
 * internals in the stack say nothing, for a real bug they say where it happened.
 */
export function describeError(err: unknown): LogFields {
	if (!(err instanceof Error)) return { message: String(err) };

	const e = err as Error & {
		status?: number;
		code?: string | null;
		type?: string;
		param?: string | null;
		requestID?: string | null;
		cause?: unknown;
	};

	return {
		name: e.name,
		message: e.message,
		status: e.status,
		code: e.code ?? undefined,
		type: e.type,
		param: e.param ?? undefined,
		request_id: e.requestID ?? undefined,
		cause: e.cause instanceof Error ? e.cause.message : e.cause,
		stack:
			e.status === undefined
				? e.stack
						?.split('\n')
						.slice(1, 6)
						.map((l) => l.trim())
						.join(' | ')
				: undefined
	};
}

function formatFields(fields: LogFields): string {
	const parts: string[] = [];
	for (const [key, value] of Object.entries(fields)) {
		if (value === undefined) continue;
		if (value instanceof Error) {
			// Expand errors as `key.name=... key.message=...`
			for (const [k, v] of Object.entries(describeError(value))) {
				if (v !== undefined) parts.push(`${key}.${k}=${formatValue(v)}`);
			}
		} else {
			parts.push(`${key}=${formatValue(value)}`);
		}
	}
	return parts.join(' ');
}

const underJournald = () => Boolean(process.env.JOURNAL_STREAM);

function write(level: LogLevel, scope: string, msg: string, fields: LogFields = {}) {
	if (!isLevelEnabled(level)) return;

	const ctx = requestContext.getStore();
	const context: LogFields = ctx ? { rid: ctx.rid, user: ctx.userId } : {};

	const body = [
		`level=${level}`,
		`scope=${scope}`,
		`msg=${formatValue(msg)}`,
		formatFields({ ...context, ...fields })
	]
		.filter(Boolean)
		.join(' ');

	const line = underJournald()
		? `<${SYSLOG_PRIORITY[level]}>${body}`
		: `${new Date().toISOString()} ${body}`;

	if (level === 'error') console.error(line);
	else if (level === 'warn') console.warn(line);
	else console.log(line);
}

export interface Logger {
	debug(msg: string, fields?: LogFields): void;
	info(msg: string, fields?: LogFields): void;
	warn(msg: string, fields?: LogFields): void;
	error(msg: string, fields?: LogFields): void;
}

export function createLogger(scope: string): Logger {
	return {
		debug: (msg, fields) => write('debug', scope, msg, fields),
		info: (msg, fields) => write('info', scope, msg, fields),
		warn: (msg, fields) => write('warn', scope, msg, fields),
		error: (msg, fields) => write('error', scope, msg, fields)
	};
}

/** Milliseconds elapsed since `start` (a `performance.now()` value), rounded. */
export function elapsedMs(start: number): number {
	return Math.round(performance.now() - start);
}
