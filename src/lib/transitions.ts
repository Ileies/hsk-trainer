import { backOut, cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import type { TransitionConfig } from 'svelte/transition';

type Transition<Params = void> = (node: Element, params?: Params) => TransitionConfig;

const duration = (ms: number) => (prefersReducedMotion.current ? 0 : ms);

/** A word moves up a step, or the characters of an answer appear. */
export const pop: Transition<{ delay?: number; ms?: number }> = (
	_node,
	{ delay = 0, ms = 350 } = {}
) => ({
	delay: duration(delay),
	duration: duration(ms),
	easing: backOut,
	css: (t) => `transform: scale(${0.6 + 0.4 * t}); opacity: ${Math.min(1, t)}`
});

/** A sentence turns over into Chinese, with a green glow that fades. */
export const turnOver: Transition = () => ({
	duration: duration(900),
	easing: cubicOut,
	css: (t, u) =>
		`transform: perspective(600px) rotateX(${-90 * u}deg); opacity: ${Math.min(1, t * 2)};` +
		`background-color: rgb(28 122 67 / ${0.4 * u})`
});
