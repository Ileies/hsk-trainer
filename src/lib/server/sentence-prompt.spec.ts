import { describe, expect, it } from 'vitest';
import { buildSentencePrompt, parseSentences } from './sentence-prompt';

const word = { hanzi: '一般', pinyin: 'yī bān', english: 'ordinary, average', hskLevel: 3 };
const good = [
	'Zhè shì yī bān de cài. - This is ordinary food.',
	'Tā de chéngjì yībān. - His grades are average.',
	'Wǒ yì bān hěn zǎo qǐchuáng. - I usually get up early.'
];

describe('buildSentencePrompt', () => {
	it('names the word and only mentions rejected sentences when there are some', () => {
		expect(buildSentencePrompt(word)).toContain('一般 (yī bān), meaning: ordinary, average');
		expect(buildSentencePrompt(word)).not.toContain('reported');
		expect(buildSentencePrompt(word, 'Old one. - Old.')).toMatch(
			/reported[^]*\nOld one\. - Old\.$/
		);
	});
});

describe('parseSentences', () => {
	it('accepts three sentences and removes empty lines', () => {
		expect(parseSentences(`\n${good.join('\n\n')}\n`, word)).toBe(good.join('\n'));
	});

	it.each([
		['the wrong number of lines', good.slice(1)],
		['a missing translation', [good[0], good[1], 'Wǒ yī bān hěn zǎo qǐchuáng.']],
		['Chinese characters', [good[0], good[1], 'Wǒ yī bān hěn 早 qǐchuáng. - I get up early.']],
		['pinyin without tones', [good[0], good[1], 'Wo yi ban hen zao qichuang. - I get up early.']],
		['a sentence without the word', [good[0], good[1], 'Wǒ hěn zǎo qǐchuáng. - I get up early.']]
	])('rejects %s', (_, lines) => {
		expect(parseSentences(lines.join('\n'), word)).toBeNull();
	});
});
