/* The browser build's "#reference-files" (package.json "imports", browser condition): no vertical
   lists. A browser gets only its viewer's verticals from the dashboard layout
   (lib/client/ClientSettingsSeed.tsx). See lib/ai-search/reference-files.ts. */

export const VERTICAL_FILES: Readonly<Record<string, unknown>> = {};
