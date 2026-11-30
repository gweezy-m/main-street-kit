// Main Street Kit: make or refresh one shop's site from its shop-data.json.
//
// Usage:
//   node shop-template/make-shop.mjs <shop folder> --runtime <SKILL_DIR>/runtime
//
// It copies the generic files and the runtime into the shop folder unchanged, and writes
// the per-shop files from <shop folder>/shop-data.json (shop-files.mjs). Then build:
//   node <SKILL_DIR>/scripts/build_network.mjs <shop folder>/<network>.hocon --manifest <shop folder>/agent-manifest.json
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GENERIC_FILES, ShopFiles } from "./shop-files.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const shopDir = args[0];
const runtimeAt = args.indexOf("--runtime");
if (!shopDir || runtimeAt < 0 || !args[runtimeAt + 1]) {
  console.error("Usage: node make-shop.mjs <shop folder> --runtime <SKILL_DIR>/runtime");
  process.exit(2);
}
const shop = JSON.parse(await readFile(path.join(shopDir, "shop-data.json"), "utf8"));
const template = await readFile(path.join(here, "templates", "network.hocon.tmpl"), "utf8");
const built = ShopFiles.build(shop, template);
for (const file of GENERIC_FILES) {
  await mkdir(path.dirname(path.join(shopDir, file)), { recursive: true });
  await cp(path.join(here, file), path.join(shopDir, file));
}
await cp(args[runtimeAt + 1], path.join(shopDir, "runtime"), { recursive: true });
for (const [file, text] of Object.entries(built.files)) {
  await writeFile(path.join(shopDir, file), text);
}
console.log(`Made ${shopDir}: network ${built.names.network}, front agent ${built.names.frontMan}.`);
