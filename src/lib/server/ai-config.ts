/**
 * AI configuration shared by the web app and the CLI scripts.
 * Pure module: no `$app/*` imports, so scripts run by plain `bun` can use it too.
 */

/** Model used for every OpenAI call (check-answer, explain, repair, story-question, sentence generation). */
export const AI_MODEL = 'gpt-6-luna';

export type OpenAIKeySource = 'OPENAI_API_KEY' | 'OPENAI_KEY';

interface KeyEnv {
	OPENAI_API_KEY?: string | null;
	OPENAI_KEY?: string | null;
}

/**
 * Resolve the OpenAI key from the environment.
 *
 * `OPENAI_API_KEY` is the standard name (and what the agenix secret on the production
 * host defines). `OPENAI_KEY` is the legacy name this app used before and stays as a fallback.
 * Values are trimmed, because secret files often end with whitespace.
 */
export function resolveOpenAIKey(env: KeyEnv): { key: string; source: OpenAIKeySource } | null {
	const standard = env.OPENAI_API_KEY?.trim();
	if (standard) return { key: standard, source: 'OPENAI_API_KEY' };

	const legacy = env.OPENAI_KEY?.trim();
	if (legacy) return { key: legacy, source: 'OPENAI_KEY' };

	return null;
}
