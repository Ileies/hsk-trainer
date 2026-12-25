# Stories

Every story is one JSON file in `content/`. The file name is the story id (it is in the URL and in
`user_story_progress`, so do not rename published stories). The app loads all files at build time,
the database only stores who finished which chapter and who knows which word.

- `format.ts`: the file format
- `markup.ts`: the parser for the Chinese sentences
- `lexicon.json`: default meanings, names and everyday words the HSK lists leave out
- `index.ts`: loading, listing and per-user progress

After every change run:

```bash
bun scripts/check-stories.ts [story-id] [--glosses]
```

It fails on unknown words, missing translations or meanings, words too hard for the level, and
broken questions. `--glosses` prints every word with the meaning readers will see: read that list,
the check cannot tell whether a meaning fits.

## Markup

| Markup             | Meaning                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `我 喜欢 茶。`     | Spaces separate words, punctuation sticks to the word                                                     |
| `打{to play}`      | Meaning in this sentence, when the default one does not fit                                               |
| `还[huán]`         | Reading, for characters with more than one                                                                |
| `雾[wù]{fog}`      | Reading and meaning, for a word that is in no list                                                        |
| `看+到{to see}`    | One written word made of several vocabulary words. The reader knows it when they know all parts           |
| `[item]`, `[done]` | Meanings in square brackets (inside `{}` or the lexicon) mark grammar words without an English equivalent |

A pinyin reading that starts with a capital makes a name. Names get no meaning under them. Put names
into the `words` of the story, with a space between surname and given name (`Lǐ Yuè`).

A word is looked up in the vocabulary first, then in `words` of the story, then in `lexicon.json`.
Meanings from `words` and the lexicon win over the dictionary definition.

Readers can mark every word. One that is not exactly its vocabulary (哪儿 only has the part 哪) counts
as known as its `parts` until the reader marks it. It is stored in `user_story_word` by characters
and pinyin, so changing the pinyin of a published word forgets what readers marked.

## Writing a good story

- **Plot first.** Somebody wants something, something gets in the way, and the end is a surprise, a
  joke or a small insight. "Tom goes to the park. The park is nice." is not a story.
- **Write in Chinese, then translate.** The English is a natural translation of the whole sentence.
  It is never mixed with Chinese or pinyin and does not have to follow the Chinese word order.
- **Stay in the level.** Use words of the level and below. Harder words are fine when the plot needs
  them, then use them several times. The check allows 12.5% of the running words (20% for HSK 6).
- **Repeat.** A new word should come back in different sentences, that is how it sticks.
- **Check each meaning in its sentence.** 打 is "play" with 篮球 and "make" with 电话. Keep meanings
  short (22 characters at most), they stand under the word.
- **One tense** for the narration in the English translation.
- **Three questions per chapter**, about the plot and not about single words. Wrong options must be
  plausible for somebody who only skimmed the text.
- **Chapters** of 15 to 30 sentences for longer stories. End them where the reader wants to go on.
- No dashes, neither in Chinese nor in English. Chinese text uses `，。！？：“”《》……`.
