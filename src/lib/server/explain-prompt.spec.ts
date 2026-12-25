import { describe, expect, it } from 'vitest';
import { buildExplainPrompt } from './explain-prompt';

const pencil = { hanzi: '铅笔', pinyin: 'qiān bǐ', english: 'pencil', hskLevel: 3 };

describe('buildExplainPrompt', () => {
	it('gives the model the mistake and the vocabulary around it', () => {
		const { input } = buildExplainPrompt({
			word: pencil,
			typed: 'bi',
			typedWords: [{ hanzi: '比', pinyin: 'bǐ', english: 'to compare, than' }],
			relatedWords: [{ hanzi: '笔记本', pinyin: 'bǐ jì běn', english: 'notebook, laptop' }]
		});

		expect(input).toBe(`Word: 铅笔 (qiān bǐ): pencil
Level: HSK 3
The learner typed: "bi"

Vocabulary spelled like the typed text:
- 比 (bǐ): to compare, than

Vocabulary that shares a character with the word:
- 笔记本 (bǐ jì běn): notebook, laptop`);
	});

	it('leaves out empty lists and says when nothing was typed', () => {
		const { input } = buildExplainPrompt({
			word: pencil,
			typed: '',
			typedWords: [],
			relatedWords: []
		});

		expect(input).toBe(`Word: 铅笔 (qiān bǐ): pencil
Level: HSK 3
The learner typed nothing and asked for the solution.`);
	});
});
