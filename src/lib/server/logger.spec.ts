import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger, describeError, redact, requestContext } from './logger';

function captureOutput() {
	const lines: string[] = [];
	const push = (line: unknown) => void lines.push(String(line));
	vi.spyOn(console, 'log').mockImplementation(push);
	vi.spyOn(console, 'warn').mockImplementation(push);
	vi.spyOn(console, 'error').mockImplementation(push);
	return lines;
}

describe('redact', () => {
	it('removes API keys, including the masked form OpenAI puts into error messages', () => {
		expect(redact('Incorrect API key provided: sk-proj-abc123XYZ789.')).not.toContain('abc123');
		expect(redact('Incorrect API key provided: sk-proj-********abcd')).toContain('[redacted]');
	});

	it('removes bearer tokens', () => {
		expect(redact('Authorization: Bearer abcdefghij1234567890')).toBe('Authorization: [redacted]');
	});

	it('leaves normal text alone', () => {
		expect(redact('answer accepted as typo')).toBe('answer accepted as typo');
	});

	it('does not mistake the app name hsk-trainer (e.g. in file paths) for a key', () => {
		const path = '/var/www/hsk-trainer/node_modules/openai/client.mjs:449:30';
		expect(redact(path)).toBe(path);
	});
});

describe('describeError', () => {
	it('extracts provider fields from OpenAI style errors', () => {
		const err = Object.assign(new Error('401 Incorrect API key'), {
			name: 'AuthenticationError',
			status: 401,
			code: 'invalid_api_key',
			type: 'invalid_request_error',
			requestID: 'req_123'
		});
		expect(describeError(err)).toMatchObject({
			name: 'AuthenticationError',
			message: '401 Incorrect API key',
			status: 401,
			code: 'invalid_api_key',
			request_id: 'req_123'
		});
	});

	it('includes a stack only for errors without an HTTP status', () => {
		const bug = describeError(new TypeError('x is undefined'));
		expect(bug.stack).toEqual(expect.any(String));

		const api = describeError(Object.assign(new Error('429'), { status: 429 }));
		expect(api.stack).toBeUndefined();
	});

	it('handles non-Error values', () => {
		expect(describeError('boom')).toEqual({ message: 'boom' });
	});
});

describe('logger output', () => {
	beforeEach(() => {
		delete process.env.JOURNAL_STREAM;
		delete process.env.LOG_LEVEL;
	});
	afterEach(() => {
		vi.restoreAllMocks();
		delete process.env.JOURNAL_STREAM;
		delete process.env.LOG_LEVEL;
	});

	it('writes logfmt with level, scope, message and quoted fields', () => {
		const lines = captureOutput();
		createLogger('ai').info('AI request ok', { op: 'explain', ms: 812, note: 'has space' });
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain('level=info scope=ai msg="AI request ok" op=explain ms=812');
		expect(lines[0]).toContain('note="has space"');
	});

	it('skips undefined fields and expands Error values', () => {
		const lines = captureOutput();
		createLogger('x').error('failed', { skipped: undefined, err: new Error('nope') });
		expect(lines[0]).not.toContain('skipped');
		expect(lines[0]).toContain('err.message=nope');
	});

	it('never prints API keys', () => {
		const lines = captureOutput();
		createLogger('ai').error('failed', { message: 'bad key sk-proj-SECRETSECRET123' });
		expect(lines[0]).not.toContain('SECRETSECRET');
	});

	it('adds journald priority prefixes under systemd, without a timestamp', () => {
		process.env.JOURNAL_STREAM = '8:12345';
		const lines = captureOutput();
		const log = createLogger('t');
		log.info('i');
		log.warn('w');
		log.error('e');
		expect(lines[0]).toMatch(/^<6>level=info/);
		expect(lines[1]).toMatch(/^<4>level=warn/);
		expect(lines[2]).toMatch(/^<3>level=error/);
	});

	it('prefixes an ISO timestamp outside systemd', () => {
		const lines = captureOutput();
		createLogger('t').info('hello');
		expect(lines[0]).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z level=info/);
	});

	it('honours LOG_LEVEL', () => {
		process.env.LOG_LEVEL = 'warn';
		const lines = captureOutput();
		const log = createLogger('t');
		log.debug('d');
		log.info('i');
		log.warn('w');
		log.error('e');
		expect(lines).toHaveLength(2);

		process.env.LOG_LEVEL = 'debug';
		log.debug('d');
		expect(lines).toHaveLength(3);
	});

	it('tags lines inside a request with rid and user', () => {
		const lines = captureOutput();
		requestContext.run({ rid: 'ab12cd34', method: 'POST', path: '/api/explain', userId: 7 }, () => {
			createLogger('t').info('inside');
		});
		createLogger('t').info('outside');
		expect(lines[0]).toContain('rid=ab12cd34 user=7');
		expect(lines[1]).not.toContain('rid=');
	});
});
