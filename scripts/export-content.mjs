// Exports the TS seed content to server/seed/content.json (single source of truth = src/content.ts).
import { writeFileSync } from "node:fs";
import { MAJORITY, ORBIT, ORIGIN, SCALE, COUNTRIES } from "../src/content.ts";

writeFileSync(new URL("../server/seed/content.json", import.meta.url),
  JSON.stringify({ orbit: ORBIT, origin: ORIGIN, scale: SCALE, majority: MAJORITY, countries: COUNTRIES }, null, 1));
console.log("content.json written");
