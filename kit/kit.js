// Main Street Kit: the wizard. Form steps, live preview, keyless test chat, in-browser
// build, conformance panel and zip download. Everything runs in this page; the shop's
// data never leaves the browser.
import { Bundle, DAY_KEYS, HERO_PATH, WORD_KEYS } from "./lib/bundle.js";
import { DemoModel } from "./lib/demo-model.js";
import { EXAMPLES, KINDS } from "./lib/examples.js";
import { Zip } from "./lib/zip.js";
import { parseHocon } from "./shop/runtime/hocon.js";
import { AgentNetwork, validateNetwork } from "./shop/runtime/kernel.js";

const STORE_KEY = "main-street-kit-draft-v1";
const DAY_LABELS = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const FONTS = ["Oswald", "Space Grotesk", "Archivo", "Montserrat", "DM Sans", "Fraunces", "Playfair Display", "Inter"];
const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "Europe/London"];
const NOTICE = [[0, "No minimum"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [1440, "1 day"]];

/**
 * Make an element.
 *
 * :param tag: The tag name.
 * :param props: Properties and attributes; "class", "text" and "on*" handlers are special.
 * :param children: Child nodes or strings.
 * :return: The element.
 */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

/**
 * Run a function once things settle.
 *
 * :param fn: The function.
 * :param ms: The quiet time.
 * :return: The debounced function.
 */
function debounce(fn, ms) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/**
 * The wizard.
 */
class Kit {
  constructor() {
    this.step = 0;
    this.draft = null;
    this.assets = null;
    this.chatDirty = true;
    this.chatMode = "demo";
    this.sandbox = null;
    this.fileCache = new Map();
    this.saveSoon = debounce(() => this.save(), 300);
    this.previewSoon = debounce(() => this.refreshPreview(), 500);
    this.steps = [
      { id: "basics", title: "Basics", render: () => this.renderBasics() },
      { id: "hours", title: "Hours", render: () => this.renderHours() },
      { id: "services", title: "Services", render: () => this.renderServices() },
      { id: "faq", title: "Questions", render: () => this.renderQuestions() },
      { id: "look", title: "Look", render: () => this.renderLook() },
      { id: "get", title: "Get your site", render: () => this.renderGet() },
    ];
  }

  // ------------------------------------------------------------------ start

  /**
   * Load the kit's files, the saved draft, and the preview.
   */
  async start() {
    const [hoconTemplate, bridgeHtml, files, indexHtml] = await Promise.all([
      this.text("shop/templates/network.hocon.tmpl"),
      this.text("shop/templates/action-bridge.html"),
      this.text("shop/files.json").then(JSON.parse),
      this.text("shop/index.html"),
    ]);
    this.assets = { hoconTemplate, bridgeHtml, files, indexHtml };
    const saved = this.load();
    this.draft = saved ? saved.draft : Kit.example("barber");
    this.step = saved ? Math.min(saved.step || 0, this.steps.length - 1) : 0;
    this.renderExamples();
    this.renderStepper();
    this.renderStep();
    document.querySelector("#step-back").addEventListener("click", () => this.go(this.step - 1));
    document.querySelector("#step-next").addEventListener("click", () => this.go(this.step + 1));
    document.querySelector("#hero-example").addEventListener("click", () => {
      this.useExample(this.draft.category || "barber");
      document.querySelector("#build").scrollIntoView();
    });
    document.querySelector("#tab-site").addEventListener("click", () => this.showTab("site"));
    document.querySelector("#tab-chat").addEventListener("click", () => this.showTab("chat"));
    document.querySelector("#use-key").addEventListener("click", () => this.setChatMode("key"));
    document.querySelector("#use-demo").addEventListener("click", () => this.setChatMode("demo"));
    document.querySelector("#chat-frame").addEventListener("load", () => this.onChatLoad());
    document.querySelector("#preview-frame").addEventListener("load", () => this.onPreviewLoad());
    // On a phone the preview is below the form: offer a jump, until it is in view.
    if ("IntersectionObserver" in window) {
      const jump = document.querySelector("#jump-preview");
      new IntersectionObserver((seen) => { jump.hidden = seen[0].isIntersecting; }).observe(document.querySelector("#preview"));
    }
    await this.startSandbox();
    this.refreshPreview();
  }

  /**
   * Fetch a text file from the kit.
   *
   * :param path: The path, relative to the kit.
   * :return: A promise of its text.
   */
  async text(path) {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.text();
  }

  /**
   * A fresh copy of an example, with its kind.
   *
   * :param category: The kind's key.
   * :return: The draft.
   */
  static example(category) {
    const draft = structuredClone(EXAMPLES[category]);
    draft.category = category;
    return draft;
  }

  /**
   * An empty draft for a kind, with sensible defaults.
   *
   * :param category: The kind's key.
   * :return: The draft.
   */
  static blank(category) {
    const palette = { ...KINDS[category].palettes[0] };
    delete palette.name;
    const day = { open: "09:00", close: "17:00" };
    return {
      category: category,
      name: "", kind: KINDS[category].kind, tagline: "", intro: "", city: "", address: "", addressNote: "", phone: "", email: "",
      footerNote: "", timeZone: "America/New_York",
      hours: { mon: { ...day }, tue: { ...day }, wed: { ...day }, thu: { ...day }, fri: { ...day }, sat: { open: "09:00", close: "13:00" }, sun: null },
      exceptions: [],
      services: [{ name: "", price: "", minutes: 30, note: "" }],
      faq: [], policies: [], notOffered: [],
      booking: { method: "email", maxDaysAhead: 60, minNoticeMinutes: 60, cancelNote: "", ...(KINDS[category].words || {}) },
      brand: palette,
      hero: { photo: null, alt: "" },
      agent: { sampleQueries: [] },
    };
  }

  // ------------------------------------------------------------------ storage

  /**
   * Read the saved draft, if any.
   *
   * :return: {draft, step} or null.
   */
  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      return saved && saved.draft && saved.draft.category in KINDS ? saved : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Save the draft in this browser.
   */
  save() {
    const label = document.querySelector("#saved");
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ draft: this.draft, step: this.step }));
      label.textContent = "Saved in this browser";
    } catch (error) {
      try {
        // A large photo can fill the storage. Keep the rest.
        localStorage.setItem(STORE_KEY, JSON.stringify({ draft: { ...this.draft, hero: { photo: null, alt: this.draft.hero.alt } }, step: this.step }));
        label.textContent = "Saved (without the photo)";
      } catch (inner) {
        label.textContent = "";
      }
    }
  }

  /**
   * Note a change: save, refresh the preview, and mark the chat for reloading.
   */
  changed() {
    this.saveSoon();
    this.previewSoon();
    this.chatDirty = true;
  }

  // ------------------------------------------------------------------ build

  /**
   * Build the shop's files from the draft.
   *
   * :return: The build result, with shop.
   */
  build() {
    const shop = Bundle.normalize(this.draft);
    const built = Bundle.build({
      shop: shop,
      hoconTemplate: this.assets.hoconTemplate,
      bridgeHtml: this.assets.bridgeHtml,
      runtime: { parseHocon, AgentNetwork, validateNetwork },
    });
    built.shop = shop;
    return built;
  }

  /**
   * The hero photo's bytes, if there is one.
   *
   * :return: A Uint8Array, or null.
   */
  heroBytes() {
    const data = this.draft.hero && this.draft.hero.photo;
    if (!data || !data.startsWith("data:image/jpeg;base64,")) return null;
    const binary = atob(data.slice(data.indexOf(",") + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /**
   * Make the zip: built files, generic files, runtime, and the photo.
   *
   * :param built: The build result.
   * :return: A promise of the zip bytes.
   */
  async zip(built) {
    const root = `${built.names.network}/`;
    const entries = Object.entries(built.files).map(([path, data]) => ({ path: root + path, data }));
    for (const path of [...this.assets.files.generic, ...this.assets.files.runtime]) {
      if (!this.fileCache.has(path)) {
        const response = await fetch(`shop/${path}`);
        if (!response.ok) throw new Error(`shop/${path}: ${response.status}`);
        this.fileCache.set(path, new Uint8Array(await response.arrayBuffer()));
      }
      entries.push({ path: root + path, data: this.fileCache.get(path) });
    }
    const hero = this.heroBytes();
    if (hero) entries.push({ path: root + HERO_PATH, data: hero });
    return Zip.create(entries);
  }

  // ------------------------------------------------------------------ preview

  /**
   * Point the preview frames at the kit's copy of the generic shop page. The page takes
   * the shop's files from window.mainStreetKitPreview (script.js previewSource()).
   */
  async startSandbox() {
    this.sandbox = new URL("shop/", document.baseURI).href;
  }

  /**
   * Offer the shop's per-shop files to the preview frames, then reload them.
   */
  async refreshPreview() {
    if (!this.sandbox) return;
    let built;
    try {
      built = this.build();
    } catch (error) {
      console.error("Build failed", error);
      return;
    }
    this.lastBuilt = built;
    const files = {
      "shop-data.json": built.files["shop-data.json"],
      "agent-manifest.json": built.files["agent-manifest.json"],
      "links.json": built.files["links.json"],
      [`${built.names.network}.network.json`]: built.files[`${built.names.network}.network.json`],
    };
    const hero = this.heroBytes();
    if (this.photoUrl) URL.revokeObjectURL(this.photoUrl);
    this.photoUrl = hero ? URL.createObjectURL(new Blob([hero], { type: "image/jpeg" })) : null;
    window.mainStreetKitPreview = {
      preview: files,
      demo: { ...files, "agent-manifest.json": Bundle.demoManifest(built.files["agent-manifest.json"]) },
      photo: this.photoUrl,
    };
    document.querySelector("#preview-url").textContent = `${built.names.network.replace(/_/g, "-")}.pages.dev`;
    const frame = document.querySelector("#preview-frame");
    try {
      this.previewScroll = frame.contentWindow ? frame.contentWindow.scrollY : 0;
    } catch (error) {
      this.previewScroll = 0;
    }
    frame.src = `${this.sandbox}index.html?msk=preview&v=${Date.now()}`;
    this.renderChips(built.shop);
    if (!document.querySelector("#panel-chat").hidden && this.chatDirty) {
      this.loadChat();
    }
  }

  /**
   * Keep the preview's scroll place across reloads.
   */
  onPreviewLoad() {
    const frame = document.querySelector("#preview-frame");
    if (this.previewScroll) {
      try {
        frame.contentWindow.scrollTo(0, this.previewScroll);
      } catch (error) {
        // The frame is not ours yet.
      }
    }
  }

  // ------------------------------------------------------------------ test chat

  /**
   * Switch between the preview and the test chat.
   *
   * :param which: "site" or "chat".
   */
  showTab(which) {
    const chat = which === "chat";
    document.querySelector("#tab-site").setAttribute("aria-selected", String(!chat));
    document.querySelector("#tab-chat").setAttribute("aria-selected", String(chat));
    document.querySelector("#panel-site").hidden = chat;
    document.querySelector("#panel-chat").hidden = !chat;
    if (chat && this.chatDirty) this.loadChat();
  }

  /**
   * Switch the test chat between demo mode and the visitor's own key.
   *
   * :param mode: "demo" or "key".
   */
  setChatMode(mode) {
    this.chatMode = mode;
    document.querySelector("#demo-banner").hidden = mode !== "demo";
    document.querySelector("#key-banner").hidden = mode !== "key";
    this.loadChat();
  }

  /**
   * Load the shop page in the chat frame: the demo copy (mock router) or the real one.
   */
  loadChat() {
    if (!this.sandbox) return;
    this.chatDirty = false;
    const frame = document.querySelector("#chat-frame");
    const src = `${this.sandbox}index.html?msk=${this.chatMode === "demo" ? "demo" : "preview"}&chat=${Date.now()}#assistant`;
    frame.src = src;
  }

  /**
   * Show only the assistant in the chat frame, and in demo mode answer its mock router
   * with the scripted demo model.
   */
  onChatLoad() {
    const frame = document.querySelector("#chat-frame");
    let doc;
    try {
      doc = frame.contentDocument;
    } catch (error) {
      return;
    }
    if (!doc || !doc.head) return;
    const style = doc.createElement("style");
    style.textContent = "header.topbar, main > section:not(#assistant), footer { display: none !important; } #assistant { padding: 16px 0 !important; } #assistant .sub, #assistant .assistant-note { display: none; } #agent-app.ns-composed-app [data-ns-slot=\"chat\"] { height: 520px !important; }";
    doc.head.append(style);
    clearInterval(this.patchTimer);
    const model = new DemoModel();
    this.patchTimer = setInterval(() => {
      const engine = frame.contentWindow && frame.contentWindow.__nsweb && frame.contentWindow.__nsweb.engine;
      const llm = engine && engine.top && engine.top.llm;
      if (llm && !llm.mainStreetKit) {
        const real = llm.chat.bind(llm);
        // Only the runtime's in-browser mock gets scripted answers. With a real key the
        // runtime switches to the real router, and this passes straight through.
        llm.chat = (request) => (llm.baseUrl === "browser://mock" ? model.chat(request) : real(request));
        llm.mainStreetKit = true;
      }
    }, 250);
  }

  /**
   * Show the sample questions as chips that ask the chat.
   *
   * :param shop: The shop data.
   */
  renderChips(shop) {
    const manifest = JSON.parse(this.lastBuilt.files["agent-manifest.json"]);
    const chips = manifest.networks[0].sample_queries.map((query) => el("button", { type: "button", class: "chip", text: query, onclick: () => this.ask(query) }));
    document.querySelector("#sample-chips").replaceChildren(...chips);
  }

  /**
   * Type a question into the chat and send it.
   *
   * :param query: The question.
   */
  ask(query) {
    const frame = document.querySelector("#chat-frame");
    try {
      const doc = frame.contentDocument;
      const input = doc.querySelector("#ns-input");
      const send = doc.querySelector("#ns-send");
      if (!input || !send) return;
      input.value = query;
      input.dispatchEvent(new frame.contentWindow.Event("input", { bubbles: true }));
      send.click();
    } catch (error) {
      console.error(error);
    }
  }

  // ------------------------------------------------------------------ steps

  /**
   * Show a step.
   *
   * :param index: The step number.
   */
  go(index) {
    if (index < 0 || index >= this.steps.length) return;
    this.step = index;
    this.renderStepper();
    this.renderStep();
    this.saveSoon();
    const top = document.querySelector("#build").getBoundingClientRect().top;
    if (top < 0) document.querySelector("#build").scrollIntoView({ behavior: "smooth" });
  }

  /**
   * Draw the step buttons.
   */
  renderStepper() {
    const items = this.steps.map((step, index) => el("li", {}, el("button", {
      type: "button",
      class: index < this.step ? "done" : "",
      "aria-current": index === this.step ? "step" : null,
      text: `${index + 1}. ${step.title}`,
      onclick: () => this.go(index),
    })));
    document.querySelector("#stepper").replaceChildren(...items);
    document.querySelector("#step-back").disabled = this.step === 0;
    const next = document.querySelector("#step-next");
    next.hidden = this.step === this.steps.length - 1;
    if (!next.hidden) next.textContent = `Next: ${this.steps[this.step + 1].title}`;
  }

  /**
   * Draw the current step.
   */
  renderStep() {
    document.querySelector("#step-body").replaceChildren(...this.steps[this.step].render().filter(Boolean));
    if (this.steps[this.step].id === "look") this.renderLookWarning();
  }

  /**
   * Draw the example buttons.
   */
  renderExamples() {
    const buttons = Object.entries(KINDS).map(([key, kind]) => el("button", { type: "button", class: "chip", text: kind.label, onclick: () => this.useExample(key) }));
    document.querySelector("#example-buttons").replaceChildren(...buttons);
  }

  /**
   * Fill the form with an example shop.
   *
   * :param category: The kind's key.
   */
  useExample(category) {
    this.draft = Kit.example(category);
    this.step = 0;
    this.renderStepper();
    this.renderStep();
    this.changed();
  }

  // ------------------------------------------------------------------ fields

  /**
   * Read a value at a dotted path in the draft.
   *
   * :param path: Such as "hours.mon.open".
   * :return: The value.
   */
  get(path) {
    return path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), this.draft);
  }

  /**
   * Set a value at a dotted path in the draft.
   *
   * :param path: The path.
   * :param value: The value.
   */
  set(path, value) {
    const keys = path.split(".");
    let target = this.draft;
    for (const key of keys.slice(0, -1)) {
      if (target[key] == null) target[key] = {};
      target = target[key];
    }
    target[keys.at(-1)] = value;
    this.changed();
  }

  /**
   * A labelled input bound to the draft.
   *
   * :param label: The label.
   * :param path: The draft path.
   * :param options: {type, placeholder, help, rows, min, max, step, autocomplete}.
   * :return: The field.
   */
  field(label, path, options = {}) {
    const type = options.type || "text";
    const value = this.get(path);
    const props = {
      type: type === "textarea" ? null : type,
      value: value ?? "",
      placeholder: options.placeholder,
      min: options.min,
      max: options.max,
      step: options.step,
      rows: options.rows,
      autocomplete: options.autocomplete || "off",
      inputmode: options.inputmode,
      oninput: (event) => this.set(path, type === "number" ? event.target.value : event.target.value),
    };
    const input = type === "textarea" ? el("textarea", props) : el("input", props);
    if (type === "textarea") input.value = value ?? "";
    return el("label", { class: "field" }, el("span", { text: label }), input, options.help ? el("small", { text: options.help }) : null);
  }

  /**
   * A text area bound to a list, one line per item.
   *
   * :param label: The label.
   * :param path: The draft path of the list.
   * :param help: The help text.
   * :return: The field.
   */
  lines(label, path, help) {
    const area = el("textarea", { rows: 4, oninput: (event) => this.set(path, event.target.value.split("\n")) });
    area.value = (this.get(path) || []).join("\n");
    return el("label", { class: "field" }, el("span", { text: label }), area, el("small", { text: help }));
  }

  /**
   * A select bound to the draft.
   *
   * :param label: The label.
   * :param path: The draft path.
   * :param choices: [value, label] pairs.
   * :param onchange: Optional extra handler.
   * :return: The field.
   */
  select(label, path, choices, onchange) {
    const current = String(this.get(path));
    if (!choices.some(([value]) => String(value) === current)) {
      choices = [...choices, [typeof choices[0][0] === "number" ? Number(current) : current, typeof choices[0][0] === "number" ? `${current} minutes` : current]];
    }
    const select = el("select", {
      onchange: (event) => {
        const raw = event.target.value;
        this.set(path, typeof choices[0][0] === "number" ? Number(raw) : raw);
        if (onchange) onchange(raw);
      },
    }, choices.map(([value, text]) => el("option", { value: String(value), text: text, selected: String(value) === current })));
    return el("label", { class: "field" }, el("span", { text: label }), select);
  }

  /**
   * A step heading.
   *
   * :param title: The title.
   * :param hint: One line under it.
   * :return: The nodes.
   */
  heading(title, hint) {
    return [el("h3", { text: title }), el("p", { class: "hint", text: hint })];
  }

  // ------------------------------------------------------------------ step views

  /**
   * Step 1: the shop's basics.
   *
   * :return: The nodes.
   */
  renderBasics() {
    const kinds = Object.entries(KINDS).map(([key, kind]) => [key, kind.label]);
    return [
      ...this.heading("Tell us about your shop", "This is what visitors, and their AI assistants, will read."),
      this.select("What kind of business?", "category", kinds, (key) => {
        this.draft.kind = KINDS[key].kind;
        const palette = { ...KINDS[key].palettes[0] };
        delete palette.name;
        this.draft.brand = palette;
        const booking = this.draft.booking;
        for (const key of WORD_KEYS) delete booking[key];
        Object.assign(booking, KINDS[key].words || {});
        this.renderStep();
        this.changed();
      }),
      this.field("Shop name", "name", { placeholder: "Riverside Barber Co.", autocomplete: "organization" }),
      this.field("Describe it in a word or two", "kind", { placeholder: "barbershop", help: "Shown above your headline, such as \"barbershop\" or \"taco truck\"." }),
      this.field("Headline", "tagline", { placeholder: "Sharp cuts. Chattanooga style." }),
      this.field("One or two sentences about you", "intro", { type: "textarea", rows: 3 }),
      el("div", { class: "row2" }, this.field("Phone", "phone", { type: "tel", placeholder: "(423) 555-0123", inputmode: "tel" }), this.field("Email for booking requests", "email", { type: "email", placeholder: "you@yourshop.com" })),
      this.field("Street address", "address", { placeholder: "123 Main St, Chattanooga, TN" }),
      el("div", { class: "row2" }, this.field("City", "city", { placeholder: "Chattanooga, TN" }), this.select("Time zone", "timeZone", ZONES.map((zone) => [zone, zone.replace(/^.*\//, "").replace(/_/g, " ")]))),
      this.field("Parking or directions note", "addressNote", { placeholder: "Free parking out back." }),
    ];
  }

  /**
   * Step 2: weekly hours and special dates.
   *
   * :return: The nodes.
   */
  renderHours() {
    const rows = DAY_KEYS.map((day) => {
      const range = this.draft.hours[day];
      const toggle = el("label", { class: "check" }, el("input", {
        type: "checkbox",
        checked: Boolean(range),
        "aria-label": `Open on ${DAY_LABELS[day]}`,
        onchange: (event) => {
          this.draft.hours[day] = event.target.checked ? { open: "09:00", close: "17:00" } : null;
          this.renderStep();
          this.changed();
        },
      }), "Open");
      const times = range
        ? [el("input", { type: "time", value: range.open, "aria-label": `${DAY_LABELS[day]} opens`, oninput: (event) => this.set(`hours.${day}.open`, event.target.value) }),
          el("input", { type: "time", value: range.close, "aria-label": `${DAY_LABELS[day]} closes`, oninput: (event) => this.set(`hours.${day}.close`, event.target.value) })]
        : [el("span", { class: "closed", text: "Closed" })];
      return el("div", { class: "hours-row" }, el("b", { text: DAY_LABELS[day] }), toggle, ...times);
    });
    const exceptions = (this.draft.exceptions || []).map((item, index) => el("div", { class: "item" },
      el("button", { type: "button", class: "remove", "aria-label": "Remove this date", text: "×", onclick: () => { this.draft.exceptions.splice(index, 1); this.renderStep(); this.changed(); } }),
      el("div", { class: "row2" },
        this.field("Date", `exceptions.${index}.date`, { type: "date" }),
        this.field("What's happening", `exceptions.${index}.note`, { placeholder: "Christmas Day" })),
      el("label", { class: "check", style: "margin-bottom:12px" }, el("input", { type: "checkbox", checked: Boolean(item.closed), onchange: (event) => { item.closed = event.target.checked; if (!item.closed) { item.open = item.open || "09:00"; item.close = item.close || "14:00"; } this.renderStep(); this.changed(); } }), "Closed all day"),
      item.closed ? null : el("div", { class: "row2" }, this.field("Opens", `exceptions.${index}.open`, { type: "time" }), this.field("Closes", `exceptions.${index}.close`, { type: "time" }))));
    return [
      ...this.heading("When are you open?", "Assistants use these to answer \"are you open Saturday at 4?\""),
      ...rows,
      el("div", { class: "tools-row" }, el("button", {
        type: "button", class: "pill ghost small", text: "Copy Monday to weekdays",
        onclick: () => {
          for (const day of ["tue", "wed", "thu", "fri"]) this.draft.hours[day] = this.draft.hours.mon ? { ...this.draft.hours.mon } : null;
          this.renderStep();
          this.changed();
        },
      })),
      el("h3", { text: "Holidays and special days", style: "font-size:1.15rem;margin-bottom:10px" }),
      ...exceptions,
      el("button", { type: "button", class: "add", text: "+ Add a holiday or special day", onclick: () => { this.draft.exceptions.push({ date: "", closed: true, note: "" }); this.renderStep(); } }),
    ];
  }

  /**
   * Step 3: services and booking rules.
   *
   * :return: The nodes.
   */
  renderServices() {
    const items = this.draft.services.map((service, index) => el("div", { class: "item" },
      el("button", { type: "button", class: "remove", "aria-label": `Remove ${service.name || "this service"}`, text: "×", onclick: () => { this.draft.services.splice(index, 1); this.renderStep(); this.changed(); } }),
      el("div", { class: "row3" },
        this.field("Service", `services.${index}.name`, { placeholder: "Haircut" }),
        this.field("Price ($)", `services.${index}.price`, { type: "number", min: 0, step: "0.5", inputmode: "decimal" }),
        this.field("Minutes", `services.${index}.minutes`, { type: "number", min: 5, step: 5, inputmode: "numeric" })),
      this.field("Short note", `services.${index}.note`, { placeholder: "Cut, style and hot towel finish." }),
      el("label", { class: "check", style: "margin-bottom:12px" }, el("input", { type: "checkbox", checked: Boolean(service.priceFrom), onchange: (event) => this.set(`services.${index}.priceFrom`, event.target.checked) }), "Starting price (shows \"From\")")));
    return [
      ...this.heading("What do you offer?", "Prices and times come straight from here, so assistants never guess."),
      ...items,
      el("button", { type: "button", class: "add", text: "+ Add a service", onclick: () => { this.draft.services.push({ name: "", price: "", minutes: 30, note: "" }); this.renderStep(); } }),
      el("h3", { text: "Booking requests", style: "font-size:1.15rem;margin-bottom:6px" }),
      el("p", { class: "hint", text: "Visitors pick a service and time; their own email app opens with the request to you. You reply to confirm. No payments, no accounts." }),
      el("div", { class: "row2" },
        this.select("Shortest notice", "booking.minNoticeMinutes", NOTICE),
        this.field("How far ahead (days)", "booking.maxDaysAhead", { type: "number", min: 1, max: 365 })),
      this.field("Cancelling or changing", "booking.cancelNote", { placeholder: "Call at least 12 hours ahead. No fee." }),
      el("div", { class: "row2" }, this.field("Button wording", "booking.actionLabel", { placeholder: "Request a booking", help: "Such as \"Order ahead\" or \"Request a quote\"." }), this.field("Payment line", "booking.paymentNote", { placeholder: "None now. You pay at the shop." })),
    ];
  }

  /**
   * Step 4: FAQ, policies, not offered, sample questions.
   *
   * :return: The nodes.
   */
  renderQuestions() {
    const faq = this.draft.faq.map((item, index) => el("div", { class: "item" },
      el("button", { type: "button", class: "remove", "aria-label": "Remove this question", text: "×", onclick: () => { this.draft.faq.splice(index, 1); this.renderStep(); this.changed(); } }),
      this.field("Question", `faq.${index}.q`, { placeholder: "Do you take walk-ins?" }),
      this.field("Answer", `faq.${index}.a`, { placeholder: "Yes, whenever a chair is free." })));
    return [
      ...this.heading("Answer the usual questions", "Short and plain is best. Assistants quote these word for word."),
      ...faq,
      el("button", { type: "button", class: "add", text: "+ Add a question", onclick: () => { this.draft.faq.push({ q: "", a: "" }); this.renderStep(); } }),
      this.lines("Policies", "policies", "One per line, such as late arrivals or how to pay."),
      this.lines("Not offered", "notOffered", "One per line. Assistants say \"no\" to these instead of guessing."),
      this.lines("Questions to try in the test chat", "agent.sampleQueries", "Four lines: three your site can answer, and one it should politely decline."),
    ];
  }

  /**
   * Step 5: colours, fonts and photo.
   *
   * :return: The nodes.
   */
  renderLook() {
    const kind = KINDS[this.draft.category] || KINDS.other;
    const brand = this.draft.brand;
    const swatches = kind.palettes.map((palette) => {
      const active = palette.ink === brand.ink && palette.accent === brand.accent && palette.paper === brand.paper;
      return el("button", {
        type: "button", class: "swatch", "aria-pressed": String(active),
        onclick: () => { const next = { ...palette }; delete next.name; this.draft.brand = next; this.renderStep(); this.changed(); },
      }, el("i", {}, el("b", { style: `background:${palette.ink}` }), el("b", { style: `background:${palette.accent}` }), el("b", { style: `background:${palette.paper}` })), palette.name);
    });
    const color = (label, key) => el("label", { class: "field" }, el("span", { text: label }), el("input", { type: "color", value: brand[key], oninput: (event) => { this.set(`brand.${key}`, event.target.value); this.renderLookWarning(); } }));
    const fonts = FONTS.map((font) => [font, font]);
    const photo = this.draft.hero.photo;
    return [
      ...this.heading("Make it yours", "Pick a palette, or set your own colours."),
      el("div", { class: "swatches" }, swatches),
      el("div", { class: "colors" }, color("Main", "ink"), color("Highlight", "accent"), color("Background", "paper")),
      el("p", { class: "warn", id: "look-warning" }),
      el("div", { class: "row2" }, this.select("Heading font", "brand.headingFont", fonts), this.select("Text font", "brand.bodyFont", fonts)),
      el("div", { class: "field" }, el("span", { text: "Photo for the top of your page (optional)" }),
        el("div", { class: "photo" },
          photo ? el("img", { src: photo, alt: "" }) : null,
          el("label", { class: "pill ghost small" }, photo ? "Change photo" : "Choose a photo", el("input", { type: "file", accept: "image/*", hidden: true, onchange: (event) => this.pickPhoto(event.target.files[0]) })),
          photo ? el("button", { type: "button", class: "link", text: "Remove", onclick: () => { this.draft.hero.photo = null; this.renderStep(); this.changed(); } }) : null),
        el("small", { text: "Use your own photo. It's resized here and saved in the zip as img/hero.jpg." })),
      photo ? this.field("Describe the photo", "hero.alt", { placeholder: "Our shop front on Main St" }) : null,
      this.field("Footer note (optional)", "footerNote", { placeholder: "Family-run since 2015." }),
    ];
  }

  /**
   * Warn when the main colour is too light for white text in the chat.
   */
  renderLookWarning() {
    const warning = document.querySelector("#look-warning");
    if (!warning) return;
    const hex = this.draft.brand.ink.replace("#", "");
    const channel = (at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    const contrast = 1.05 / (luminance + 0.05);
    warning.textContent = contrast < 4.5 ? "Pick a darker main colour: white text sits on it in the header and the chat." : "";
  }

  /**
   * Resize a chosen photo to a JPEG and keep it in the draft.
   *
   * :param file: The chosen file.
   */
  async pickPhoto(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      const scale = Math.min(1, 1600 / image.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      this.draft.hero.photo = canvas.toDataURL("image/jpeg", 0.82);
      this.renderStep();
      this.changed();
    } catch (error) {
      alert("That file could not be read as a photo.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Step 6: the conformance panel and the download.
   *
   * :return: The nodes.
   */
  renderGet() {
    let built;
    try {
      built = this.build();
    } catch (error) {
      return [...this.heading("Almost there", "Something in the form stops the build."), el("p", { class: "warn", text: error.message })];
    }
    const paths = [...Object.keys(built.files), ...this.assets.files.generic, ...this.assets.files.runtime];
    const rows = Bundle.conformance(built, paths, this.assets.indexHtml);
    const passed = rows.filter((row) => row.ok).length;
    const size = el("p", { text: "Packing your zip…" });
    const button = el("button", { type: "button", class: "pill", text: "Download your site (.zip)", disabled: true });
    const missing = [];
    if (!built.shop.services.length) missing.push("at least one service");
    if (!built.shop.email) missing.push("an email for booking requests");
    if (!built.shop.phone) missing.push("a phone number");
    this.zip(built).then((bytes) => {
      const blob = new Blob([bytes], { type: "application/zip" });
      size.textContent = `${Object.keys(built.files).length + this.assets.files.generic.length + this.assets.files.runtime.length + (this.heroBytes() ? 1 : 0)} files, ${(blob.size / 1024).toFixed(0)} KB. Unzip it, then drop the folder on a free host.`;
      button.disabled = false;
      button.onclick = () => {
        const link = el("a", { href: URL.createObjectURL(blob), download: `${built.names.network}-site.zip` });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      };
    }).catch((error) => {
      size.textContent = `The zip could not be made: ${error.message}`;
    });
    return [
      ...this.heading("Your site is ready", `${passed} of ${rows.length} checks pass against the open agentic web spec.`),
      missing.length ? el("p", { class: "warn", text: `Before you publish, add ${missing.join(", ")}.` }) : null,
      el("div", { class: "download" }, button, size),
      el("p", { class: "concierge-note" },
        "Your shop can be asked by concierges like ",
        el("a", { href: Kit.hubUrl(), target: "_blank", rel: "noopener", text: "Ask Chattanooga" }),
        ": they ask your assistant for your hours and prices, and the visitor agrees first."),
      el("h3", { text: "Conformance", style: "font-size:1.15rem;margin-bottom:8px" }),
      el("ul", { class: "checks" }, rows.map((row) => el("li", { class: row.ok ? "" : "no" }, el("span", {}, row.label, el("small", { text: row.detail }))))),
      el("h3", { text: "Put it online", style: "font-size:1.15rem;margin-bottom:8px" }),
      el("ol", { class: "next-steps" },
        el("li", {}, "Cloudflare Pages: Workers & Pages › Create › Pages › Upload assets, drop the folder."),
        el("li", {}, "Or Netlify Drop: open app.netlify.com/drop and drop the folder."),
        el("li", {}, `Your network URL is then https://<your address>/${built.names.network}. README.txt in the zip has the details.`)),
    ];
  }
}

/**
 * The Ask Chattanooga hub's address, from the footer link, so swap-urls.mjs has one
 * place to change.
 *
 * :return: The URL.
 */
Kit.hubUrl = () => (document.getElementById("hub-link") || {}).href || "https://msk-hub.pages.dev/";

const kit = new Kit();
window.mainStreetKit = kit;
kit.start().catch((error) => {
  console.error("Main Street Kit failed to start", error);
  document.querySelector("#step-body").replaceChildren(el("p", { class: "warn", text: "The kit could not load its files. Serve the kit folder over http(s) and reload." }));
});
