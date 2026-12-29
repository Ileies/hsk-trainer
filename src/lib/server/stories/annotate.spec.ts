import { describe, expect, it } from 'vitest';
import { buildVocabIndex } from '#lib/stories/markup.js';
import { buildAnnotatePrompt, readAnnotation, type AnnotateInput } from './annotate';

const word = (id: number, hanzi: string, pinyin: string, english: string) => ({
	id,
	hanzi,
	pinyin,
	english,
	hskLevel: 1
});
const input: AnnotateInput = {
	zh: '小美看到猫。',
	en: 'Xiaomei saw a cat.',
	hskLevel: 1,
	context: ['今天很冷。'],
	vocab: buildVocabIndex([
		word(1, '看', 'kàn', 'to look'),
		word(2, '到', 'dào', 'to arrive'),
		word(3, '猫', 'māo', 'cat')
	]),
	lexicon: {}
};
const good = {
	zh: '小美 看+到{to see} 猫。',
	en: '[Xiaomei|小美] [saw|看到] a [cat|猫].',
	words: [{ word: '小美', pinyin: 'Xiǎoměi', meaning: 'Xiaomei' }]
};
const read = (change: object = {}) => readAnnotation(JSON.stringify({ ...good, ...change }), input);

describe('buildAnnotatePrompt', () => {
	it('has the sentence, the context and what the dictionary knows', () => {
		const prompt = buildAnnotatePrompt(input);
		expect(prompt).toContain('Sentence: 小美看到猫。');
		expect(prompt).toContain('今天很冷。');
		expect(prompt).toContain('猫 = māo, cat');
		expect(prompt).toContain('小美 = NOT IN THE DICTIONARY');
	});
});

describe('readAnnotation', () => {
	it('returns what the story can use', () => {
		expect(read()).toEqual({
			zh: good.zh,
			en: good.en,
			words: { 小美: { pinyin: 'Xiǎoměi', en: 'Xiaomei' } }
		});
	});

	it('does not let the AI change the text', () => {
		expect(() => read({ zh: '小美 看+到{to see} 狗。' })).toThrow();
		expect(() => read({ zh: '小美 看 猫。' })).toThrow();
		expect(() => read({ en: '[Xiaomei|小美] [spotted|看到] a [cat|猫].' })).toThrow('translation');
	});

	it('writes a translation when there is none', () => {
		const en = '[Xiaomei|小美] [spotted|看到] a [cat|猫].';
		expect(readAnnotation(JSON.stringify({ ...good, en }), { ...input, en: '' }).en).toBe(en);
	});

	it('refuses broken links and words without a meaning', () => {
		expect(() => read({ en: 'Xiaomei saw a cat.' })).toThrow('no links');
		expect(() => read({ en: '[Xiaomei|小美] [saw|看见] a [cat|猫].' })).toThrow('看见');
		expect(() => read({ words: [] })).toThrow('小美');
		expect(() => read({ words: [{ word: '小美', pinyin: 'xiǎoměi', meaning: '' }] })).toThrow(
			'no meaning'
		);
		expect(() => readAnnotation('Sorry', input)).toThrow('JSON');
	});

	it('ignores new entries for known words', () => {
		const words = [...good.words, { word: '猫', pinyin: 'gǒu', meaning: 'dog' }];
		expect(Object.keys(read({ words }).words)).toEqual(['小美']);
	});
});
