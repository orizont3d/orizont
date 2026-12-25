export declare const VITALS_ENDPOINTS: string[];
export declare function vitalsProblems(files: Record<string, string>, expected: string | undefined | null): { sender: string[]; found: string[]; problems: string[] };
