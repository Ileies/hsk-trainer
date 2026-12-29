import { describe, expect, it } from 'vitest';
import {
	cleanChinese,
	englishParts,
	joinWithNext,
	markWords,
	plainChinese,
	plainEnglish,
	readWords,
	setChinese,
	setEnglish,
	setWord,
	splitSentences,
	splitWord,
	toggleLink,
	useOwnWord
} from './edit';
import type { StoryFile, StoryLine } from './format';
import { joinTranslation, joinWords, parseTranslation, wordText } from './markup';

const WORDS =
	'我 我们 喜欢 茶 火 车 火车 站 火车站 看 到 看到 不 不知 知道 道 他 她 说 猫 的 回家 米饭 很 好';
const known = new Set(WORDS.split(' '));
const isKnown = (word: string) => known.has(word);
const line = (zh: string, en = ''): StoryLine => ({ zh, en });

/** Types a text letter by letter, like an author does */
function typeChinese(start: StoryLine, text: string): StoryLine {
	let result = start;
	for (let n = 1; n <= text.length; n++) result = setChinese(result, text.slice(0, n), isKnown);
	return result;
}

/** Clicks: links the English word to the Chinese one */
function link(target: StoryLine, english: string, chinese: string): StoryLine {
	const part = englishParts(target).findIndex(({ text }) => text === english);
	const token = readWords(target.zh).findIndex(({ raw }) => wordText(raw) === chinese);
	return toggleLink(target, part, token);
}

describe('cleanChinese', () => {
	it('uses Chinese punctuation and removes what the markup needs', () => {
		expect(cleanChinese('他 说: "好!" {a}[b]+|')).toBe('他说：“好！”ab');
		expect(cleanChinese('等等...')).toBe('等等……');
		expect(cleanChinese("他说'好',“'茶'”")).toBe('他说‘好’，“‘茶’”');
	});

	it('leaves numbers alone', () => {
		expect(cleanChinese('3.5, 3,000.')).toBe('3.5，3,000。');
	});
});

describe('markWords', () => {
	it('splits into as few known words as possible', () => {
		expect(markWords('我喜欢火车站。', isKnown)).toBe('我 喜欢 火车站。');
		expect(markWords('他不知道。', isKnown)).toBe('他 不 知道。');
	});

	it('keeps unknown characters, letters and digits together', () => {
		expect(markWords('他说雷雨MP3很好', isKnown)).toBe('他 说 雷雨 MP3 很 好');
	});
});

describe('setChinese', () => {
	it('splits the words while the author types', () => {
		expect(typeChinese(line(''), '我喜欢火车站。他说：“好！”').zh).toBe(
			'我 喜欢 火车站。他 说：“好！”'
		);
	});

	it('keeps a quote that is still open, and nothing of an empty sentence', () => {
		expect(setChinese(line(''), '他说：“', isKnown).zh).toBe('他 说：“');
		expect(setChinese(line('我'), '', isKnown).zh).toBe('');
	});

	it('keeps meanings, readings, other parts of the sentence, and links', () => {
		const before = line(
			'我 看+到{to see} 火 车，他 喜欢 茶。',
			'[I|我] [saw|看到] it, [he|他] [likes|喜欢] [tea|茶].'
		);
		const after = setChinese(before, '我看到火车，她喜欢茶。', isKnown);
		expect(after).toEqual(
			line(
				'我 看+到{to see} 火 车，她 喜欢 茶。',
				'[I|我] [saw|看到] it, he [likes|喜欢] [tea|茶].'
			)
		);
	});

	it('splits a part again when it changes', () => {
		expect(setChinese(line('我 火 车，火 车。'), '我火车站，火车。', isKnown).zh).toBe(
			'我 火车站，火 车。'
		);
	});
});

describe('words', () => {
	it('joins to a known word or to a compound', () => {
		expect(joinWithNext(line('我 火 车。', '[car|火 车]'), 1, isKnown)).toEqual(
			line('我 火车。', '[car|火车]')
		);
		expect(joinWithNext(line('我 看 茶。'), 1, isKnown).zh).toBe('我 看+茶。');
	});

	it('does not join over punctuation', () => {
		expect(joinWithNext(line('火，车'), 0, isKnown).zh).toBe('火，车');
	});

	it('splits compounds and long words', () => {
		expect(splitWord(line('“看+到。”', '[saw|看到]'), 0, isKnown)).toEqual(
			line('“看 到。”', '[saw|看 到]')
		);
		expect(splitWord(line('火车站'), 0, isKnown).zh).toBe('火车 站');
		expect(splitWord(line('雷雨'), 0, isKnown).zh).toBe('雷 雨');
	});

	it('finds a new word everywhere', () => {
		expect(useOwnWord(line('米 饭 说，米，饭 米+饭。', '[Rice|米 饭]'), '米饭')).toEqual(
			line('米饭 说，米，饭 米饭。', '[Rice|米饭]')
		);
	});

	it('changes the meaning of one word', () => {
		expect(setWord(line('猫 的 茶。'), 1, { gloss: 'of' }).zh).toBe('猫 的{of} 茶。');
	});
});

