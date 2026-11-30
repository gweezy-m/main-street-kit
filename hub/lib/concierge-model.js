// Ask Chattanooga: the keyless demo's scripted concierge. No AI.
//
// In demo mode the hub runs on the runtime's in-browser mock router ("browser://mock").
// This script answers that router's model calls. For the hub's own concierge it reads
// the real directory, calls the real partner tools one shop at a time (each behind the
// runtime's consent card), and writes the answer from the partners' real replies. A
// partner network runs in this browser on the caller's router, so its turns come here
// too and go to the kit's scripted shop model, which calls the shop's real shared reads.
import HUB from "../hub-data.json" with { type: "json" };
import { DemoModel } from "./demo-model.js";

/**
 * A scripted stand-in for an LLM, shaped like the runtime's LlmClient.chat().
 */
export class ConciergeModel {
  /**
   * The hub's data: each shop's keywords and what to ask it.
   */
  static DATA = HUB;

  /**
   * Time words without a clock time, and the time to ask about.
   */
  static PARTS_OF_DAY = [
    [/\bmorning\b/, "09:00"],
    [/\blunch\b/, "12:00"],
    [/\bafternoon\b/, "14:00"],
    [/\b(evening|dinner|tonight)\b/, "18:00"],
  ];

  /**
   * Make the model.
   */
  constructor() {
    this.shopModel = new DemoModel();
  }

