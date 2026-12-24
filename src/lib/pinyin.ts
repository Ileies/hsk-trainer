/** Compare typed pinyin (no tones, `v` or `u` for ü, spaces optional) with a word's plain pinyin. */
export function isCorrectPinyin(typed: string, pinyinPlain: string): boolean {
	const normalize = (s: string) => s.trim().toLowerCase().replace(/v/g, 'u').replace(/[\s']/g, '');
	return normalize(typed) !== '' && normalize(typed) === normalize(pinyinPlain);
}