describe('setEnglish', () => {
	const cat = line('猫 很 好。', 'The [cat|猫] is [good|好].');

	it('keeps the links while words around them change', () => {
		const longer = setEnglish(cat, 'The big cat is good.');
		expect(longer.en).toBe('The big [cat|猫] is [good|好].');
		expect(setEnglish(longer, 'The big cat is good!').en).toBe('The big [cat|猫] is [good|好]!');
	});

	it('lets a link grow and shrink with its word', () => {
		expect(setEnglish(cat, 'The cats is good.').en).toBe('The [cats|猫] is [good|好].');
		expect(setEnglish(cat, 'The cat is goo.').en).toBe('The [cat|猫] is [goo|好].');
		expect(setEnglish(cat, 'The kitty is good.').en).toMatch('is [good|好].');
	});

	it('drops the link of a deleted word', () => {
		expect(setEnglish(cat, 'The is good.').en).toBe('The is [good|好].');
	});

	it('cannot produce markup', () => {
		expect(setEnglish(line('猫'), 'a [b|c]').en).toBe('a bc');
	});
});

describe('toggleLink', () => {
	const sentence = line('我 的 猫 回家。', 'My cat came home.');

	it('links and unlinks a word', () => {
		const linked = link(sentence, 'cat', '猫');
		expect(linked.en).toBe('My [cat|猫] came home.');
		expect(link(linked, 'cat', '猫').en).toBe('My cat came home.');
	});

	it('makes one link of several words', () => {
		expect(link(link(sentence, 'My', '的'), 'My', '我').en).toBe('[My|我 的] cat came home.');
		const phrase = link(link(sentence, 'home', '回家'), 'came', '回家');
		expect(phrase.en).toBe('My cat [came home|回家].');
		expect(link(phrase, 'came', '回家').en).toBe('My cat came [home|回家].');
		expect(link(phrase, 'home', '回家').en).toBe('My cat [came|回家] home.');
	});

	it('moves a word that is linked already', () => {
		const linked = link(sentence, 'came', '猫');
		expect(link(linked, 'cat', '猫').en).toBe('My [cat came|猫] home.');
		expect(link(linked, 'My', '猫').en).toBe('[My|猫] cat came home.');
	});

	it('takes only the word that was clicked out of a shared link', () => {
		const shared = link(link(sentence, 'My', '我'), 'My', '的');
		expect(link(shared, 'My', '的').en).toBe('[My|我] cat came home.');
	});
});

describe('splitSentences', () => {
	it('splits paragraphs and sentences', () => {
		expect(splitSentences('他说：“好！”我也好。\n\n真的？对')).toEqual([
			['他说：“好！”', '我也好。'],
			['真的？', '对']
		]);
	});
});

describe('the stories of the app', () => {
	const stories = Object.values(
		import.meta.glob<StoryFile>('../server/stories/content/*.json', {
			eager: true,
			import: 'default'
		})
	);
	const lines = stories
		.flatMap((s) => s.chapters.flatMap((c) => c.paragraphs.flat()))
		// Some files have a space after a mark, which means nothing
		.map(({ zh, en }) => ({ zh: zh.replace(/(?<=[”’》）。！？，：；…]) /g, ''), en }));

	it('survive reading and writing', () => {
		expect(lines.length).toBeGreaterThan(1000);
		for (const { zh, en } of lines) {
			const words = readWords(zh);
			expect(joinWords(words)).toBe(zh);
			const tokens = words.map(({ raw }) => ({ text: wordText(raw) }));
			expect(joinTranslation(parseTranslation(en, tokens).mix, tokens)).toBe(en);
			expect(cleanChinese(plainChinese(zh))).toBe(plainChinese(zh));
		}
	});

	it('do not change when a text is entered as it is', () => {
		for (const original of lines) {
			expect(setChinese(original, plainChinese(original.zh), isKnown)).toEqual(original);
			expect(setEnglish(original, plainEnglish(original.en))).toEqual(original);
		}
	});

	it('keep their text whatever is typed into them', () => {
		for (const original of lines) {
			const zh = plainChinese(original.zh);
			const middle = Math.floor(zh.length / 2);
			const changed = cleanChinese(zh.slice(0, middle) + '火车' + zh.slice(middle + 1));
			const result = setChinese(original, changed, isKnown);
			expect(plainChinese(result.zh)).toBe(changed);
			expect(plainEnglish(result.en)).toBe(plainEnglish(original.en));
			// Every link still points to a word of the sentence
			const tokens = readWords(result.zh).map(({ raw }) => ({ text: wordText(raw) }));
			expect(() => parseTranslation(result.en, tokens)).not.toThrow();
		}
	});
});
