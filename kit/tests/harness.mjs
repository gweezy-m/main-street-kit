// Shared helpers for the kit's tests: build a bundle with the kit's own code and write it
// to a folder, as the wizard's zip would hold it.
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Bundle } from "../lib/bundle.js";

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = path.resolve(KIT, "..");
export const SHOP_COPY = path.join(KIT, "shop");

/**
 * The agentify-website skill folder, for build_network.mjs: MSK_SKILL_DIR, or the clone
 * this kit was built against.
 */
export const SKILL_DIR = process.env.MSK_SKILL_DIR
  || fileURLToPath(new URL("../../vendor/agentic-web-repo/skills/agentify-website", import.meta.url));

/**
 * Load the runtime pieces the wizard uses, from the kit's own copy.
 *
 * :return: {parseHocon, AgentNetwork, validateNetwork}.
 */
export async function loadRuntime() {
  const hocon = await import(pathToFileURL(path.join(SHOP_COPY, "runtime", "hocon.js")).href);
  const kernel = await import(pathToFileURL(path.join(SHOP_COPY, "runtime", "kernel.js")).href);
  return {
    parseHocon: hocon.parseHocon,
    AgentNetwork: kernel.AgentNetwork,
    validateNetwork: kernel.validateNetwork,
  };
}

/**
 * Build one shop's bundle with the wizard's code.
 *
 * :param draft: The wizard data.
 * :return: The build result, with shop.
 */
export async function buildShop(draft) {
  const shop = Bundle.normalize(draft);
  const built = Bundle.build({
    shop: shop,
    hoconTemplate: await readFile(path.join(SHOP_COPY, "templates", "network.hocon.tmpl"), "utf8"),
    bridgeHtml: await readFile(path.join(SHOP_COPY, "templates", "action-bridge.html"), "utf8"),
    runtime: await loadRuntime(),
  });
  built.shop = shop;
  return built;
}

/**
 * Write a whole bundle to a new temporary folder: the built files, the generic files and
 * the runtime, as the zip holds them.
 *
 * :param built: The build result.
 * :param label: A name for the folder.
 * :return: The folder.
 */
export async function writeBundle(built, label) {
  const dir = await mkdtemp(path.join(os.tmpdir(), `msk-${label}-`));
  for (const [file, text] of Object.entries(built.files)) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), text);
  }
  const list = JSON.parse(await readFile(path.join(SHOP_COPY, "files.json"), "utf8"));
  for (const file of [...list.generic, ...list.runtime]) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await cp(path.join(SHOP_COPY, file), path.join(dir, file));
  }
  return dir;
}

/**
 * Say whether the skill's build script is here.
 *
 * :return: True when build_network.mjs exists.
 */
export function haveSkill() {
  return existsSync(path.join(SKILL_DIR, "scripts", "build_network.mjs"));
}
