import { describe, expect, it } from 'vitest';
import { AI_MODEL, resolveOpenAIKey } from './ai-config';

describe('resolveOpenAIKey', () => {
	it('reads the standard OPENAI_API_KEY (what the agenix secret on prod defines)', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: 'sk-abc' })).toEqual({
			key: 'sk-abc',
			source: 'OPENAI_API_KEY'
		});
	});

	it('falls back to the legacy OPENAI_KEY', () => {
		expect(resolveOpenAIKey({ OPENAI_KEY: 'sk-legacy' })).toEqual({
			key: 'sk-legacy',
			source: 'OPENAI_KEY'
		});
	});

	it('prefers OPENAI_API_KEY when both are set', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: 'sk-new', OPENAI_KEY: 'sk-old' })?.key).toBe(
			'sk-new'
		);
	});

	it('skips an empty or whitespace-only OPENAI_API_KEY and uses the legacy one', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: '  \n', OPENAI_KEY: 'sk-old' })?.source).toBe(
			'OPENAI_KEY'
		);
	});

	it('trims whitespace and trailing newlines from secret files', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: ' sk-abc\n' })?.key).toBe('sk-abc');
	});

	it('returns null when nothing is configured', () => {
		expect(resolveOpenAIKey({})).toBeNull();
		expect(resolveOpenAIKey({ OPENAI_API_KEY: '', OPENAI_KEY: null })).toBeNull();
	});
});

describe('AI_MODEL', () => {
	it('is gpt-6-luna', () => {
		expect(AI_MODEL).toBe('gpt-6-luna');
	});
});
