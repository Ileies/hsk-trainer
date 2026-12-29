import { describe, expect, it } from 'vitest';
import { checkStory } from './check';
import type { StoryFile } from './format';
import { buildVocabIndex } from './markup';

const word = (id: number, hanzi: string, pinyin: string, english: string, hskLevel = 1) => ({
	id,
	hanzi,
	pinyin,
	english,
	hskLevel
});
const vocab = buildVocabIndex([
	word(1, '猫', 'māo', 'cat'),
	word(2, '好', 'hǎo', 'good'),
	word(3, '很', 'hěn', 'very'),
	word(4, '灯塔', 'dēng tǎ', 'lighthouse', 6)
]);

const story = (change: Partial<StoryFile> = {}): StoryFile => ({
	title: { zh: '猫', en: 'The Cat' },
	hskLevel: 1,
	description: 'A cat.',
	chapters: [
		{
			paragraphs: [[{ zh: '猫 很 好。', en: 'The [cat|猫] is [very|很] [good|好].' }]],
			questions: [{ question: 'How is it?', options: ['Good', 'Bad'], answer: 0 }]
		}
	],
	...change
});
const withLine = (zh: string, en: string) =>
	story({ chapters: [{ ...story().chapters[0], paragraphs: [[{ zh, en }]] }] });
const check = (file: StoryFile) => checkStory(file, vocab, {}).problems;
const errors = (file: StoryFile) => check(file).filter(({ level }) => level === 'error');

describe('checkStory', () => {
	it('accepts a complete story', () => {
		expect(check(story())).toEqual([]);
	});

	it('finds what the reader cannot show, and where it is', () => {
		const line = { part: 'line', chapter: 0, line: 0 };
		expect(errors(withLine('狗 很 好。', '[good|好]'))).toMatchObject([{ at: line }]);
		expect(errors(withLine('猫 很 好。', 'The cat.'))).toMatchObject([{ at: line }]);
		expect(errors(withLine('猫 很 好。', ''))).toMatchObject([{ at: line }]);
		expect(errors(withLine('猫 很 好。', '[good|好] [good|好]'))).toMatchObject([{ at: line }]);
		expect(errors(withLine('', 'The cat.'))).toMatchObject([{ at: line }]);
	});

	it('wants everything around the text', () => {
		expect(errors(story({ description: ' ' }))).toHaveLength(1);
		expect(errors(story({ chapters: [] }))).toHaveLength(1);
		expect(errors(story({ title: { zh: '', en: '' } }))).toMatchObject([{ at: { part: 'title' } }]);
		const [chapter] = story().chapters;
		expect(errors(story({ chapters: [chapter, chapter] }))).toHaveLength(2);
		expect(errors(story({ chapters: [{ ...chapter, paragraphs: [[]] }] }))).toHaveLength(1);
	});

	it('finds broken questions', () => {
		const withQuestion = (options: string[], answer = 0) => {
			const questions = [{ question: 'Why?', options, answer }];
			return errors(story({ chapters: [{ ...story().chapters[0], questions }] }));
		};
		expect(withQuestion(['A', 'B'])).toHaveLength(0);
		expect(withQuestion(['A', ''])).toHaveLength(1);
		expect(withQuestion(['A', 'A'])).toHaveLength(1);
		expect(withQuestion(['A', 'B'], 2)).toHaveLength(1);
	});

	it('only gives hints about the style', () => {
		const hard = check(withLine('猫 很 好 灯塔。', '[cat|猫] [very|很] [good|好] lighthouse.'));
		expect(hard.map(({ level }) => level)).toEqual(['hint', 'hint']);
		expect(hard[0].text).toContain('above HSK 1');
		expect(hard[1].text).toContain('75%');
	});

	it('knows the words of the story', () => {
		const own = withLine('小美 很 好。', '[Xiaomei|小美] is [very|很] [good|好].');
		expect(errors(own)).toHaveLength(1);
		expect(errors({ ...own, words: { 小美: { pinyin: 'Xiǎo měi' } } })).toHaveLength(0);
		expect(errors({ ...own, words: { 小美: { pinyin: 'xiǎo měi' } } })).toHaveLength(1);
	});
});
