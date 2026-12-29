import { describe, expect, it } from 'vitest';
import { emptyStory } from '#lib/stories/edit.js';
import type { StoryFile } from '#lib/stories/format.js';
import { InvalidStory, readStory } from './validate';

const bundled = Object.entries(
	import.meta.glob<StoryFile>('./content/*.json', { eager: true, import: 'default' })
);

describe('readStory', () => {
	it('takes an empty draft and every story of the app as they are', () => {
		expect(readStory(emptyStory())).toEqual(emptyStory());
		expect(bundled.length).toBeGreaterThan(0);
		for (const [, story] of bundled) expect(readStory(story)).toEqual(story);
	});

	it('drops everything it does not know', () => {
		const story = {
			...emptyStory(),
			official: true,
			words: { 雾: { pinyin: 'wù', en: 'fog', parts: ['雾'] } }
		};
		expect(readStory(story)).toEqual({
			...emptyStory(),
			words: { 雾: { pinyin: 'wù', en: 'fog' } }
		});
	});

	it('refuses what is no story', () => {
		const line = { zh: '', en: '' };
		const chapter = emptyStory().chapters[0];
		for (const broken of [
			null,
			[],
			{},
			{ ...emptyStory(), hskLevel: 7 },
			{ ...emptyStory(), title: 'Title' },
			{ ...emptyStory(), words: [] },
			{ ...emptyStory(), chapters: [{ ...chapter, paragraphs: [line] }] },
			{ ...emptyStory(), chapters: [{ ...chapter, questions: ['Why?'] }] }
		]) {
			expect(() => readStory(broken)).toThrow(InvalidStory);
		}
	});

	it('refuses markup the writer could not open, and texts that are far too long', () => {
		expect(() => readStory({ ...emptyStory(), title: { zh: '猫{', en: '' } })).toThrow(
			InvalidStory
		);
		expect(() => readStory({ ...emptyStory(), description: 'a'.repeat(501) })).toThrow('longer');
		const paragraphs = Array.from({ length: 150 }, () => [
			{ zh: '', en: '' },
			{ zh: '', en: '' }
		]);
		expect(() => readStory({ ...emptyStory(), chapters: [{ paragraphs, questions: [] }] })).toThrow(
			'200 sentences'
		);
	});
});
