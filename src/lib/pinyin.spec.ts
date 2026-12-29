import { describe, expect, it } from 'vitest';
import { isCorrectPinyin, isObviousTypo, stripTones, toneMarks } from './pinyin';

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

describe('toneMarks', () => {
	it('puts the mark on the right vowel', () => {
		expect(toneMarks('xiao3 mei3')).toBe('xiǎo měi');
		expect(toneMarks('gou3 gui4 liu2 dui4 xiong2')).toBe('gǒu guì liú duì xióng');
		expect(toneMarks('Li3 Yue4')).toBe('Lǐ Yuè');
		expect(toneMarks('nv3er2 lu:4')).toBe('nǚér lǜ');
	});

	it('leaves the neutral tone and finished pinyin alone', () => {
		expect(toneMarks('ma5 wù nǐ hǎo')).toBe('ma wù nǐ hǎo');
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

describe('isObviousTypo', () => {
	it('accepts one wrong letter in a word of five letters or more', () => {
		expect(isObviousTypo('pemg you', 'peng you')).toBe(true);
		expect(isObviousTypo('ch', 'cha')).toBe(false);
	});

	it('accepts two wrong letters only in long words', () => {
		expect(isObviousTypo('huo xe zhan', 'huo che zhan')).toBe(true);
		expect(isObviousTypo('dain nao', 'dian nao')).toBe(false);
		expect(isObviousTypo('huoo chee zhan', 'huo che zhan')).toBe(true);
	});

	it('rejects other words and empty answers', () => {
		expect(isObviousTypo('ji', 'fei ji')).toBe(false);
		expect(isObviousTypo('  ', 'peng you')).toBe(false);
	});
});
