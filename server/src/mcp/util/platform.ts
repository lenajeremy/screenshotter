/** The computer the tools run on, as the app's own util/platform.ts says it: a Linux server, with no person at it. */
export const IS_MAC = false;
export const IS_WIN = false;
/** A path stays as it's written: there are no file: addresses to follow here. */
export const fromFileRef = (src: string): string => src;
