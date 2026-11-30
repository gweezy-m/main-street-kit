#!/usr/bin/env node
// Write a whole shop site with the wizard's own generator, as its zip would hold it.
//
// Usage: node kit/build-shop.mjs <example key | shop-data.json> <out folder>
//   example keys: barber, lawn, food, handyman, other (from kit/lib/examples.js).
// Files already in the out folder that the bundle does not hold (such as tests/) are kept.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { EXAMPLES } from "./lib/examples.js";
import { SHOP_COPY, buildShop } from "./tests/harness.mjs";

const [source, out] = process.argv.slice(2);
if (!source || !out) {
  console.error("Usage: node kit/build-shop.mjs <example key | shop-data.json> <out folder>");
  process.exit(2);
}
let draft;
if (EXAMPLES[source]) {
  draft = structuredClone(EXAMPLES[source]);
  draft.category = source;
} else if (existsSync(source)) {
  draft = JSON.parse(await readFile(source, "utf8"));
} else {
  console.error(`Unknown example or file: ${source}`);
  process.exit(2);
}
const built = await buildShop(draft);
const dir = path.resolve(out);
for (const [file, text] of Object.entries(built.files)) {
  await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
  await writeFile(path.join(dir, file), text);
}
const list = JSON.parse(await readFile(path.join(SHOP_COPY, "files.json"), "utf8"));
for (const file of [...list.generic, ...list.runtime]) {
  await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
  await cp(path.join(SHOP_COPY, file), path.join(dir, file));
}
console.log(`Wrote ${built.names.network} to ${dir}: ${Object.keys(built.files).length} built files, ${list.generic.length} generic, ${list.runtime.length} runtime.`);
