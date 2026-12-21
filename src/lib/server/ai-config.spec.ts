import { describe, expect, it } from 'vitest';
import { AI_MODEL, resolveOpenAIKey } from './ai-config';

describe('resolveOpenAIKey', () => {
	it('reads OPENAI_API_KEY (what the agenix secret on prod defines)', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: 'sk-abc' })).toBe('sk-abc');
	});

	it('trims whitespace and trailing newlines from secret files', () => {
		expect(resolveOpenAIKey({ OPENAI_API_KEY: ' sk-abc\n' })).toBe('sk-abc');
	});

	it('returns null when unset, empty or blank', () => {
		expect(resolveOpenAIKey({})).toBeNull();
		expect(resolveOpenAIKey({ OPENAI_API_KEY: '' })).toBeNull();
		expect(resolveOpenAIKey({ OPENAI_API_KEY: '  \n' })).toBeNull();
		expect(resolveOpenAIKey({ OPENAI_API_KEY: null })).toBeNull();
	});

	it('ignores the old OPENAI_KEY name', () => {
		expect(resolveOpenAIKey({ OPENAI_KEY: 'sk-old' } as never)).toBeNull();
	});
});

describe('AI_MODEL', () => {
	it('is gpt-6-luna', () => {
		expect(AI_MODEL).toBe('gpt-6-luna');
	});
});
