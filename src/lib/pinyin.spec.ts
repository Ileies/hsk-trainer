import { describe, expect, it } from 'vitest';
import { isCorrectPinyin, stripTones } from './pinyin';

describe('stripTones', () => {
	it('removes tone marks and the dots of ü', () => {
		expect(stripTones('nǐ hǎo')).toBe('ni hao');
		expect(stripTones('nǚ ér')).toBe('nu er');
	});

	it('handles combining marks and keeps other text', () => {
		expect(stripTones('nǐ'.normalize('NFD'))).toBe('ni');
		expect(stripTones('你好 hello')).toBe('你好 hello');
	});
});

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
