// Main Street Kit: copy what the wizard ships into kit/shop/, unchanged.
//
// Usage:
//   node kit/sync-kit.mjs --skill <SKILL_DIR>
//
// kit/shop/ gets the generic shop files and shop-files.mjs from shop-template/, the
// network template, the skill's runtime/ and its bridge page, and files.json, the list
// the wizard fetches to fill each zip. Run it again whenever shop-template or the
// skill changes; kit/tests checks that the copies still match.
import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GENERIC_FILES } from "../shop-template/shop-files.mjs";

const kitDir = path.dirname(fileURLToPath(import.meta.url));
const templateDir = path.join(kitDir, "..", "shop-template");
const at = process.argv.indexOf("--skill");
if (at < 0 || !process.argv[at + 1]) {
  console.error("Usage: node kit/sync-kit.mjs --skill <SKILL_DIR>");
  process.exit(2);
}
const skillDir = process.argv[at + 1];
const out = path.join(kitDir, "shop");

/**
 * List every file under a folder, as forward-slash paths relative to it.
 *
 * :param dir: The folder.
 * :param prefix: The path prefix for the result.
 * :return: The sorted paths.
 */
async function listFiles(dir, prefix) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = `${prefix}${entry.name}`;
    if (entry.isDirectory()) {
      found.push(...await listFiles(path.join(dir, entry.name), `${rel}/`));
    } else {
      found.push(rel);
    }
  }
  return found.sort();
}

await rm(out, { recursive: true, force: true });
for (const file of [...GENERIC_FILES, "shop-files.mjs", "templates/network.hocon.tmpl"]) {
  await mkdir(path.dirname(path.join(out, file)), { recursive: true });
  await cp(path.join(templateDir, file), path.join(out, file));
}
await cp(path.join(skillDir, "runtime"), path.join(out, "runtime"), { recursive: true });
await cp(path.join(skillDir, "templates", "bridge", "action-bridge.html"), path.join(out, "templates", "action-bridge.html"));
// The page imports shop-data.json, so the preview frame needs one; the kit's preview
// replaces its contents (script.js previewSource()). Never shipped: each zip has its own.
await cp(path.join(kitDir, "..", "shops", "barber", "shop-data.json"), path.join(out, "shop-data.json"));
const files = {
  generic: [...GENERIC_FILES],
  runtime: await listFiles(path.join(out, "runtime"), "runtime/"),
};
await writeFile(path.join(out, "files.json"), `${JSON.stringify(files, null, 2)}\n`);
console.log(`Synced ${out}: ${files.generic.length} generic files, ${files.runtime.length} runtime files.`);
