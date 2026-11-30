// Ask Chattanooga: the page script. It renders the directory of partner shops from
// hub-data.json, and get_directory reads the same cards, so the links the assistant
// gives are the links on the page.
import HUB from "./hub-data.json" with { type: "json" };

/**
 * The concierge page: its data, the shop cards and the directory read.
 */
export class App {
  /**
   * The hub's data, from hub-data.json.
   */
  static DATA = HUB;

  /**
   * The page object, made when the page loads.
   */
  static page = null;

  /**
   * Make the page object and render the page.
   *
   * :param data: The hub data.
   */
  constructor(data) {
    this.data = data;
    this.render();
  }

  /**
   * Today's date and weekday in the hub's time zone, or SHOP_TEST_NOW in tests.
   *
   * :param data: The hub data.
   * :return: {date: "YYYY-MM-DD", day: "Sunday, Nov 29, 2026"}.
   */
  static today(data) {
    const instant = globalThis.SHOP_TEST_NOW ? new Date(globalThis.SHOP_TEST_NOW) : new Date();
    const zone = data.timeZone || "America/New_York";
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
    const day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "short", day: "numeric", year: "numeric" }).format(instant);
    return { date: parts, day: day };
  }

  /**
   * The network tool name the runtime gives a partner: the last part of its URL's path.
   *
   * :param url: The partner network URL.
   * :return: The tool name.
   */
  static toolName(url) {
    return new URL(url).pathname.split("/").filter(Boolean).pop();
  }

  /**
   * Render the shop cards and the sample questions.
   */
  render() {
    const strip = document.getElementById("shop-cards");
    if (strip) {
      strip.replaceChildren(...this.data.shops.map((shop) => App.card(shop)));
    }
    const samples = document.getElementById("sample-queries");
    if (samples) {
      samples.replaceChildren(...this.data.sampleQueries.map((query) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = query;
        chip.addEventListener("click", () => App.ask(query));
        return chip;
      }));
    }
    const footer = document.getElementById("footer-note");
    if (footer) {
      footer.textContent = this.data.footerNote;
    }
    for (const link of document.querySelectorAll("[data-link]")) {
      const base = this.data[link.dataset.link];
      link.href = link.dataset.path ? new URL(link.dataset.path, `${base.replace(/\/$/, "")}/`).href : base;
    }
  }

  /**
   * Ask the assistant a sample question: type it into the chat and send it.
   *
   * :param query: The question.
   */
  static ask(query) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send) {
      return;
    }
    input.value = query;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    send.click();
    document.getElementById("assistant").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /**
   * Make one shop card, with a link to the shop's own site.
   *
   * :param shop: The shop entry.
   * :return: The card element.
   */
  static card(shop) {
    const card = document.createElement("article");
    card.className = "shop-card";
    card.dataset.shop = shop.id;
    const kind = document.createElement("p");
    kind.className = "shop-kind";
    kind.textContent = shop.kind;
    const name = document.createElement("h3");
    name.textContent = shop.name;
    const blurb = document.createElement("p");
    blurb.className = "shop-blurb";
    blurb.textContent = shop.blurb;
    const link = document.createElement("a");
    link.className = "shop-link";
    link.href = shop.page;
    link.textContent = `Visit ${shop.name}`;
    card.append(kind, name, blurb, link);
    return card;
  }

  /**
   * The directory: today's date and each partner shop with its tool name and the link
   * on this page. The shops' prices and hours are not here: the partners answer those.
   *
   * :return: The directory.
   */
  directory() {
    const links = new Map();
    for (const card of document.querySelectorAll(".shop-card")) {
      const anchor = card.querySelector("a.shop-link");
      if (anchor) {
        links.set(card.dataset.shop, anchor.href);
      }
    }
    return {
      name: this.data.name,
      city: this.data.city,
      today: App.today(this.data),
      shops: this.data.shops.map((shop) => ({
        name: shop.name,
        kind: shop.kind,
        about: shop.blurb,
        tool: App.toolName(shop.network),
        link: links.get(shop.id) || shop.page,
      })),
      cannot: "This site cannot book, order, pay or hold a time. Each shop's own page sends requests.",
    };
  }
}

App.page = new App(App.DATA);
