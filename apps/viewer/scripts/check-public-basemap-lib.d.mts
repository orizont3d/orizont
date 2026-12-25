export declare function localCheck(env?: Record<string, string | undefined>): boolean;
export declare function basemapProblems(files: Record<string, string>, base: string | undefined | null, opts?: { local?: boolean }): { mirrored: boolean; skipped?: boolean; ofm: string[]; problems: string[] };
