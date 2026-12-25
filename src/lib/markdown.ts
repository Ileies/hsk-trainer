/// <reference types="trusted-types" />
import { Marked } from 'marked';

const escapeHtml = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The text comes from the AI and partly echoes what users typed, so raw HTML is shown as text
// and links and images are reduced to their label.
const marked = new Marked({
	renderer: {
		html: ({ text }) => escapeHtml(text),
		link({ tokens }) {
			return this.parser.parseInline(tokens);
		},
		image: ({ text }) => escapeHtml(text)
	}
});

const render = (text: string) => marked.parse(text, { async: false });

// The CSP (vite.config.ts) enforces Trusted Types: the browser only accepts HTML from a listed policy.
const policy = globalThis.window?.trustedTypes?.createPolicy('markdown', { createHTML: render });

/** Renders AI-generated Markdown for use with `{@html}`. */
export function renderMarkdown(text: string): string | TrustedHTML {
	return policy ? policy.createHTML(text) : render(text);
}
