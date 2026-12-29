import { BookOpen, House, Languages, PencilLine } from '@lucide/svelte';

/** The navigation of the app. The previews on the start page show the same one. */
export const MAIN_PAGES = [
	{ path: '/', label: 'Home', icon: House },
	{ path: '/practice', label: 'Practice', icon: PencilLine },
	{ path: '/stories', label: 'Stories', icon: BookOpen },
	{ path: '/search', label: 'Words', icon: Languages }
] as const;

/** Below "Stories" */
export const STORY_PAGES = [
	{ path: '/stories', label: 'Library' },
	{ path: '/stories/community', label: 'Community' },
	{ path: '/stories/mine', label: 'Your stories' }
] as const;

/** Below "Words" */
export const WORD_PAGES = [
	{ path: '/search', label: 'Search' },
	{ path: '/finished', label: 'Learned' },
	{ path: '/starred', label: 'Starred' },
	{ path: '/explains', label: 'Explanations' },
	{ path: '/map', label: 'Map' }
] as const;
