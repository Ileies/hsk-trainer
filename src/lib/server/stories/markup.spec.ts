import { describe, expect, it } from 'vitest';
import { masteryOf, pinyinText } from '#lib/stories.js';
import { buildVocabIndex, joinPinyin, parseSentence, type Lexicon } from './markup';

const word = (id: number, hanzi: string, pinyin: string, english: string) => ({
	id,
	hanzi,
	pinyin,
	english,
	hskLevel: 1
});

const vocab = buildVocabIndex([
	word(1, '他', 'tā', 'he, him'),
	word(2, '说', 'shuō', 'to speak, to say'),
	word(3, '看', 'kàn', 'to look, to watch'),
	word(4, '到', 'dào', 'to arrive'),
	word(5, '还', 'hái', 'still, yet'),
	word(6, '还', 'huán', 'to return'),
	word(7, '米饭', 'mǐ fàn', 'rice'),
	word(8, '好', 'hǎo', 'good')
]);
const lexicon: Lexicon = {
	李月: { pinyin: 'Lǐ Yuè', en: 'Li Yue' },
	饭: { pinyin: 'fàn', en: 'meal', parts: ['米饭'] }
};
const parse = (markup: string) => parseSentence(markup, vocab, lexicon);

describe('parseSentence', () => {
	it('attaches punctuation to the words', () => {
		const [he, says, good] = parse('他 说：“好！”');
		expect(he).toMatchObject({ text: '他', gloss: 'he', before: '', after: '' });
		expect(says).toMatchObject({ text: '说', gloss: 'speak', after: '：' });
		expect(good).toMatchObject({ before: '“', after: '！”' });
	});

	it('picks the vocabulary entry by reading', () => {
		expect(parse('还')[0].vocabIds).toEqual([5]);
		expect(parse('还[huán]')[0].vocabIds).toEqual([6]);
	});

	it('joins compounds and keeps their parts', () => {
		expect(parse('看+到{to see}')[0]).toMatchObject({
			text: '看到',
			pinyin: 'kàndào',
			gloss: 'to see',
			vocabIds: [3, 4],
			isVocab: true
		});
	});

	it('does not let a related word stand for its vocabulary', () => {
		expect(parse('饭')[0]).toMatchObject({ vocabIds: [7], isVocab: false });
	});

	it('gives names no meaning', () => {
		expect(parse('李月')[0]).toMatchObject({ pinyin: 'Lǐ Yuè', gloss: '', vocabIds: [] });
	});

	it('rejects unknown words and stray punctuation', () => {
		expect(() => parse('他 猫')).toThrow('猫');
		expect(() => parse('他 “')).toThrow('Dangling');
	});
});

describe('masteryOf', () => {
	const pinyin = { learned: true, hanziLearned: false };
	const hanzi = { learned: true, hanziLearned: true };
	const forgotten = { learned: false, hanziLearned: false };

	it('takes the weakest part of a compound', () => {
		const [compound] = parse('看+到');
		expect(masteryOf(compound, {})).toBe('new');
		expect(masteryOf(compound, { 3: hanzi, 4: pinyin })).toBe('pinyin');
		expect(masteryOf(compound, { 3: hanzi, 4: hanzi })).toBe('hanzi');
	});

	it('follows the related vocabulary until the word has a state of its own', () => {
		const [meal] = parse('饭');
		expect(masteryOf(meal, { 7: pinyin })).toBe('pinyin');
		expect(masteryOf(meal, { 7: pinyin, '饭 fàn': hanzi })).toBe('hanzi');
		expect(masteryOf(meal, { 7: hanzi, '饭 fàn': forgotten })).toBe('new');
	});

	it('only asks for the characters of a name', () => {
		const [name] = parse('李月');
		expect(masteryOf(name, {})).toBe('pinyin');
		expect(masteryOf(name, { '李月 Lǐ Yuè': hanzi })).toBe('hanzi');
	});
});

describe('joinPinyin', () => {
	it('writes the syllables of a word together', () => {
		expect(joinPinyin('jī huì')).toBe('jīhuì');
		expect(joinPinyin('Xī ān')).toBe("Xī'ān");
	});

	it('keeps surname and given name apart', () => {
		expect(joinPinyin('Lǐ Yuè')).toBe('Lǐ Yuè');
	});
});

describe('pinyinText', () => {
	it('capitalizes sentences and quotes', () => {
		expect(pinyinText(parse('他 说：“好。”'))).toBe('Tā shuō: “Hǎo.”');
		expect(pinyinText(parse('他 好。他 说。'))).toBe('Tā hǎo. Tā shuō.');
	});

	it('goes on in lower case after a quoted question or exclamation', () => {
		expect(pinyinText(parse('“好！” 他 说。'))).toBe('“Hǎo!” tā shuō.');
		expect(pinyinText(parse('“好！” “好。”'))).toBe('“Hǎo!” “Hǎo.”');
	});
});