  /**
   * Answer one model call: the hub's concierge, or a partner shop's turn.
   *
   * :param request: {messages, tools, onContentDelta}.
   * :return: A promise of {content, toolCalls, finishReason, usage, model}.
   */
  async chat(request) {
    const tools = new Set((request.tools || []).map((tool) => tool.function && tool.function.name));
    if (!tools.has("website_get_directory")) {
      return this.shopModel.chat(request);
    }
    const messages = request.messages || [];
    let lastUser = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user") {
        lastUser = i;
        break;
      }
    }
    const said = lastUser >= 0 ? String(messages[lastUser].content || "") : "";
    const results = {};
    for (const message of messages.slice(lastUser + 1)) {
      if (message.role === "tool") {
        results[message.name] = message.content;
      }
    }
    const step = ConciergeModel.next(said, results, tools);
    if (step.tool) {
      return {
        content: "",
        toolCalls: [{ id: `concierge_${step.tool}_${Object.keys(results).length}`, type: "function", function: { name: step.tool, arguments: JSON.stringify(step.args || {}) } }],
        finishReason: "tool_calls",
        usage: null,
        model: "ask-chattanooga-demo",
      };
    }
    request.onContentDelta?.(step.text);
    return { content: step.text, toolCalls: [], finishReason: "stop", usage: null, model: "ask-chattanooga-demo" };
  }

  /**
   * Decide the next step from what the visitor said and the results so far.
   *
   * :param said: The visitor's message.
   * :param results: Tool name to raw tool message content, for this turn.
   * :param tools: The tool names on offer.
   * :return: {tool, args} or {text}.
   */
  static next(said, results, tools) {
    if (!("website_get_directory" in results)) {
      return { tool: "website_get_directory" };
    }
    const directory = DemoModel.parse(results.website_get_directory).result;
    if (!directory) {
      return { text: "I couldn't read the list of shops just now. Please use the shop cards on this page." };
    }
    const lower = said.toLowerCase();
    if (/\b(pay|payment|deposit|card|refund|book it|book them|book for me|order for me|reserve)\b/.test(lower)) {
      return { text: ConciergeModel.decline(directory, lower) };
    }
    const shops = ConciergeModel.matchShops(directory, lower);
    if (!shops.length) {
      return { text: ConciergeModel.describeDirectory(directory) };
    }
    for (const shop of shops) {
      if (!(shop.tool in results) && tools.has(shop.tool)) {
        return { tool: shop.tool, args: { request: ConciergeModel.request(shop, lower, directory.today.date) } };
      }
    }
    if (tools.has("render_cruse") && !("render_cruse" in results)) {
      return { tool: "render_cruse", args: { presentation: ConciergeModel.summary(shops, results, said) } };
    }
    // The result card carries the whole answer: the table first, then a line per shop.
    return { text: "render_cruse" in results ? "" : ConciergeModel.compose(shops, results, said) };
  }

  /**
   * Read one partner's answer into plain facts.
   *
   * :param shop: The matched shop.
   * :param results: Tool name to raw tool message content.
   * :return: {missing} when it did not answer, else {open, service, price, minutes, note}.
   */
  static facts(shop, results) {
    const reply = ConciergeModel.reply(results[shop.tool]);
    if (!reply.text) {
      return { missing: reply.missing, declined: reply.missing.startsWith("You chose") };
    }
    const text = reply.text;
    const service = /\*\*([^*]+)\*\* is (Free|From \$\d[\d,.]*|\$\d[\d,.]*)(?: and takes about (\d+) minutes\.)?\s*([^\n]*)$/.exec(text);
    const hours = /is open \*\*(.+?)\*\*/.exec(text);
    let open = "Ask the shop";
    if (/is \*\*closed\*\* on/.test(text)) {
      open = "Closed that day";
    } else if (/they're \*\*closed\*\*/.test(text)) {
      open = hours ? `Not then (open ${hours[1]})` : "Not then";
    } else if (/would not finish before closing/.test(text)) {
      open = hours ? `Too late to fit (open ${hours[1]})` : "Too late to fit";
    } else if (hours) {
      open = `Yes, ${hours[1]}`;
    }
    return {
      open: open,
      service: service ? service[1].toLowerCase() : "",
      price: service ? service[2].replace(/^From /, "from ") : "",
      minutes: service && service[3] ? Number(service[3]) : null,
      note: service ? service[4].trim() : "",
    };
  }

  /**
   * The combined result card: the table of what each shop said, then one short line
   * per shop with its link, then the caveat.
   *
   * :param shops: The matched shops.
   * :param results: Tool name to raw tool message content.
   * :param said: The visitor's message as typed.
   * :return: A CRUSE presentation: a table and a report.
   */
  static summary(shops, results, said) {
    const rows = shops.map((shop) => {
      const facts = ConciergeModel.facts(shop, results);
      if (facts.missing) {
        return [shop.name, facts.declined ? "Not asked" : "No answer", "", ""];
      }
      return [shop.name, facts.open, facts.service, facts.price];
    });
    return {
      version: 1,
      components: [
        {
          kind: "table",
          id: "ask-chattanooga-summary",
          title: "What the shops said",
          columns: ["Shop", "Open then?", "Service", "Price"],
          rows: rows,
        },
        { kind: "report", id: "ask-chattanooga-notes", markdown: ConciergeModel.compose(shops, results, said) },
      ],
    };
  }

  /**
   * The directory's shops the message is about, in the directory's order.
   *
   * :param directory: The website_get_directory result.
   * :param lower: The message in lower case.
   * :return: The shops, each with its hub data under "data".
   */
  static matchShops(directory, lower) {
    const matched = [];
    for (const shop of directory.shops) {
      const data = ConciergeModel.DATA.shops.find((item) => toolNameOf(item.network) === shop.tool);
      if (data && data.keywords.some((word) => new RegExp(`\\b${word}`).test(lower))) {
        matched.push({ ...shop, data: data });
      }
    }
    return matched;
  }

  /**
   * Write the request for one shop: the exact day and time, the service, and the
   * question. It is built only from the date, the time and the shop's own service
   * words, never from the visitor's text, so no name, email or phone number can get in.
   *
   * :param shop: The matched shop.
   * :param lower: The message in lower case.
   * :param today: Today as YYYY-MM-DD.
   * :return: The request, under 140 characters.
   */
  static request(shop, lower, today) {
    const ask = shop.data.asks.find((item) => item.match.some((word) => lower.includes(word))) || shop.data.asks.at(-1);
    const date = DemoModel.parseDate(lower, today);
    let time = DemoModel.parseTime(lower);
    if (!time) {
      for (const [pattern, clock] of ConciergeModel.PARTS_OF_DAY) {
        if (pattern.test(lower)) {
          time = clock;
          break;
        }
      }
    }
    let text;
    if (date) {
      const when = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
      text = `On ${when}${time ? ` at ${ConciergeModel.clock(time)}` : ""}: are you open, and what does ${ask.item} cost?`;
    } else {
      text = `What does ${ask.item} cost, and what are your opening hours this week?`;
    }
    return text.slice(0, 140);
  }

  /**
   * Write a 24-hour time as "9 am" or "4:30 pm".
   *
   * :param time: HH:MM.
   * :return: The time.
   */
  static clock(time) {
    const [hour, minute] = time.split(":").map(Number);
    const suffix = hour >= 12 ? "pm" : "am";
    const twelve = hour % 12 || 12;
    return minute ? `${twelve}:${String(minute).padStart(2, "0")} ${suffix}` : `${twelve} ${suffix}`;
  }

  /**
   * Read a partner tool's reply: its text, or why it did not answer.
   *
   * :param content: The tool message content.
   * :return: {text} or {missing: reason}.
   */
  static reply(content) {
    if (content === undefined) {
      return { missing: "I could not ask them this time." };
    }
    const raw = String(content);
    let text = raw;
    try {
      const parsed = JSON.parse(raw);
      text = parsed && typeof parsed.text === "string" ? parsed.text : typeof parsed === "string" ? parsed : "";
    } catch (error) {
      text = raw;
    }
    if (!text.trim()) {
      return { missing: "Their assistant gave no answer." };
    }
    if (text.startsWith("The user declined")) {
      return { missing: "You chose not to contact them, so I did not ask." };
    }
    if (text.startsWith("Skipped") || text.startsWith("Error from")) {
      return { missing: `Their assistant did not answer (${text.slice(0, 120)}).` };
    }
    return { text: text };
  }

  /**
   * Write the notes under the table: one short line per shop with its link (no hours:
   * the table has them), then one caveat line.
   *
   * :param shops: The matched shops.
   * :param results: Tool name to raw tool message content.
   * :param said: The visitor's message as typed.
   * :return: The Markdown.
   */
  static compose(shops, results, said) {
    const lines = [];
    let answered = 0;
    for (const shop of shops) {
      const facts = ConciergeModel.facts(shop, results);
      const link = `[Visit ${shop.name}](${shop.link})`;
      if (facts.missing) {
        lines.push(`- **${shop.name}**: ${facts.missing.charAt(0).toLowerCase()}${facts.missing.slice(1)} ${link}`);
        continue;
      }
      answered += 1;
      const what = facts.service
        ? `${facts.service}, ${facts.price}${facts.minutes ? `, about ${facts.minutes} min` : ""}.`
        : "answered, but named no price.";
      lines.push(`- **${shop.name}**: ${what}${facts.note ? ` ${facts.note}` : ""} ${link}`);
    }
    const close = answered
      ? "Open doesn't mean a slot is free: no shop shares live availability, so book or order on the shop's own page."
      : "I didn't get any answers this time. Each shop's page has its hours and prices.";
    const personal = DemoModel.parseContact(said) || DemoModel.parseName(said)
      ? " I left your name and contact details out of every request."
      : "";
    return `${lines.join("\n")}\n\n${close}${personal}`;
  }

  /**
   * Say what the hub cannot do, and what it can.
   *
   * :param directory: The directory.
   * :param lower: The message in lower case.
   * :return: The text.
   */
  static decline(directory, lower) {
    const names = directory.shops.map((shop) => `[${shop.name}](${shop.link})`).join(", ");
    return `Sorry, I can't take payments or book anything for you, and neither can the shops from here. I can ask ${directory.shops.map((shop) => shop.name).join(", ")} whether they're open at a time and what things cost. To book or order, use the shop's own page: ${names}.`;
  }

  /**
   * Describe the directory when the message names no kind of shop.
   *
   * :param directory: The directory.
   * :return: The text.
   */
  static describeDirectory(directory) {
    const rows = directory.shops.map((shop) => `- **${shop.name}** (${shop.kind}): ${shop.about} [Visit](${shop.link})`);
    return [`Today is ${directory.today.day}. I can ask these ${directory.city} shops about their hours and prices:`, "", ...rows, "", "Try: \"I need a haircut Saturday morning and my yard mowed. Who's open and what will it cost?\""].join("\n");
  }
}

/**
 * The tool name the runtime gives a partner network URL: the last part of its path.
 *
 * :param url: The network URL.
 * :return: The tool name.
 */
function toolNameOf(url) {
  return new URL(url).pathname.split("/").filter(Boolean).pop();
}
