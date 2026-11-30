import { register } from "node:module";

register("./alias-hooks.mjs", import.meta.url);

// Every client's settings for unit tests (the server reads them the same way; the browser never does).
await import("../lib/client/registry-files.ts");
