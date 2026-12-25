import { describe, expect, it } from 'vitest';
import { attachMarks, masteryOf, pinyinText, unreadWords } from '#lib/stories.js';
import {
	buildVocabIndex,
	joinPinyin,
	parseSentence,
	parseTranslation,
	type Lexicon
} from './markup';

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

describe('parseTranslation', () => {
	it('links English to the Chinese words', () => {
		const { english, mix } = parseTranslation('The [meal|饭] is [good|好].', parse('饭 好。'));
		expect(english).toBe('The meal is good.');
		expect(mix).toEqual([
			{ text: 'The ', tokens: [] },
			{ text: 'meal', tokens: [0] },
			{ text: ' is ', tokens: [] },
			{ text: 'good', tokens: [1] },
			{ text: '.', tokens: [] }
		]);
	});

	it('links several words at once and repeated words in order', () => {
		const { mix } = parseTranslation('[He says|他 说] [he|他]', parse('他 说 他。'));
		expect(mix.map((part) => part.tokens)).toEqual([[0, 1], [], [2]]);
	});

	it('prefers words that stand together', () => {
		const { mix } = parseTranslation('[He says|他 说]', parse('他 好，他 说。'));
		expect(mix[0].tokens).toEqual([2, 3]);
	});

	it('rejects links that lead nowhere and broken brackets', () => {
		const tokens = parse('他 说。');
		expect(() => parseTranslation('[cat|猫]', tokens)).toThrow('猫');
		expect(() => parseTranslation('[he|他] and [he|他]', tokens)).toThrow('他');
		expect(() => parseTranslation('[he] says', tokens)).toThrow('Malformed');
		expect(() => parseTranslation('[he|他 says', tokens)).toThrow('Stray');
	});
});

describe('attachMarks', () => {
	const marks = (markup: string, chinese: string) =>
		attachMarks(parseTranslation(markup, parse(chinese)).mix)
			.map(({ prefix, text, suffix }) => [prefix, text, suffix].filter(Boolean).join('|'))
			.filter(Boolean);

	it('keeps punctuation next to the linked words', () => {
		expect(marks('"[He|他]," [he|他] said, "is [good|好]."', '他 他 好。')).toEqual([
			'"|He|,"',
			' ',
			'he',
			' said, "is ',
			'good|."'
		]);
		expect(marks('[He|他] "[good|好]"', '他 好。')).toEqual(['He', ' ', '"|good|"']);
	});
});

describe('unreadWords', () => {
	it('lists the linked words that are not known in characters', () => {
		const tokens = parse('他 说 好。');
		const sentence = { tokens, ...parseTranslation('[He|他] says [well|好].', tokens) };
		const hanzi = { learned: true, hanziLearned: true };
		expect(unreadWords(sentence, { 1: hanzi }).map((w) => w.text)).toEqual(['好']);
		// 说 has no link, so it does not hold the sentence back
		expect(unreadWords(sentence, { 1: hanzi, 8: hanzi })).toEqual([]);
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
