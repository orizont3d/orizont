// Types of check-public-words-lib.mjs, for its test.
export const TEXT_FILE: RegExp;
export function oldNameIn(text: string): string[];
export function htmlWords(html: string): string;
export function placeholdersIn(html: string): string[];
export function wordProblems(files: Record<string, string>): { oldName: string[]; placeholders: string[] };
