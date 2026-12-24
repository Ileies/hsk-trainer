import { describe, expect, it } from 'vitest';
import { isCorrectPinyin } from './pinyin';

describe('isCorrectPinyin', () => {
	it('ignores case and spaces', () => {
		expect(isCorrectPinyin(' Ni hao', 'ni hao')).toBe(true);
		expect(isCorrectPinyin('nihao', 'ni hao')).toBe(true);
	});

	it('accepts v for ü', () => {
		expect(isCorrectPinyin('nv er', 'nu er')).toBe(true);
	});

	it('rejects wrong and empty answers', () => {
		expect(isCorrectPinyin('ni ha', 'ni hao')).toBe(false);
		expect(isCorrectPinyin('  ', 'ni hao')).toBe(false);
	});
});
