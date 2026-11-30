// Main Street Kit: the per-shop files, made from shop-data.json alone.
//
// shopFiles() is plain JavaScript with no Node imports, so the milestone 2 wizard can run
// it in the browser. It returns the source files that differ per shop: shop-data.json,
// <network>.hocon, agent-manifest.json and links.json. The build outputs
// (<network>.network.json, agent-mcp.json, .well-known/*, bridge/agent-manifest.json,
// bridge/action-bridge.html) still come from the skill's build_network.mjs.

/**
 * Makes the per-shop files of a Main Street Kit site.
 */
export class ShopFiles {
  /**
   * The runtime's protocol name, from runtime/README.md.
   */
  static PROTOCOL = "nsdeploy";

  /**
   * Make a network name from the shop name, such as "riverside_barber_co".
   *
   * :param name: The shop name.
   * :return: A name of lowercase letters, digits and underscores, starting with a letter.
   */
  static networkName(name) {
    let slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48);
    if (!/^[a-z]/.test(slug)) {
      slug = `shop_${slug}`;
    }
    return slug.replace(/_+$/, "") || "shop";
  }

  /**
   * The word for what a visitor sends, such as "booking", "order" or "quote".
   *
   * :param shop: The shop data.
   * :return: The word.
   */
  static noun(shop) {
    const word = shop.booking && typeof shop.booking.requestNoun === "string" ? shop.booking.requestNoun.trim() : "";
    return word || "booking";
  }

  /**
   * Make text safe for a HOCON quoted string and a replacement string: the browser expands
   * {placeholders} once, so a brace in shop text must not look like one.
   *
   * :param text: The shop's text.
   * :return: A JSON string literal, which is also a HOCON quoted string.
   */
  static quoted(text) {
    return JSON.stringify(String(text || "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim());
  }

  /**
   * The sample queries: the shop's own, or ones made from its first service.
   *
   * :param shop: The shop data.
   * :return: Four to six queries.
   */
  static sampleQueries(shop) {
    const own = ((shop.agent || {}).sampleQueries || []).filter((query) => typeof query === "string" && query.trim());
    if (own.length >= 4) {
      return own.slice(0, 6).map((query) => query.replace(/[{}]/g, "").trim());
    }
    const first = ((shop.services || [])[0] || {}).name || "an appointment";
    return [
      `How much is ${first.toLowerCase()}, and how long does it take?`,
      "Are you open this Saturday at 2 pm?",
      `I'd like to book ${first.toLowerCase()} next Tuesday at 10 am. I'm Sam Lee, sam@example.com.`,
      "Can I pay a deposit online and see who is free right now?",
    ];
  }

  /**
   * Fill the network template.
   *
   * :param shop: The shop data.
   * :param template: The text of templates/network.hocon.tmpl.
   * :param names: {network, frontMan}.
   * :return: The .hocon text.
   */
  static hocon(shop, template, names) {
    const queries = ShopFiles.sampleQueries(shop);
    const values = {
      "%%SITE_NAME_COMMENT%%": String(shop.name).replace(/[<>]/g, ""),
      "%%NETWORK%%": names.network,
      "%%DESCRIPTION%%": ShopFiles.quoted(ShopFiles.description(shop)),
      "%%SAMPLE_QUERIES%%": `[\n${queries.map((query) => `            ${ShopFiles.quoted(query)}`).join(",\n")}\n        ]`,
      "%%SITE_NAME%%": ShopFiles.quoted(shop.name),
      "%%SHOP_KIND%%": ShopFiles.quoted(shop.kind || "shop"),
      "%%SHOP_CITY%%": ShopFiles.quoted(shop.city || "town"),
      "%%FRONT_MAN%%": JSON.stringify(names.frontMan),
      "%%FRONT_DESCRIPTION%%": ShopFiles.quoted(`Answers questions about ${shop.name}'s services, prices, opening hours, contact details and policies, checks whether it is open at a time, and drafts a ${ShopFiles.noun(shop)} request email for a visitor.`),
    };
    let text = template.replace(/\r\n/g, "\n");
    for (const [token, value] of Object.entries(values)) {
      text = text.split(token).join(value);
    }
    return text;
  }

  /**
   * One sentence a visitor reads at the top of the chat.
   *
   * :param shop: The shop data.
   * :return: The sentence.
   */
  static description(shop) {
    return `Ask ${shop.name} about services, prices, opening hours and contact details, check if it is open at a time, and draft a ${ShopFiles.noun(shop)} request email.`;
  }

  /**
   * Make the agent manifest.
   *
   * :param shop: The shop data.
   * :param names: {network, frontMan}.
   * :return: The manifest object.
   */
  static manifest(shop, names) {
    const aliases = names.network === names.frontMan ? [names.network] : [names.network, names.frontMan];
    const primary = /^#[0-9a-f]{6}$/i.test((shop.brand || {}).ink || "") ? shop.brand.ink : "#141414";
    return {
      brand: `${shop.name} Assistant`,
      networks: [
        {
          name: names.network,
          front_man: names.frontMan,
          hocon: `./${names.network}.network.json`,
          description: ShopFiles.description(shop),
          tags: ["agentified-website", "main-street-kit"],
          sample_queries: ShopFiles.sampleQueries(shop),
        },
      ],
      llm_router: {
        base_url: "https://api.otari.ai/api/v1",
        mock: false,
        byok_router: "https://api.otari.ai/api/v1",
      },
      allowed_peers: [],
      peer_policy: {
        mode: "closed",
        deny_origins: [],
        note: "Local agents and page-local actions only. Other agent sites may run this network with the shared reads.",
      },
      agent_mcp: {
        protocol: `${ShopFiles.PROTOCOL}-agent-mcp/v1`,
        network: names.network,
        front_man: names.frontMan,
        available: false,
        reason: "This is a static bundle; a public MCP facade requires an application host.",
      },
      theme: {
        primary: primary,
      },
      linking: {
        protocol: `${ShopFiles.PROTOCOL}-link/v1`,
        exports: [
          {
            network: names.network,
            front_man: names.frontMan,
            aliases: aliases,
            url: names.network,
          },
        ],
        imports: [],
        link_updates: {
          mode: "browser-local",
        },
      },
      deployment: {
        mode: "static",
        self_contained_runtime: true,
        browser_mock: false,
        direct_byok: true,
        direct_mcp_requires_cors: true,
        public_mcp_facade: false,
      },
      actions: {
        version: 1,
        module: "./site-actions.js",
        bridge: "./bridge/action-bridge.html",
        agentTools: ["get_shop_info", "list_services", "check_open", "request_booking"],
      },
    };
  }

  /**
   * Make every per-shop source file.
   *
   * :param shop: The shop data.
   * :param hoconTemplate: The text of templates/network.hocon.tmpl.
   * :return: {names, files: {path: text}}.
   */
  static build(shop, hoconTemplate) {
    const network = (shop.agent && shop.agent.network) || ShopFiles.networkName(shop.name);
    const names = {
      network: network,
      frontMan: `${network}_assistant`,
    };
    const files = {
      "shop-data.json": `${JSON.stringify(shop, null, 2)}\n`,
      [`${network}.hocon`]: ShopFiles.hocon(shop, hoconTemplate, names),
      "agent-manifest.json": `${JSON.stringify(ShopFiles.manifest(shop, names), null, 2)}\n`,
      "links.json": `${JSON.stringify({ version: 1, networks: { [network]: {} } }, null, 2)}\n`,
    };
    return {
      names: names,
      files: files,
    };
  }
}

/**
 * The files every shop shares unchanged, relative to shop-template/.
 */
export const GENERIC_FILES = [
  "index.html",
  "styles.css",
  "script.js",
  "site-actions.js",
  "site.js",
  "bridge/bridge-actions.js",
];
