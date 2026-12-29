# Stories

A story that comes with the app is one JSON file in `content/`. The file name is the story id (it is
in the URL and in `user_story_progress`, so do not rename published stories). The app loads all files
at build time.

Stories written in the app (`/stories/write`) are in the table `stories`, in the same format. **A
published row with the id of a file replaces that file.** The admin edits the stories of the app this
way, so a change to such a file is not visible until the row is gone. To bring the change into the
repository: "Download as JSON" in the writer, replace the file, run the check, deploy, then "Bring back
the original" in the writer.

Here:

- `lexicon.json`: default meanings, names and everyday words the HSK lists leave out
- `index.ts`: loading, listing and per-user progress
- `store.ts`: opening, saving and deleting in the writer, and who may do that
- `validate.ts`: rebuilds what the browser sends, with limits for everything
- `annotate.ts`: prompt and check for the AI that links a sentence

In `src/lib/stories/`, shared with the browser:

- `format.ts`: the file format
- `markup.ts`: the parser for the Chinese sentences
- `check.ts`: what is wrong with a story. Errors block publishing, hints do not
- `edit.ts`: lets words and links follow while an author types plain text

After every change run:

```bash
bun scripts/check-stories.ts [story-id] [--glosses] [--links]
```

It accepts neither errors nor hints: it fails on unknown words, missing translations or meanings, words too hard for the level, and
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

## Links in the translation

Readers start with the English translation. Every word they know in Chinese takes the place of its
English counterpart, and once they can read all linked words, the sentence turns into the original
Chinese. For this, `en` links English words to the Chinese ones:

```json
"zh": "猫 的 名字 叫{is} “米饭”。",
"en": "The [cat's|猫 的] [name|名字] [was|叫] \"[Rice|米饭]\"."
```

Only the sentences of the text have links, not titles, questions or descriptions.
`content/where-is-rice.json` is a complete example.

- **Link by meaning in this sentence.** Swapping the English for the Chinese must make sense: in
  "The māo de míngzi jiào 'Mǐfàn'" every Chinese word stands where its meaning belongs.
- **Link nearly everything.** Nouns, verbs, adjectives, adverbs, pronouns, numbers, question words
  and names always, prepositions and conjunctions when English has a word for them. A word that is
  not linked stays English until the sentence turns. At least 80% of the words must be linked, not
  counting grammar words with a meaning in square brackets like 了.
- **As small as possible.** One English word or phrase to one Chinese word. Several Chinese words
  share a link only when English cannot be split: `[my|我 的]`, `[a|一 只]`, `[can't|不 能]`,
  `[cooking|做 菜]`. List them in Chinese order. They must stand next to each other in Chinese,
  otherwise link only the main one.
- **Whole English words.** Contractions and `'s` belong inside: `[I'm|我]`, `[Xiaomei's|小美]`.
  A phrase belongs together when one Chinese word says it: `[to look at|看]`, `[there was|有]`.
- **Leave out** articles in front of a noun, `to`, helping verbs and punctuation, unless a Chinese
  word stands for them: `The [cat|猫]`, `have [you|你] [seen|看见]`.
- **Write the Chinese word as it appears in the text**, without markup: `没+有{did not}` is `没有`,
  `只[zhī]` is `只`. When a word occurs twice, the first link takes the first one, and
  a link to several words takes the first place where they stand together.
- **Do not force it.** When the translation is free and nothing matches, leave the word out. When a
  sentence would have no link at all, change the translation a little so that it follows the Chinese.

`bun scripts/check-stories.ts <story-id> --links` lists all sentences with the words that have no link.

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
