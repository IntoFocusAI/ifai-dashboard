/* The browser build's "#amazon-type-rules" (package.json "imports", browser condition): no rule
   files. A browser gets only its viewer's clients' rules from the dashboard layout
   (lib/client/ClientSettingsSeed.tsx). See lib/findability/amazon-type-rule-files.ts. */

export const RULE_FILES: ReadonlyArray<{ source: string; raw: unknown }> = [];
