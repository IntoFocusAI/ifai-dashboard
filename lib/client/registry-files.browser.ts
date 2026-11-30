/* The browser build's "#client-files" (package.json "imports", browser condition): no settings
   files. A browser gets only its viewer's clients from the dashboard layout
   (lib/client/ClientSettingsSeed.tsx). See lib/client/registry-files.ts. */

export type SettingsFile = { source: string; raw: unknown };

export const CLIENT_FILES: ReadonlyArray<SettingsFile> = [];
