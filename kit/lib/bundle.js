// Main Street Kit: build a shop's agentic-website bundle from the wizard's data.
//
// Plain JavaScript that runs in the browser and in Node. It makes the same files as the
// skill's build_network.mjs, the same way: the network JSON comes from the runtime's own
// HOCON parser, after its own AgentNetwork and validateNetwork, and the discovery and
// bridge files copy the manifest exactly as the build does. kit/tests runs
// build_network.mjs --check on its output to prove the files are byte for byte the same.
import { ShopFiles } from "../shop/shop-files.mjs";

/**
 * The weekday keys of shop-data.json "hours", Monday first.
 */
export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/**
 * Where an uploaded hero photo goes in the bundle.
 */
export const HERO_PATH = "img/hero.jpg";

/**
 * The optional booking words a shop can set, such as "Order ahead" for a food truck.
 */
export const WORD_KEYS = ["requestNoun", "actionLabel", "navLabel", "intro", "itemLabel", "submitLabel", "paymentNote"];

/**
 * The router the keyless test chat uses: the runtime's own in-browser mock.
 */
export const DEMO_ROUTER = "browser://mock";

/**
 * Builds bundles. Every method is pure: files go in and come out as text.
 */
export class Bundle {
  /**
   * Put the wizard's data into shop-data.json's shape and key order, trimming text and
   * dropping empty rows.
   *
   * :param draft: The wizard's data, loosely shaped.
   * :return: The shop data.
   */
  static normalize(draft) {
    const text = (value) => String(value ?? "").trim();
    const time = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(text(value)) ? text(value) : null);
    const hours = {};
    for (const day of DAY_KEYS) {
      const range = (draft.hours || {})[day];
      const open = range && time(range.open);
      const close = range && time(range.close);
      hours[day] = open && close && open < close ? { open: open, close: close } : null;
    }
    const exceptions = [];
    for (const item of draft.exceptions || []) {
      const date = text(item.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        continue;
      }
      const open = time(item.open);
      const close = time(item.close);
      if (item.closed || !open || !close || open >= close) {
        exceptions.push({ date: date, closed: true, note: text(item.note) });
      } else {
        exceptions.push({ date: date, open: open, close: close, note: text(item.note) });
      }
    }
    exceptions.sort((a, b) => a.date.localeCompare(b.date));
    const services = [];
    for (const item of draft.services || []) {
      if (!text(item.name)) {
        continue;
      }
      const service = {
        name: text(item.name),
        price: Math.max(0, Math.round(Number(item.price || 0) * 100) / 100),
      };
      if (item.priceFrom) {
        service.priceFrom = true;
      }
      service.minutes = Math.min(600, Math.max(5, Math.round(Number(item.minutes || 30))));
      service.note = text(item.note);
      services.push(service);
    }
    const lines = (list) => (list || []).map(text).filter(Boolean);
    const booking = draft.booking || {};
    const brand = draft.brand || {};
    const colour = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(text(value)) ? text(value).toLowerCase() : fallback);
    const font = (value, fallback) => (/^[A-Za-z0-9 ]{2,40}$/.test(text(value)) ? text(value) : fallback);
    return {
      version: 1,
      name: text(draft.name) || "My Shop",
      kind: text(draft.kind) || "shop",
      tagline: text(draft.tagline),
      intro: text(draft.intro),
      city: text(draft.city),
      address: text(draft.address),
      addressNote: text(draft.addressNote),
      phone: text(draft.phone),
      email: text(draft.email),
      footerNote: text(draft.footerNote),
      timeZone: text(draft.timeZone) || "America/New_York",
      hours: hours,
      exceptions: exceptions,
      services: services,
      faq: (draft.faq || []).filter((item) => text(item.q) && text(item.a)).map((item) => ({ q: text(item.q), a: text(item.a) })),
      policies: lines(draft.policies),
      notOffered: lines(draft.notOffered),
      booking: {
        method: "email",
        maxDaysAhead: Math.min(365, Math.max(1, Math.round(Number(booking.maxDaysAhead || 60)))),
        minNoticeMinutes: Math.min(10080, Math.max(0, Math.round(Number(booking.minNoticeMinutes ?? 60)))),
        cancelNote: text(booking.cancelNote),
        ...Bundle.words(booking),
      },
      brand: {
        ink: colour(brand.ink, "#141414"),
        paper: colour(brand.paper, "#f6f1e9"),
        accent: colour(brand.accent, "#c8963e"),
        muted: colour(brand.muted, "#6b6458"),
        card: colour(brand.card, "#ffffff"),
        headingFont: font(brand.headingFont, "Inter"),
        bodyFont: font(brand.bodyFont, "Inter"),
      },
      hero: {
        photo: draft.hero && draft.hero.photo ? HERO_PATH : null,
        alt: text(draft.hero && draft.hero.alt),
      },
      agent: {
        sampleQueries: lines(draft.agent && draft.agent.sampleQueries),
      },
    };
  }

  /**
   * The optional request words (script.js App.words), kept only when set, in a fixed order.
   *
   * :param booking: The draft's booking object.
   * :return: The words that are set.
   */
  static words(booking) {
    const words = {};
    for (const key of WORD_KEYS) {
      const value = String(booking[key] ?? "").trim();
      if (value) {
        words[key] = value;
      }
    }
    return words;
  }

  /**
   * The keyless test chat's manifest: the real one with the runtime's in-browser mock
   * router. A real key in the chat's settings still switches to the real router.
   *
   * :param manifestText: The real agent-manifest.json text.
   * :return: The demo manifest text. Never shipped in a bundle.
   */
  static demoManifest(manifestText) {
    const manifest = JSON.parse(manifestText);
    manifest.llm_router = {
      base_url: DEMO_ROUTER,
      mock: true,
      byok_router: manifest.llm_router.byok_router,
    };
    manifest.deployment.browser_mock = true;
    return `${JSON.stringify(manifest, null, 2)}\n`;
  }

  /**
   * The _headers file for Netlify and Cloudflare Pages: CORS on the public agent files and
   * the CSP on the runtime's sandbox worker, as the skill's bundle_and_hosting.md says.
   *
   * :param network: The network name.
   * :return: The file text.
   */
  static headers(network) {
    const cors = ["/agent-manifest.json", `/${network}.network.json`, "/links.json", "/agent-mcp.json", `/.well-known/${ShopFiles.PROTOCOL}.json`, `/.well-known/${ShopFiles.PROTOCOL}-agent.json`];
    const lines = [];
    for (const file of cors) {
      lines.push(file, "  Access-Control-Allow-Origin: *");
    }
    lines.push("/runtime/sandbox-worker.js", "  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
    return `${lines.join("\n")}\n`;
  }

  /**
   * The README.txt every bundle carries: how to host it, and how to link it.
   *
   * :param shop: The shop data.
   * :param names: {network, frontMan}.
   * :return: The text.
   */
  static readme(shop, names) {
    return [
      `${shop.name}: your agent-ready website`,
      "Made with Main Street Kit.",
      "",
      "This folder is a complete static website. Visitors see your page; their AI",
      "assistants (and the chat built into the page) read your services, prices and",
      "hours from it, check if you're open, and draft booking requests by email.",
      "Visitors bring their own AI key, so hosting costs you nothing.",
      "",
      "PUT IT ONLINE (pick one, about 2 minutes each)",
      "",
      "1. Cloudflare Pages: sign in at dash.cloudflare.com, go to Workers & Pages >",
      "   Create > Pages > Upload assets, and drag this unzipped folder in. The _headers",
      "   file sets the right headers for you.",
      "2. Netlify Drop: open app.netlify.com/drop and drag this unzipped folder onto the",
      "   page. The _headers file works there too.",
      "3. GitHub Pages: make a new public repository, upload every file in this folder",
      "   (keep .nojekyll and .well-known), then Settings > Pages > Deploy from branch.",
      "   GitHub Pages ignores _headers but already allows other sites to read files.",
      "",
      "Use the https address your host gives you. Change anything later in the kit",
      "and upload the new folder over the old one.",
      "",
      "YOUR AGENT NETWORK",
      "",
      `Network name: ${names.network}`,
      `Network URL:  https://<your site address>/${names.network}`,
      "Other agent websites and directories use that URL to call your assistant.",
      "They get your public reads only (shop info, services, opening-hours check);",
      "booking requests stay on your own page.",
      "",
      "LINKING WITH OTHER SITES (optional)",
      "",
      "- To let your assistant ask a partner site's assistant, add the partner's",
      "  origin (such as https://partner.example) to \"allowed_peers\" in",
      "  agent-manifest.json, and its network URL under your network in links.json.",
      "  The partner also needs adding as a tool in the .hocon file, then a rebuild",
      "  with the agentify-website skill's build_network.mjs. Keep peer_policy",
      "  \"closed\": visitors are asked before any partner is contacted.",
      "- Other sites can call yours without any change here.",
      "",
      "Never put an API key or password in any of these files: they are public.",
      "",
    ].join("\n");
  }

  /**
   * Build every text file of a shop's bundle, except the generic files and runtime.
   *
   * :param input: {shop, hoconTemplate, bridgeHtml, runtime: {parseHocon, AgentNetwork,
   *   validateNetwork}}.
   * :return: {names, files: {path: text}, validation, frontMan}.
   */
  static build(input) {
    const shop = input.shop;
    const built = ShopFiles.build(shop, input.hoconTemplate);
    const names = built.names;
    const files = { ...built.files };
    const hoconText = files[`${names.network}.hocon`].replace(/\r\n/g, "\n");
    // As build_network.mjs run(): parse, make the network, validate, then publish the
    // parsed config.
    const config = input.runtime.parseHocon(hoconText);
    const network = new input.runtime.AgentNetwork(config, names.network);
    const validation = input.runtime.validateNetwork(network);
    let frontMan = null;
    try {
      frontMan = network.findFrontMan();
    } catch (error) {
      validation.errors = [...(validation.errors || []), `Front agent: ${error.message}`];
    }
    files[`${names.network}.network.json`] = `${JSON.stringify(config, null, 2)}\n`;
    // As addDiscoveryFiles(): copies of the manifest's agent_mcp and linking.
    const manifest = JSON.parse(files["agent-manifest.json"]);
    const agentMcp = `${JSON.stringify(manifest.agent_mcp, null, 2)}\n`;
    files["agent-mcp.json"] = agentMcp;
    files[`.well-known/${ShopFiles.PROTOCOL}.json`] = `${JSON.stringify(manifest.linking, null, 2)}\n`;
    files[`.well-known/${ShopFiles.PROTOCOL}-agent.json`] = agentMcp;
    // As addBridgeFiles(): the skill's bridge page, and a manifest naming this network and
    // the shared reads in bridge/bridge-actions.js, which every shop has.
    files["bridge/action-bridge.html"] = input.bridgeHtml.replace(/\r\n/g, "\n");
    files["bridge/agent-manifest.json"] = `${JSON.stringify({ networks: [{ name: names.network }], actions: { version: 1, module: "./bridge-actions.js" } }, null, 2)}\n`;
    files._headers = Bundle.headers(names.network);
    files[".nojekyll"] = "";
    files["README.txt"] = Bundle.readme(shop, names);
    return {
      names: names,
      files: files,
      validation: validation,
      frontMan: frontMan,
    };
  }

  /**
   * Check a finished bundle against the spec's required files and rules.
   *
   * :param built: The result of build().
   * :param paths: Every path in the bundle, generic and runtime files included.
   * :param indexHtml: The text of index.html.
   * :return: A list of {label, ok, detail}.
   */
  static conformance(built, paths, indexHtml) {
    const has = new Set(paths);
    const manifest = JSON.parse(built.files["agent-manifest.json"]);
    const entry = manifest.networks[0];
    const errors = built.validation.errors || [];
    const everything = Object.values(built.files).join("\n");
    return [
      { label: "Other assistants can find your shop", ok: has.has("agent-manifest.json") && entry.name === built.names.network && entry.front_man === built.frontMan && has.has(entry.hocon.replace(/^\.\//, "")), detail: `agent-manifest.json → ${entry.hocon.replace(/^\.\//, "")}` },
      { label: "Your assistant's setup checks out", ok: errors.length === 0, detail: errors.length ? errors.join("; ") : `${built.names.network}.network.json · ${(built.validation.warnings || []).length} warnings` },
      { label: "Partner sites know how to link to you", ok: has.has("links.json"), detail: "links.json" },
      { label: "The assistant runs in the visitor's browser", ok: has.has("runtime/index.js") && has.has("runtime/kernel.js"), detail: "runtime/ (included, unchanged)" },
      { label: "Visitors can chat on your page", ok: /id="agent-app"/.test(indexHtml) && /data-ns-slot="settings"/.test(indexHtml), detail: "index.html #agent-app" },
      { label: "No server, and no AI bill for you", ok: manifest.deployment.mode === "static" && manifest.deployment.direct_byok === true && manifest.llm_router.mock === false, detail: `agent-manifest.json · visitors bring their own key (${manifest.llm_router.base_url})` },
      { label: "Nothing is shared without the visitor's OK", ok: manifest.peer_policy.mode === "closed", detail: "agent-manifest.json · peer_policy closed" },
      { label: "Requests are confirmed by the visitor first", ok: has.has("site-actions.js") && manifest.actions.agentTools.includes("request_booking"), detail: `site-actions.js · ${manifest.actions.agentTools.join(", ")}` },
      { label: "Concierges can ask your hours and prices", ok: has.has("bridge/action-bridge.html") && has.has("bridge/bridge-actions.js"), detail: "bridge/ (reads only)" },
      { label: "Agent directories can list you", ok: has.has("agent-mcp.json") && has.has(`.well-known/${ShopFiles.PROTOCOL}.json`), detail: `agent-mcp.json, .well-known/${ShopFiles.PROTOCOL}.json` },
      { label: "Ready for free static hosting", ok: has.has("_headers") && built.files._headers.includes(`/${built.names.network}.network.json`), detail: "_headers (CORS for the public files)" },
      { label: "No keys or secrets in your files", ok: !/\b(sk-[A-Za-z0-9]{8,}|api[_-]?key"\s*:\s*"[^"]+")/i.test(everything), detail: "every published file scanned" },
    ];
  }
}
