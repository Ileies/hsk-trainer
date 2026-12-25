import { describe, expect, it } from 'vitest';
import { maskSentences, usesWord } from './example-sentences';

describe('maskSentences', () => {
	it('hides the word when its tone changes in the sentence', () => {
		const word = { hanzi: '一般', pinyin: 'yī bān' };
		expect(
			maskSentences(
				'Zhè shì yì bān de cài. - This is ordinary food.\nWǒ yìbān hěn zǎo qǐchuáng. - I usually get up early.',
				word
			)
		).toBe(
			'Zhè shì [...] de cài. - This is ordinary food.\nWǒ [...] hěn zǎo qǐchuáng. - I usually get up early.'
		);
	});

	it('hides every occurrence, also at the start and with combining tone marks', () => {
		const word = { hanzi: '一般', pinyin: 'yī bān' };
		expect(maskSentences('Yī bān, yì bān. - So-so.', word)).toBe('[...], [...]. - So-so.');
		expect(maskSentences('Tā yì bān. - Average.'.normalize('NFD'), word)).toBe(
			'Tā [...]. - Average.'
		);
	});

	it('hides a single syllable with another tone only as a whole word', () => {
		const word = { hanzi: '不', pinyin: 'bù' };
		expect(maskSentences('Tā bú shì, dōu bùtóng. - No.', word)).toBe(
			'Tā [...] shì, dōu [...]tóng. - No.'
		);
		expect(maskSentences('Huìyì jiéshù. - It ended.', { hanzi: '届', pinyin: 'jiè' })).toBe(
			'Huìyì jiéshù. - It ended.'
		);
	});

	it('leaves the English translation alone', () => {
		expect(maskSentences('Nǐ hé wǒ. - He and me.', { hanzi: '和', pinyin: 'hé' })).toBe(
			'Nǐ [...] wǒ. - He and me.'
		);
		expect(maskSentences('Hǎo a! - What a day!', { hanzi: '啊', pinyin: 'a' })).toBe(
			'Hǎo [...]! - What a day!'
		);
	});

	it('copes with different spellings of the same pinyin', () => {
		expect(maskSentences('Tā lüè wēi lěng. - Cold.', { hanzi: '略微', pinyin: 'lvè wēi' })).toBe(
			'Tā [...] lěng. - Cold.'
		);
		expect(maskSentences('Wǒ qù gànhuóer. - Work.', { hanzi: '干活儿', pinyin: 'gàn huó r' })).toBe(
			'Wǒ qù [...]. - Work.'
		);
		expect(maskSentences('Wǒmen ɡuīnà. - Sum up.', { hanzi: '归纳', pinyin: 'guī nà' })).toBe(
			'Wǒmen [...]. - Sum up.'
		);
	});

	it('hides the characters of the word', () => {
		expect(maskSentences('Wǒ de 物理 hǎo. - Good.', { hanzi: '物理', pinyin: 'wù lǐ' })).toBe(
			'Wǒ de [...] hǎo. - Good.'
		);
	});
});

describe('usesWord', () => {
	it('tells a sentence with the word from one without', () => {
		const word = { hanzi: '等级', pinyin: 'děng jí' };
		expect(usesWord('Zhè ge děngjí hěn gāo.', word)).toBe(true);
		expect(usesWord('Tā de jíbié tài dī le.', word)).toBe(false);
	});
});
