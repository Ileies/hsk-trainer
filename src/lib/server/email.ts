import nodemailer from 'nodemailer';

import {
	SMTP_HOST,
	SMTP_PORT,
	SMTP_SECURE,
	SMTP_USER,
	SMTP_PASS,
	SMTP_FROM
} from '$app/env/private';
import { createLogger, elapsedMs } from '#lib/server/logger.js';

const log = createLogger('email');

export async function sendMagicLink(toEmail: string, token: string, pin: string, origin: string) {
	const port = parseInt(SMTP_PORT ?? '587');
	const secure = SMTP_SECURE === 'true';
	const transporter = nodemailer.createTransport({
		host: SMTP_HOST,
		port,
		secure,
		auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined
	});

	const url = `${origin}/auth/verify?token=${token}`;
	const from = SMTP_FROM ?? `noreply@${new URL(origin).hostname}`;
	const started = performance.now();

	try {
		const info = await transporter.sendMail({
			from,
			to: toEmail,
			subject: 'Sign in to HSK Trainer',
			text: `Your sign-in PIN is: ${pin}\n\nOr click this link to sign in directly:\n${url}\n\nBoth expire in 15 minutes.`,
			// Mail programs know neither stylesheets nor the fonts of the app, only styles like these
			html: `
<div style="background:#f3f5f8;padding:32px 16px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#1b2030">
	<div style="max-width:440px;margin:0 auto;background:#ffffff;border:1px solid #dde2ea;border-radius:12px;overflow:hidden">
		<div style="background:#c9151e;color:#ffffff;padding:18px 28px;font-size:20px;font-weight:800">HSK Trainer</div>
		<div style="padding:28px">
			<p style="margin:0 0 20px;font-size:18px">One click and you are in.</p>
			<a href="${url}" style="display:inline-block;background:#1b2030;color:#ffffff;text-decoration:none;font-size:18px;font-weight:700;padding:14px 28px;border-radius:8px">Sign in</a>
			<p style="margin:28px 0 6px;font-size:16px">On another device? Type this PIN there:</p>
			<p style="margin:0;font-size:34px;font-weight:700;letter-spacing:0.2em">${pin}</p>
			<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #dde2ea;font-size:14px;color:#5b6377">Both work for 15 minutes. If you did not ask for this email, ignore it.</p>
		</div>
	</div>
</div>`
		});

		const rejected = info.rejected.length;
		(rejected ? log.warn : log.info)('magic link email handed to SMTP server', {
			ms: elapsedMs(started),
			message_id: info.messageId,
			accepted: info.accepted.length,
			rejected,
			response: info.response
		});
	} catch (err) {
		log.error('sending magic link email failed', {
			smtp_host: SMTP_HOST,
			smtp_port: port,
			secure,
			auth: Boolean(SMTP_USER),
			from,
			ms: elapsedMs(started),
			err
		});
		throw err;
	}
}
