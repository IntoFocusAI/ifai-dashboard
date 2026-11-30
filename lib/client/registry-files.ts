/* Every client's settings file. SERVER AND TESTS ONLY: never import this from code that runs in
   the browser. A browser gets only the clients its viewer may open, from the dashboard layout
   (lib/client/ClientSettingsSeed.tsx); a signed-out visitor gets none (X-16, 30 Nov 2026: the
   login page used to download every client's domains, partners and legal name).

   lib/client/registry.ts reads this list on the server. Unit tests load it from
   scripts/register-alias.mjs. A unit test (scripts/client-settings.test.ts) fails when a file in
   data/clients/ is missing from this list. */

import fender from "../../data/clients/fender.json" with { type: "json" };
import ledlenser from "../../data/clients/ledlenser.json" with { type: "json" };

export type SettingsFile = { source: string; raw: unknown };

/** Settings files in switcher order. Add a client by adding its file here. */
export const CLIENT_FILES: ReadonlyArray<SettingsFile> = [
  { source: "data/clients/fender.json", raw: fender },
  { source: "data/clients/ledlenser.json", raw: ledlenser },
];

(globalThis as { __ifaiClientFiles?: ReadonlyArray<SettingsFile> }).__ifaiClientFiles = CLIENT_FILES;
