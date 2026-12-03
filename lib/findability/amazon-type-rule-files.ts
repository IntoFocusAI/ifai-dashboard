/* Every client's Amazon Specs category mismatch rule file (D-12). SERVER AND TESTS ONLY: never
   import this from code that runs in the browser. A rule file is named by its client_key and lists
   that client's catalog categories, so a browser gets only the rules of the clients its viewer may
   open, from the dashboard layout (lib/client/ClientSettingsSeed.tsx); a signed-out visitor gets
   none (X-16).

   lib/findability/category-mismatch-rules.ts imports it as "#amazon-type-rules" (package.json
   "imports"): the browser condition maps that to amazon-type-rule-files.browser.ts, an empty list.
   A bundle cannot list a folder, so each file is imported here by name. */

import fender from "../../data/amazon-type-rules/fender.json" with { type: "json" };
import ledlenser from "../../data/amazon-type-rules/ledlenser.json" with { type: "json" };

export const RULE_FILES: ReadonlyArray<{ source: string; raw: unknown }> = [
  { source: "data/amazon-type-rules/fender.json", raw: fender },
  { source: "data/amazon-type-rules/ledlenser.json", raw: ledlenser },
];
