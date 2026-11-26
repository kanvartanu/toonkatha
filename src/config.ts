export const APP_NAME = 'ToonKatha';

export const LANGUAGES = ['hi', 'en', 'both'] as const;
export type Language = (typeof LANGUAGES)[number];
