/* Every vertical's reference site list. SERVER AND TESTS ONLY: never import this from code that
   runs in the browser. A vertical's list names the client brands of that vertical (fender.com,
   squier.com), so a browser gets only the lists of the clients its viewer may open, from the
   dashboard layout (lib/client/ClientSettingsSeed.tsx); a signed-out visitor gets none (X-16).

   lib/ai-search/reference-sites.ts imports it as "#reference-files" (package.json "imports"): the
   browser condition maps that to reference-files.browser.ts, an empty map. Adding a vertical:
   write data/reference/<vertical>.json and add it here. */

import lighting from "../../data/reference/lighting.json" with { type: "json" };
import musicInstruments from "../../data/reference/music_instruments.json" with { type: "json" };

/** Vertical key to its reference file (shape: ReferenceFile in reference-sites.ts). */
export const VERTICAL_FILES: Readonly<Record<string, unknown>> = {
  lighting,
  music_instruments: musicInstruments,
};
