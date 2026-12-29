/** Compare typed pinyin (no tones, `v` or `u` for ü, spaces optional) with a word's plain pinyin. */
export function isCorrectPinyin(typed: string, pinyinPlain: string): boolean {
	const normalize = (s: string) => s.trim().toLowerCase().replace(/v/g, 'u').replace(/[\s']/g, '');
	return normalize(typed) !== '' && normalize(typed) === normalize(pinyinPlain);
}

/** Remove tone marks and the dots of ü: `nǚ` becomes `nu`, as in the plain pinyin of a word. */
export function stripTones(pinyin: string): string {
	return pinyin.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

const TONES = ['\u0304', '\u0301', '\u030c', '\u0300'];

/** Writes tone numbers as marks: `xiao3 mei3` becomes `xiǎo měi`, `lv4` becomes `lǜ`. */
export function toneMarks(pinyin: string): string {
	return pinyin
		.replace(/([a-zü:]+)([1-5])/gi, (_, letters: string, number: string) => {
			const syllable = letters.replace(/v|u:/g, 'ü').replace(/V|U:/g, 'Ü');
			const mark = TONES[Number(number) - 1];
			if (!mark) return syllable;
			// a and e always have the mark, ou has it on the o, everything else on the last vowel
			const at =
				/[ae]/i.exec(syllable) ?? /o(?=u)/i.exec(syllable) ?? /[iouü](?![iouü])/i.exec(syllable);
			if (!at) return syllable;
			return syllable.slice(0, at.index + 1) + mark + syllable.slice(at.index + 1);
		})
		.normalize('NFC');
}

/** Levenshtein distance: how many letters have to change to get from one text to the other. */
export function editDistance(a: string, b: string): number {
	const m = a.length,
		n = b.length;
	const dp = Array.from({ length: m + 1 }, (_, i) =>
		Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
	);

	for (let i = 1; i <= m; i++)
		for (let j = 1; j <= n; j++)
			dp[i][j] =
				a[i - 1] === b[j - 1]
					? dp[i - 1][j - 1]
					: 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
	return dp[m][n];
}

/** A slip that needs no AI to be recognized: very few wrong letters in a long enough word. */
export function isObviousTypo(typed: string, pinyinPlain: string): boolean {
	const normalize = (s: string) => s.replace(/\s/g, '').toLowerCase();
	const [a, b] = [normalize(typed), normalize(pinyinPlain)];
	if (!a) return false;
	const distance = editDistance(a, b);
	const length = Math.max(a.length, b.length);
	return (distance === 1 && length >= 5) || (distance <= 2 && length >= 8);
}
