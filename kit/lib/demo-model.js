// Main Street Kit: the keyless test chat's scripted model. No AI.
//
// The test chat loads the shop with the runtime's own in-browser mock router
// ("browser://mock"). The kit then answers that router's model calls with this script,
// which picks the shop's real website_* tools by keywords, calls them with arguments it
// reads from the message, and writes the answer from their real results. Every tool
// call and the booking dialog are the real ones; only the wording is scripted.

/**
 * A scripted stand-in for an LLM, shaped like the runtime's LlmClient.chat().
 */
export class DemoModel {
  /**
   * Weekday names, in Date.getUTCDay() order.
   */
  static DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

  /**
   * Month names, for dates such as "Dec 24".
   */
  static MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  /**
   * Answer one model call: the next tool call, or the final answer.
   *
   * :param request: {messages, tools, onContentDelta}.
   * :return: A promise of {content, toolCalls, finishReason, usage, model}.
   */
  async chat(request) {
    const messages = request.messages || [];
    const tools = new Set((request.tools || []).map((tool) => tool.function && tool.function.name));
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
        results[message.name] = DemoModel.parse(message.content);
      }
    }
    const step = this.next(said, results, tools);
    if (step.tool) {
      return {
        content: "",
        toolCalls: [{ id: `demo_${step.tool}_${Object.keys(results).length}`, type: "function", function: { name: step.tool, arguments: JSON.stringify(step.args || {}) } }],
        finishReason: "tool_calls",
        usage: null,
        model: "main-street-kit-demo",
      };
    }
    request.onContentDelta?.(step.text);
    return { content: step.text, toolCalls: [], finishReason: "stop", usage: null, model: "main-street-kit-demo" };
  }

  /**
   * Read a tool message: a receipt as JSON, or a plain error string.
   *
   * :param content: The message content.
   * :return: The receipt, or {error}.
   */
  static parse(content) {
    try {
      return JSON.parse(content);
    } catch (error) {
      return { error: String(content) };
    }
  }

  /**
   * Decide the next step from what the visitor said and the results so far.
   *
   * :param said: The visitor's message.
   * :param results: Tool name to receipt, for this turn.
   * :param tools: The tool names on offer.
   * :return: {tool, args} or {text}.
   */
  next(said, results, tools) {
    const lower = said.toLowerCase();
    const info = results.website_get_shop_info?.result;
    const services = results.website_list_services?.result?.services;
    if (!results.website_get_shop_info && tools.has("website_get_shop_info")) {
      return { tool: "website_get_shop_info" };
    }
    if (!info) {
      return { text: "I couldn't read the shop's details just now. Please check the page itself." };
    }
    if (/\b(pay|payment|deposit|card|refund|cancel|reschedul|deliver|text me|send me a text|who('s| is) free|free right now|which (barber|stylist|person)|live availability|firm price)/.test(lower)) {
      return { text: DemoModel.decline(info, lower) };
    }
    const wantsBooking = /\b(book|appointment|reserve|schedule|i'd like|i would like|pickup|pick up)\b/.test(lower);
    const asksPrice = /\b(price|cost|how much|charge|menu|services?|offer|list)\b/.test(lower);
    if (!results.website_list_services && tools.has("website_list_services") && (wantsBooking || asksPrice || DemoModel.mentionsWord(lower))) {
      return { tool: "website_list_services" };
    }
    const service = services ? DemoModel.findService(services, lower) : null;
    const date = DemoModel.parseDate(lower, info.today.date);
    const time = DemoModel.parseTime(lower);
    if (wantsBooking) {
      const name = DemoModel.parseName(said);
      const contact = DemoModel.parseContact(said);
      const missing = [];
      if (!service) missing.push("which service");
      if (!date) missing.push("the day");
      if (!time) missing.push("the time");
      if (!name) missing.push("your name");
      if (!contact) missing.push("an email or phone number for the reply");
      if (missing.length) {
        return { text: `Happy to draft a request with ${info.name.replace(/\.$/, "")}. I still need ${DemoModel.join(missing)}. Try something like: "Book ${services && services[0] ? services[0].name : "a visit"} next Tuesday at 10 am. I'm Sam Lee, sam@example.com."` };
      }
      if (!results.website_check_open && tools.has("website_check_open")) {
        return { tool: "website_check_open", args: { date: date, time: time, serviceId: service.id } };
      }
      const open = results.website_check_open?.result;
      if (open && open.ok && !(open.openAtTime && open.serviceFits)) {
        return { text: DemoModel.describeOpen(open, info) };
      }
      if (!results.website_request_booking && tools.has("website_request_booking")) {
        return { tool: "website_request_booking", args: { serviceId: service.id, date: date, time: time, name: name, contact: contact } };
      }
      return { text: DemoModel.describeBooking(results.website_request_booking) };
    }
    if (date && tools.has("website_check_open")) {
      if (!results.website_check_open) {
        const args = { date: date };
        if (time) args.time = time;
        if (service) args.serviceId = service.id;
        return { tool: "website_check_open", args: args };
      }
      const price = service ? ` ${DemoModel.describeServices(services, service)}` : "";
      let text = DemoModel.describeOpen(results.website_check_open.result, info) + price;
      if (!tools.has("website_request_booking")) {
        // A partner site's caller gets only the shared reads: requests are made on the shop's page.
        text = text.replace("but I can draft a request for you to send.", "and requests are sent from the shop's own page.");
      }
      return { text: text };
    }
    if (services && (asksPrice || service)) {
      return { text: DemoModel.describeServices(services, service) };
    }
    if (/\b(open|close|hours|when)\b/.test(lower)) {
      return { text: DemoModel.describeHours(info) };
    }
    return { text: DemoModel.describeShop(info) };
  }

  /**
   * Say whether the message names a service-like word worth reading the list for.
   *
   * :param lower: The message in lower case.
   * :return: True for words such as "cut", "fade" or "tune".
   */
  static mentionsWord(lower) {
    return lower.split(/\W+/).some((word) => word.length > 3);
  }

  /**
   * Find the service the message names: its whole name first, then a telling word.
   *
   * :param services: The services from website_list_services.
   * :param lower: The message in lower case.
   * :return: The service, or null.
   */
  static findService(services, lower) {
    const byLength = [...services].sort((a, b) => b.name.length - a.name.length);
    for (const service of byLength) {
      if (lower.includes(service.name.toLowerCase())) {
        return service;
      }
    }
    const common = new Set(["with", "free", "full", "visit", "hour", "plate", "fixes", "care"]);
    for (const service of byLength) {
      for (const word of service.name.toLowerCase().split(/[^a-z0-9-]+/)) {
        if (word.length > 3 && !common.has(word) && new RegExp(`\\b${word.replace(/-/g, "[- ]?")}`).test(lower)) {
          return service;
        }
      }
    }
    return null;
  }

  /**
   * Work out a date from words such as "today", "tomorrow", "Saturday", "next Tuesday",
   * "Dec 24" or "2026-12-24".
   *
   * :param lower: The message in lower case.
   * :param today: Today as YYYY-MM-DD, from the shop's facts.
   * :return: YYYY-MM-DD, or null.
   */
  static parseDate(lower, today) {
    const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(lower);
    if (iso) return iso[1];
    const base = new Date(`${today}T12:00:00Z`);
    const shift = (days) => new Date(base.getTime() + days * 86400000).toISOString().slice(0, 10);
    if (/\btoday\b|\btonight\b/.test(lower)) return today;
    if (/\btomorrow\b/.test(lower)) return shift(1);
    const month = new RegExp(`\\b(${DemoModel.MONTHS.join("|")})[a-z]*\\.?\\s+(\\d{1,2})\\b`).exec(lower);
    if (month) {
      let year = base.getUTCFullYear();
      const index = DemoModel.MONTHS.indexOf(month[1]);
      const candidate = `${year}-${String(index + 1).padStart(2, "0")}-${month[2].padStart(2, "0")}`;
      if (candidate < today) year += 1;
      return `${year}-${String(index + 1).padStart(2, "0")}-${month[2].padStart(2, "0")}`;
    }
    for (let day = 0; day < 7; day += 1) {
      if (new RegExp(`\\b${DemoModel.DAYS[day]}\\b`).test(lower)) {
        let ahead = (day - base.getUTCDay() + 7) % 7;
        if (/\bnext\s+/.test(lower) && ahead === 0) ahead = 7;
        return shift(ahead);
      }
    }
    return null;
  }

  /**
   * Work out a time from words such as "4:30 pm", "10am", "noon" or "16:30".
   *
   * :param lower: The message in lower case.
   * :return: HH:MM, or null.
   */
  static parseTime(lower) {
    if (/\bnoon\b/.test(lower)) return "12:00";
    const ampm = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/.exec(lower);
    if (ampm) {
      let hour = Number(ampm[1]) % 12;
      if (ampm[3].startsWith("p")) hour += 12;
      return `${String(hour).padStart(2, "0")}:${ampm[2] || "00"}`;
    }
    const clock = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(lower);
    return clock ? `${clock[1].padStart(2, "0")}:${clock[2]}` : null;
  }

  /**
   * Find the visitor's name in "I'm Sam Lee" or "my name is Sam Lee".
   *
   * :param said: The message as typed.
   * :return: The name, or null.
   */
  static parseName(said) {
    const match = /\b(?:i'm|i am|my name is|name's|this is)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)/i.exec(said);
    return match ? match[1] : null;
  }

  /**
   * Find an email address or phone number in the message.
   *
   * :param said: The message as typed.
   * :return: The contact, or null.
   */
  static parseContact(said) {
    const email = /[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}/i.exec(said);
    if (email) return email[0].replace(/[.)]+$/, "");
    const phone = /\+?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.exec(said);
    return phone ? phone[0] : null;
  }

  /**
   * Join words as "a, b and c".
   *
   * :param items: The words.
   * :return: The text.
   */
  static join(items) {
    return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0];
  }

  /**
   * The honest "I can't do that" answer, with what the page offers instead.
   *
   * :param info: The shop's facts.
   * :param lower: The message in lower case.
   * :return: The text.
   */
  static decline(info, lower) {
    const cannot = [];
    if (/pay|deposit|card|refund|firm price/.test(lower)) cannot.push("take payments or deposits");
    if (/who('s| is) free|free right now|which (barber|stylist|person)|live availability/.test(lower)) cannot.push("see who is free right now");
    if (/cancel|reschedul/.test(lower)) cannot.push("change or cancel appointments");
    if (/deliver/.test(lower)) cannot.push("arrange delivery");
    if (/text/.test(lower)) cannot.push("send texts");
    const what = cannot.length ? DemoModel.join(cannot) : "do that";
    return `Sorry, I can't ${what} from this site. ${info.phone ? `Please call ${info.name} at **${info.phone}**.` : ""} I can tell you prices and opening hours, check whether they're open at a time, or draft a request email for you.`;
  }

  /**
   * Describe a check_open result.
   *
   * :param open: The result.
   * :param info: The shop's facts.
   * :return: The text.
   */
  static describeOpen(open, info) {
    if (!open || open.ok === false) {
      return open ? open.reason : "I couldn't check the hours.";
    }
    const note = open.note ? ` (${open.note})` : "";
    if (!open.openThatDay) {
      return `${info.name} is **closed** on ${open.day}${note}.`;
    }
    let text = `On ${open.day}${note}, ${info.name} is open **${open.hours}**.`;
    if (open.time) {
      text += open.openAtTime ? ` At ${open.timeText} they're open, until ${open.closesAt}.` : ` At ${open.timeText} they're **closed**.`;
    }
    if (open.service && open.time) {
      text += open.serviceFits ? ` A ${open.service} (${open.serviceMinutes} min) fits before closing.` : ` A ${open.service} (${open.serviceMinutes} min) would not finish before closing; the latest start is ${open.latestStartForService}.`;
    }
    return `${text} Being open doesn't mean a slot is free: I can't see free times, but I can draft a request for you to send.`;
  }

  /**
   * Describe a booking request's receipt.
   *
   * :param receipt: The receipt or error.
   * :return: The text.
   */
  static describeBooking(receipt) {
    if (!receipt) return "I couldn't draft the request.";
    if (receipt.error) return receipt.error.replace(/^Error from tool '[^']+': /, "");
    if (receipt.status === "cancelled") return "No problem: nothing was drafted.";
    if (receipt.status === "unknown") return "I'm not sure the email app opened. Please check the booking section on the page.";
    const result = receipt.result || {};
    if (result.ok === false) return result.reason;
    return `Done: ${result.service} (${result.price}) on ${result.when}. ${result.message}`;
  }

  /**
   * Describe the services, or one of them.
   *
   * :param services: The services.
   * :param service: The one asked about, or null.
   * :return: The text.
   */
  static describeServices(services, service) {
    if (service) {
      return `**${service.name}** is ${service.price} and takes about ${service.minutes} minutes.${service.note ? ` ${service.note}` : ""}`;
    }
    const rows = services.map((item) => `| ${item.name} | ${item.price} | ${item.minutes} min |`);
    return ["| Service | Price | Time |", "| --- | --- | --- |", ...rows].join("\n");
  }

  /**
   * Describe the weekly hours.
   *
   * :param info: The shop's facts.
   * :return: The text.
   */
  static describeHours(info) {
    const rows = info.weeklyHours.map((line) => `| ${line.day} | ${line.hours} |`);
    const special = info.exceptions.slice(0, 3).map((item) => `${item.day}: ${item.hours}${item.note ? ` (${item.note})` : ""}`);
    return [`Today is ${info.today.day}.`, "", "| Day | Hours |", "| --- | --- |", ...rows, special.length ? `\nSpecial dates: ${special.join("; ")}.` : ""].join("\n");
  }

  /**
   * Describe the shop in short.
   *
   * :param info: The shop's facts.
   * :return: The text.
   */
  static describeShop(info) {
    return `**${info.name}**${info.address ? `, ${info.address}` : ""}. ${info.phone ? `Phone ${info.phone}.` : ""} Ask me about prices, opening hours, whether they're open at a time, or to draft a request email.`;
  }
}
