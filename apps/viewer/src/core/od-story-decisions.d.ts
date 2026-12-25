// "Why this map?": the day's decision of each published story, picked at build time from
// stories/decisions/30-decisions.json by scripts/story-decisions-plugin.ts (the day and the decision in each
// language, nothing else). An empty table where the decisions file is not there.
declare module 'virtual:od-story-decisions' {
  export const decisions: Record<string, { day: number; decision: { en: string | null; ro: string | null } }>;
}
