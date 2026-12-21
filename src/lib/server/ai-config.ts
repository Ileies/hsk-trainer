/**
 * AI configuration shared by the web app and the CLI scripts.
 * Pure module: no `$app/*` imports, so scripts run by plain `bun` can use it too.
 */

/** Model used for every OpenAI call (check-answer, explain, repair, story-question, sentence generation). */
export const AI_MODEL = 'gpt-6-luna';

/**
 * The OpenAI key from `OPENAI_API_KEY` (what the agenix secret on the production host defines),
 * or null when it is unset or blank. The value is trimmed, because secret files often end with
 * whitespace.
 */
export function resolveOpenAIKey(env: { OPENAI_API_KEY?: string | null }): string | null {
	return env.OPENAI_API_KEY?.trim() || null;
}
