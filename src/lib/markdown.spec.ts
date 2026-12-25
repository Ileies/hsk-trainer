import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown.js';

describe('renderMarkdown', () => {
	it('renders formatting', () => {
		expect(String(renderMarkdown('**nǐ hǎo** means *hello*'))).toBe(
			'<p><strong>nǐ hǎo</strong> means <em>hello</em></p>\n'
		);
	});

	it('shows raw HTML as text', () => {
		const html = String(renderMarkdown('<img src=x onerror=alert(1)>\n\nhi <b>there</b>'));
		expect(html).not.toMatch(/<(img|b)\b/);
		expect(html).toContain('&lt;img');
	});

	it('reduces links and images to their label', () => {
		expect(
			String(renderMarkdown('[a **b**](javascript:alert(1)) ![c](https://x.test/c.png)'))
		).toBe('<p>a <strong>b</strong> c</p>\n');
	});
});
