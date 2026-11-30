// Ask Chattanooga: keyless demo mode. Load it before site.js.
//
// Without a key, the hub runs on the runtime's in-browser mock router, and the scripted
// ConciergeModel answers its model calls: the real directory read, the real consent
// card before each shop, the real partner networks and their real shared reads. Only
// the wording is scripted. With the visitor's own key saved in AI model settings, the
// runtime moves to the real router (llm_router.byok_router) and this script steps aside.
// Add ?live to the address to load the published manifest unchanged.
import { LlmClient } from "./runtime/llm.js";
import { ConciergeModel } from "./lib/concierge-model.js";

/**
 * Turns the hub into a keyless demo, and back.
 */
export class DemoMode {
  /**
   * The router the runtime answers in the browser.
   */
  static ROUTER = "browser://mock";

  /**
   * True when the page should load the published manifest unchanged.
   */
  static live = new URLSearchParams(location.search).has("live");

  /**
   * The scripted model every mock model call goes to.
   */
  static model = new ConciergeModel();

  /**
   * Start demo mode: serve this site's manifest with the mock router, and answer mock
   * model calls with the scripted concierge.
   */
  static start() {
    if (DemoMode.live) {
      return;
    }
    const manifestUrl = new URL("agent-manifest.json", import.meta.url).href;
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href).href;
      if (url !== manifestUrl) {
        return realFetch(input, init);
      }
      const response = await realFetch(input, init);
      const manifest = await response.json();
      manifest.llm_router = { base_url: DemoMode.ROUTER, mock: true, byok_router: manifest.llm_router.byok_router };
      manifest.deployment = { ...manifest.deployment, browser_mock: true };
      return new Response(JSON.stringify(manifest), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const realChat = LlmClient.prototype.chat;
    // Only the in-browser mock router gets scripted answers. Partner networks run here
    // on the caller's router, so their turns come here too. A real router is untouched.
    LlmClient.prototype.chat = function chat(request) {
      return this.baseUrl === DemoMode.ROUTER ? DemoMode.model.chat(request) : realChat.call(this, request);
    };
    document.documentElement.dataset.demo = "on";
  }
}

DemoMode.start();
