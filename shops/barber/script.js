// Main Street Kit: the generic shop page. It renders the whole page from shop-data.json
// and exports App, whose page object (App.page) has the state readers and operations that
// the page's own form, site-actions.js and site.js share. Nothing in this file is about
// one shop: every fact comes from shop-data.json.
//
// The static functions take the shop data as an argument and touch no page, so the
// bridge frame (bridge/bridge-actions.js) can run the same rules with no page.
import SHOP from "./shop-data.json" with { type: "json" };

/**
 * The shop page: pure rules over the shop data, plus one page object that renders it.
 */
export class App {
  /**
   * Main Street Kit's live preview, or null on a normal visit. See previewSource().
   */
  static PREVIEW = App.previewSource();

  /**
   * The shop's data, as shop-data.json holds it (or as the kit's preview offers it).
   */
  static DATA = App.PREVIEW ? App.PREVIEW.shop : SHOP;

  /**
   * Main Street Kit shows this page in a frame while the owner fills in the form. Only
   * then, when the address has ?msk=<mode> and the parent page is on this same origin and
   * offers files for that mode, the page uses the offered shop data, and its own fetch()
   * serves the offered files (the manifest and network) from this page's folder. Any
   * other visit, including another site framing this page, gets null and the real files.
   *
   * :return: {shop, photo} or null.
   */
  static previewSource() {
    try {
      if (typeof window === "undefined" || window.parent === window || window.parent.location.origin !== window.location.origin) {
        return null;
      }
      const mode = new URLSearchParams(window.location.search).get("msk");
      const offer = window.parent.mainStreetKitPreview;
      const files = offer && mode && Object.hasOwn(offer, mode) ? offer[mode] : null;
      if (!files || typeof files["shop-data.json"] !== "string") {
        return null;
      }
      const base = new URL("./", import.meta.url).href;
      const realFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const target = typeof input === "string" || input instanceof URL ? input : input.url;
        const url = new URL(target, window.location.href).href.split(/[?#]/)[0];
        const path = url.startsWith(base) ? url.slice(base.length) : null;
        if (path !== null && Object.hasOwn(files, path)) {
          return Promise.resolve(new Response(files[path], { headers: { "Content-Type": "application/json; charset=utf-8" } }));
        }
        return realFetch(input, init);
      };
      return {
        shop: JSON.parse(files["shop-data.json"]),
        photo: typeof offer.photo === "string" && offer.photo.startsWith("blob:") ? offer.photo : null,
      };
    } catch (error) {
      // A cross-origin parent throws on location.origin: not the kit, so no preview.
      return null;
    }
  }

  /**
   * Weekday keys in shop-data.json "hours", in Date.getUTCDay() order.
   */
  static DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

  /**
   * Weekday names, in the same order.
   */
  static DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /**
   * Short month names for readable dates.
   */
  static MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /**
   * A date as the actions take it, such as 2026-12-01.
   */
  static DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  /**
   * A time on a 24-hour clock, such as 09:30 or 18:45.
   */
  static TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

  /**
   * How many days ahead get_shop_info lists with their hours.
   */
  static UPCOMING_DAYS = 14;

  /**
   * The one page object, made at startup. Null when there is no page, as in the bridge.
   */
  static page = null;

  /**
   * Tests pin the clock here with a Date. Null uses the real clock. A test can also set
   * globalThis.SHOP_TEST_NOW to an ISO time before this file loads, so the page renders
   * on that clock from the start.
   */
  static fixedNow = typeof globalThis.SHOP_TEST_NOW === "string" ? new Date(globalThis.SHOP_TEST_NOW) : null;

  /**
   * Make the page object over the shop data and keep the page elements it updates.
   *
   * :param shop: The shop data.
   */
  constructor(shop) {
    this.shop = shop;
    this.lastRequest = null;
    this.form = document.querySelector("#booking-form");
    this.serviceField = document.querySelector("#booking-service");
    this.dateField = document.querySelector("#booking-date");
    this.timeField = document.querySelector("#booking-time");
    this.nameField = document.querySelector("#booking-name");
    this.contactField = document.querySelector("#booking-contact");
    this.noteField = document.querySelector("#booking-note");
    this.errorLine = document.querySelector("#booking-error");
    this.hoursHint = document.querySelector("#booking-hours-hint");
    this.receipt = document.querySelector("#booking-receipt");
  }

  // ---------------------------------------------------------------- pure rules

  /**
   * Return the shop's current date and time in its own time zone.
   *
   * :param shop: The shop data, for its timeZone.
   * :return: {date: "YYYY-MM-DD", time: "HH:MM"}.
   */
  static now(shop) {
    const instant = App.fixedNow || new Date();
    const options = {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    };
    if (shop.timeZone) {
      options.timeZone = shop.timeZone;
    }
    const parts = {};
    for (const part of new Intl.DateTimeFormat("en-US", options).formatToParts(instant)) {
      parts[part.type] = part.value;
    }
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      time: `${parts.hour}:${parts.minute}`,
    };
  }

  /**
   * Make a refusal in the shape every operation returns.
   *
   * :param reason: What the visitor should know or fix.
   * :param field: The argument the reason is about, or undefined.
   * :return: {ok: false, reason, field}.
   */
  static refusal(reason, field) {
    const result = {
      ok: false,
      reason: reason,
    };
    if (field) {
      result.field = field;
    }
    return result;
  }

  /**
   * Turn a service name into an id, such as "Cut + Beard" into "cut-beard".
   *
   * :param name: The service name.
   * :return: The id.
   */
  static slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "service";
  }

  /**
   * Format a price in dollars as the page shows it, such as "$30" or "$12.50".
   *
   * :param amount: The price in dollars.
   * :return: The price text.
   */
  static money(amount) {
    const cents = Math.round(Number(amount) * 100);
    if (cents === 0) {
      return "Free";
    }
    return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
  }

  /**
   * List the services with ids, readable prices and lengths.
   *
   * :param shop: The shop data.
   * :return: A list of plain service objects.
   */
  static services(shop) {
    const list = [];
    const seen = new Set();
    for (const service of shop.services || []) {
      let id = service.id || App.slug(service.name);
      while (seen.has(id)) {
        id = `${id}-2`;
      }
      seen.add(id);
      list.push({
        id: id,
        name: service.name,
        // "priceFrom": true marks a starting price, such as "From $85" for a repair.
        price: `${service.priceFrom ? "From " : ""}${App.money(service.price)}`,
        priceCents: Math.round(Number(service.price) * 100),
        minutes: service.minutes,
        length: `${service.minutes} min`,
        note: service.note || "",
      });
    }
    return list;
  }

  /**
   * Find a service by id.
   *
   * :param shop: The shop data.
   * :param id: The service id.
   * :return: The service, or null.
   */
  static findService(shop, id) {
    for (const service of App.services(shop)) {
      if (service.id === id) {
        return service;
      }
    }
    return null;
  }

  /**
   * Turn "HH:MM" into minutes after midnight.
   *
   * :param time: The time text, already checked against App.TIME.
   * :return: The minutes.
   */
  static minutes(time) {
    const match = App.TIME.exec(time);
    return Number(match[1]) * 60 + Number(match[2]);
  }

  /**
   * Turn minutes after midnight into a 12-hour time, such as "6:15 PM".
   *
   * :param total: Minutes after midnight (0 to 1440).
   * :return: The readable time.
   */
  static clock(total) {
    const hours = Math.floor(total / 60) % 24;
    const mins = total % 60;
    const suffix = hours < 12 ? "AM" : "PM";
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour12}:${String(mins).padStart(2, "0")} ${suffix}`;
  }

  /**
   * Turn minutes after midnight into "HH:MM".
   *
   * :param total: Minutes after midnight.
   * :return: The 24-hour time.
   */
  static hhmm(total) {
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  /**
   * Parse a calendar date, refusing ones that do not exist, such as 2026-02-30.
   *
   * :param text: The date text.
   * :return: {date, weekday (0-6), day: "Tue, Dec 1, 2026"}, or null.
   */
  static parseDate(text) {
    const match = App.DATE.exec(String(text));
    if (!match) {
      return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const value = new Date(Date.UTC(year, month - 1, day));
    if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) {
      return null;
    }
    const weekday = value.getUTCDay();
    return {
      date: text,
      weekday: weekday,
      day: `${App.DAY_NAMES[weekday].slice(0, 3)}, ${App.MONTHS[month - 1]} ${day}, ${year}`,
    };
  }

  /**
   * Add days to a date.
   *
   * :param date: "YYYY-MM-DD".
   * :param days: How many days to add.
   * :return: The new "YYYY-MM-DD".
   */
  static addDays(date, days) {
    const match = App.DATE.exec(date);
    const value = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
    return value.toISOString().slice(0, 10);
  }

  /**
   * Count the days from one date to another.
   *
   * :param from: "YYYY-MM-DD".
   * :param to: "YYYY-MM-DD".
   * :return: The whole days between them, negative when "to" is earlier.
   */
  static daysBetween(from, to) {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
  }

  /**
   * Work out the hours on one date: the weekday's hours, unless an exception replaces them.
   *
   * :param shop: The shop data.
   * :param parsed: A date from parseDate().
   * :return: {open, opens, closes (minutes), hours (readable), note}.
   */
  static hoursOn(shop, parsed) {
    let range = (shop.hours || {})[App.DAYS[parsed.weekday]] || null;
    let note = "";
    for (const exception of shop.exceptions || []) {
      if (exception.date === parsed.date) {
        range = exception.closed ? null : {
          open: exception.open,
          close: exception.close,
        };
        note = exception.note || "";
      }
    }
    if (!range) {
      return {
        open: false,
        opens: null,
        closes: null,
        hours: "Closed",
        note: note,
      };
    }
    const opens = App.minutes(range.open);
    const closes = App.minutes(range.close);
    return {
      open: true,
      opens: opens,
      closes: closes,
      hours: `${App.clock(opens)} – ${App.clock(closes)}`,
      note: note,
    };
  }

  /**
   * The weekly hours, one line per weekday from Monday.
   *
   * :param shop: The shop data.
   * :return: A list of {day, hours, open, close}.
   */
  static weeklyHours(shop) {
    const lines = [];
    for (const index of [1, 2, 3, 4, 5, 6, 0]) {
      const range = (shop.hours || {})[App.DAYS[index]] || null;
      lines.push({
        day: App.DAY_NAMES[index],
        hours: range ? `${App.clock(App.minutes(range.open))} – ${App.clock(App.minutes(range.close))}` : "Closed",
        open: range ? range.open : null,
        close: range ? range.close : null,
      });
    }
    return lines;
  }

  /**
   * The exceptions from today on, with readable dates and hours.
   *
   * :param shop: The shop data.
   * :param today: "YYYY-MM-DD".
   * :return: A list of {date, day, hours, note}.
   */
  static upcomingExceptions(shop, today) {
    const list = [];
    const sorted = [...(shop.exceptions || [])].sort((a, b) => a.date.localeCompare(b.date));
    for (const exception of sorted) {
      const parsed = App.parseDate(exception.date);
      if (!parsed || exception.date < today) {
        continue;
      }
      const hours = App.hoursOn(shop, parsed);
      list.push({
        date: parsed.date,
        day: parsed.day,
        hours: hours.hours,
        note: hours.note,
      });
    }
    return list;
  }

  /**
   * The shop's public facts: contact, hours, today, the coming days, policies, FAQ and
   * what it does not offer. Plain data, the same on the page and in the bridge.
   *
   * :param shop: The shop data.
   * :param now: The shop's current {date, time}.
   * :return: The facts.
   */
  static shopInfo(shop, now) {
    const today = App.parseDate(now.date);
    const upcoming = [];
    for (let offset = 0; offset < App.UPCOMING_DAYS; offset += 1) {
      const parsed = App.parseDate(App.addDays(now.date, offset));
      const hours = App.hoursOn(shop, parsed);
      upcoming.push({
        date: parsed.date,
        day: parsed.day,
        hours: hours.hours,
        note: hours.note,
      });
    }
    const booking = shop.booking || {};
    return {
      name: shop.name,
      kind: shop.kind || "",
      tagline: shop.tagline || "",
      address: shop.address || "",
      addressNote: shop.addressNote || "",
      city: shop.city || "",
      phone: shop.phone || "",
      phoneLink: shop.phone ? `tel:${App.dialable(shop.phone)}` : "",
      email: shop.email || "",
      directions: shop.address ? App.directionsLink(shop.address) : "",
      today: {
        date: today.date,
        day: today.day,
        time: now.time,
        timeText: App.clock(App.minutes(now.time)),
        timeZone: shop.timeZone || "the visitor's own",
      },
      weeklyHours: App.weeklyHours(shop),
      exceptions: App.upcomingExceptions(shop, now.date),
      nextDays: upcoming,
      booking: {
        method: App.bookingOpen(shop) ? "Request by email: the visitor's own email app opens with the request, the visitor sends it, and the shop replies to confirm. Not a confirmed appointment until then." : "No online booking requests. Call the shop.",
        maxDaysAhead: booking.maxDaysAhead || 60,
        minNoticeMinutes: booking.minNoticeMinutes || 0,
        cancelNote: booking.cancelNote || "",
      },
      policies: [...(shop.policies || [])],
      faq: (shop.faq || []).map((item) => ({ question: item.q, answer: item.a })),
      notOffered: [...(shop.notOffered || [])],
    };
  }

  /**
   * When the shop next opens after now, within the coming two weeks.
   *
   * :param shop: The shop data.
   * :param now: The shop's current {date, time}.
   * :return: Text such as "today 9:00 AM" or "Mon 9:00 AM", or "" when none is found.
   */
  static nextOpening(shop, now) {
    for (let offset = 0; offset < App.UPCOMING_DAYS; offset += 1) {
      const parsed = App.parseDate(App.addDays(now.date, offset));
      const hours = App.hoursOn(shop, parsed);
      if (!hours.open || (offset === 0 && hours.opens <= App.minutes(now.time))) {
        continue;
      }
      const day = offset === 0 ? "today" : offset === 1 ? "tomorrow" : App.DAY_NAMES[parsed.weekday].slice(0, 3);
      return `${day} ${App.clock(hours.opens)}`;
    }
    return "";
  }

  /**
   * Keep the digits and a leading plus of a phone number, for a tel: link.
   *
   * :param phone: The phone number as shown.
   * :return: The dialable number.
   */
  static dialable(phone) {
    const text = String(phone).trim();
    return (text.startsWith("+") ? "+" : "") + text.replace(/\D/g, "");
  }

  /**
   * A map search link for an address.
   *
   * :param address: The address.
   * :return: The link.
   */
  static directionsLink(address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  }

  /**
   * Say whether the shop takes booking requests by email.
   *
   * :param shop: The shop data.
   * :return: True when booking.method is "email" and the shop has an email address.
   */
  static bookingOpen(shop) {
    return Boolean(shop.booking && shop.booking.method === "email" && shop.email);
  }

  /**
   * The words the page and its dialog use for a request, which fit the kind of shop.
   * Each comes from shop-data.json "booking" when set, such as "Order ahead" for a food
   * truck or "Request a quote" for a lawn crew, and falls back to booking words.
   *
   * :param shop: The shop data.
   * :return: {noun, action, nav, intro, item, submit, payment}.
   */
  static words(shop) {
    const booking = shop.booking || {};
    const pick = (key, fallback) => (typeof booking[key] === "string" && booking[key].trim() ? booking[key].trim() : fallback);
    return {
      noun: pick("requestNoun", "booking"),
      action: pick("actionLabel", "Request a booking"),
      nav: pick("navLabel", "Book"),
      intro: pick("intro", "Pick a service and a time. Your own email app opens with the request, ready to send. We reply to confirm."),
      item: pick("itemLabel", "Service"),
      submit: pick("submitLabel", "Draft my request email"),
      payment: pick("paymentNote", "None now. You pay at the shop."),
    };
  }

  /**
   * Check whether the shop is open on a date, and at a time if given. With a service, also
   * say whether it would finish by closing time. Changes nothing.
   *
   * :param shop: The shop data.
   * :param args: {date, time?, serviceId?}.
   * :param now: The shop's current {date, time}.
   * :return: The answer, or a refusal for a bad date, time or service.
   */
  static checkOpen(shop, args, now) {
    const parsed = App.parseDate(args.date);
    if (!parsed) {
      return App.refusal("Give the date as YYYY-MM-DD, such as 2026-12-01, and a date that exists.", "date");
    }
    let service = null;
    if (args.serviceId !== undefined) {
      service = App.findService(shop, args.serviceId);
      if (!service) {
        return App.refusal("We don't offer that service. Pick one from the services list.", "serviceId");
      }
    }
    if (args.time !== undefined && !App.TIME.test(String(args.time))) {
      return App.refusal("Give the time as HH:MM on a 24-hour clock, such as 16:30.", "time");
    }
    const hours = App.hoursOn(shop, parsed);
    const result = {
      ok: true,
      date: parsed.date,
      day: parsed.day,
      openThatDay: hours.open,
      hours: hours.hours,
      note: hours.note,
      past: parsed.date < now.date,
    };
    if (args.time !== undefined) {
      const at = App.minutes(args.time);
      const openAtTime = hours.open && at >= hours.opens && at < hours.closes;
      result.time = args.time;
      result.timeText = App.clock(at);
      result.openAtTime = openAtTime;
      result.past = parsed.date < now.date || (parsed.date === now.date && at < App.minutes(now.time));
      if (openAtTime) {
        result.minutesBeforeClosing = hours.closes - at;
        result.closesAt = App.clock(hours.closes);
      }
      if (service) {
        result.service = service.name;
        result.serviceMinutes = service.minutes;
        result.serviceFits = openAtTime && at + service.minutes <= hours.closes;
        if (hours.open) {
          result.latestStartForService = hours.closes - service.minutes >= hours.opens ? App.clock(hours.closes - service.minutes) : "none";
        }
      }
    } else if (service && hours.open) {
      result.service = service.name;
      result.serviceMinutes = service.minutes;
      result.latestStartForService = hours.closes - service.minutes >= hours.opens ? App.clock(hours.closes - service.minutes) : "none";
    }
    return result;
  }

  /**
   * Check a contact the visitor gave: an email address, or a phone number with 10 to 15
   * digits.
   *
   * :param contact: The trimmed contact text.
   * :return: "email", "phone", or null when it is neither.
   */
  static contactKind(contact) {
    if (contact.includes("@")) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? "email" : null;
    }
    const digits = contact.replace(/\D/g, "").length;
    return /^\+?[\d\s().-]+$/.test(contact) && digits >= 10 && digits <= 15 ? "phone" : null;
  }

  /**
   * The whole read-only check of a booking request. request_booking and the dialog in
   * site.js both call it first. Changes nothing.
   *
   * :param shop: The shop data.
   * :param args: {serviceId, date, time, name, contact, note?}.
   * :param now: The shop's current {date, time}.
   * :return: A refusal, or {ok: true, ...the request, with the email it would draft}.
   */
  static checkBooking(shop, args, now) {
    if (!App.bookingOpen(shop)) {
      return App.refusal(`${shop.name} does not take booking requests online. Please call${shop.phone ? ` ${shop.phone}` : ""}.`);
    }
    const service = App.findService(shop, args.serviceId);
    if (!service) {
      return App.refusal("We don't offer that service. Pick one from the services list.", "serviceId");
    }
    const parsed = App.parseDate(args.date);
    if (!parsed) {
      return App.refusal("Give the date as YYYY-MM-DD, such as 2026-12-01, and a date that exists.", "date");
    }
    if (parsed.date < now.date) {
      return App.refusal(`${parsed.day} has passed. Pick a date from today on.`, "date");
    }
    const maxDays = (shop.booking && shop.booking.maxDaysAhead) || 60;
    if (App.daysBetween(now.date, parsed.date) > maxDays) {
      return App.refusal(`We take requests up to ${maxDays} days ahead, until ${App.parseDate(App.addDays(now.date, maxDays)).day}.`, "date");
    }
    const hours = App.hoursOn(shop, parsed);
    if (!hours.open) {
      return App.refusal(`We're closed on ${parsed.day}${hours.note ? ` (${hours.note})` : ""}. Pick another day.`, "date");
    }
    if (!App.TIME.test(String(args.time))) {
      return App.refusal("Give the time as HH:MM on a 24-hour clock, such as 16:30.", "time");
    }
    const start = App.minutes(args.time);
    const end = start + service.minutes;
    if (start < hours.opens || end > hours.closes) {
      const latest = hours.closes - service.minutes;
      const window = latest >= hours.opens ? ` Pick a start between ${App.clock(hours.opens)} and ${App.clock(latest)}.` : "";
      return App.refusal(`On ${parsed.day} we're open ${hours.hours}, and a ${service.name} (${service.length}) must finish by closing.${window}`, "time");
    }
    const notice = (shop.booking && shop.booking.minNoticeMinutes) || 0;
    if (parsed.date === now.date && start < App.minutes(now.time) + notice) {
      return App.refusal(notice ? `Requests for today need at least ${notice} minutes' notice. Pick a later time, or call us.` : "That time has passed. Pick a later time.", "time");
    }
    const name = String(args.name || "").trim();
    if (!name) {
      return App.refusal("Please give your name.", "name");
    }
    const contact = String(args.contact || "").trim();
    const kind = App.contactKind(contact);
    if (!kind) {
      return App.refusal("Give an email address, or a phone number with 10 to 15 digits, so the shop can reply.", "contact");
    }
    const note = String(args.note || "").trim();
    const request = {
      ok: true,
      serviceId: service.id,
      service: service.name,
      price: service.price,
      minutes: service.minutes,
      date: parsed.date,
      day: parsed.day,
      time: args.time,
      timeText: App.clock(start),
      endText: App.clock(end),
      name: name,
      contact: contact,
      contactKind: kind,
      note: note,
      to: shop.email,
      cancelNote: (shop.booking && shop.booking.cancelNote) || "",
    };
    const noun = App.words(shop).noun;
    request.subject = `${noun.charAt(0).toUpperCase()}${noun.slice(1)} request: ${service.name} on ${parsed.day} at ${request.timeText}`;
    request.body = App.emailBody(shop, request);
    request.mailto = `mailto:${encodeURIComponent(shop.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(request.subject)}&body=${encodeURIComponent(request.body)}`;
    return request;
  }

  /**
   * Write the email body of a booking request.
   *
   * :param shop: The shop data.
   * :param request: The checked request.
   * :return: The body text.
   */
  static emailBody(shop, request) {
    const noun = App.words(shop).noun;
    const leads = { booking: "I'd like to book:", order: "I'd like to order ahead:", quote: "I'd like a quote for:", visit: "I'd like a visit for:" };
    const lines = [
      `Hello ${shop.name},`,
      "",
      leads[noun] || `I'd like to request a ${noun}:`,
      `${noun === "order" ? "Item" : "Service"}: ${request.service} (${request.price}, ${request.minutes} min)`,
      `When: ${request.day} at ${request.timeText}`,
      `Name: ${request.name}`,
      `Reply to: ${request.contact}`,
    ];
    if (request.note) {
      lines.push(`Note: ${request.note}`);
    }
    lines.push("", "Please reply to confirm. Thank you!");
    return lines.join("\n");
  }

  /**
   * Open the visitor's own email app with a drafted message. Tests replace this.
   *
   * :param url: The mailto: link.
   */
  static openEmail(url) {
    if (typeof window !== "undefined" && window.location) {
      window.location.href = url;
    }
  }

  // ---------------------------------------------------------------- page object

  /**
   * The shop's current date and time.
   *
   * :return: {date, time}.
   */
  now() {
    return App.now(this.shop);
  }

  /**
   * The service ids, for the actions' enums.
   *
   * :return: A list of ids.
   */
  serviceIds() {
    return App.services(this.shop).map((service) => service.id);
  }

  /**
   * The state reader for get_shop_info: the shop's facts, and the request drafted in this
   * tab, if any. A copy, never a live object.
   *
   * :return: Plain JSON data.
   */
  getState() {
    const state = App.shopInfo(this.shop, this.now());
    state.draftedRequest = this.lastRequest ? JSON.parse(JSON.stringify(this.lastRequest)) : null;
    return state;
  }

  /**
   * The state reader for list_services.
   *
   * :return: {services}.
   */
  listServices() {
    return {
      currency: "USD",
      services: App.services(this.shop),
    };
  }

  /**
   * Check whether the shop is open. Changes nothing.
   *
   * :param args: {date, time?, serviceId?}.
   * :return: The answer or a refusal.
   */
  checkOpen(args) {
    return App.checkOpen(this.shop, args, this.now());
  }

  /**
   * The read-only check that request_booking runs first.
   *
   * :param args: The booking arguments.
   * :return: The checked request or a refusal.
   */
  checkBooking(args) {
    return App.checkBooking(this.shop, args, this.now());
  }

  /**
   * Draft a booking request: check it, show it in the booking section, and open the
   * visitor's email app with it. Nothing is sent until the visitor sends that email.
   *
   * :param args: {serviceId, date, time, name, contact, note?}.
   * :return: The receipt, or a refusal that changed nothing.
   */
  requestBooking(args) {
    const check = this.checkBooking(args);
    if (!check.ok) {
      return check;
    }
    this.clearError();
    this.lastRequest = {
      service: check.service,
      price: check.price,
      day: check.day,
      date: check.date,
      time: check.time,
      timeText: check.timeText,
      name: check.name,
      contact: check.contact,
      note: check.note,
      to: check.to,
    };
    this.renderReceipt(check);
    App.openEmail(check.mailto);
    return {
      ok: true,
      status: "drafted",
      confirmed: false,
      message: `Your email app should now show this request to ${check.to}, ready to send. It is not ${App.words(this.shop).noun === "booking" ? "booked" : "confirmed"} until you send it and the shop replies. If your email app did not open, use "Open the email" on this page, or call${this.shop.phone ? ` ${this.shop.phone}` : " the shop"}.`,
      service: check.service,
      price: check.price,
      when: `${check.day} at ${check.timeText}`,
      name: check.name,
      replyTo: check.contact,
      to: check.to,
      subject: check.subject,
    };
  }

  // ---------------------------------------------------------------- rendering

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: Its text, or "".
   * :param className: Its class, or undefined.
   * :return: The element.
   */
  static element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Render the whole page from the data and wire the booking form.
   */
  start() {
    this.applyBrand();
    this.renderIdentity();
    this.renderServices();
    this.renderHours();
    this.renderInfoLists();
    this.renderBookingForm();
    this.form.addEventListener("submit", this.onSubmit.bind(this));
    this.dateField.addEventListener("change", this.renderHoursHint.bind(this));
    for (const field of [this.serviceField, this.dateField, this.timeField, this.nameField, this.contactField, this.noteField]) {
      field.addEventListener("input", this.clearFieldMessage.bind(this, field));
    }
  }

  /**
   * Set the brand colours, fonts and hero photo. Skips what the page has no place for,
   * such as the document head in tests.
   */
  applyBrand() {
    const brand = this.shop.brand || {};
    const root = document.documentElement;
    if (root && root.style && root.style.setProperty) {
      for (const [key, variable] of [["ink", "--ink"], ["paper", "--paper"], ["accent", "--accent"], ["muted", "--muted"], ["card", "--card"]]) {
        if (/^#[0-9a-f]{3,8}$/i.test(brand[key] || "")) {
          root.style.setProperty(variable, brand[key]);
        }
      }
      if (brand.headingFont) {
        root.style.setProperty("--font-heading", `"${brand.headingFont}", system-ui, sans-serif`);
      }
      if (brand.bodyFont) {
        root.style.setProperty("--font-body", `"${brand.bodyFont}", system-ui, sans-serif`);
      }
    }
    const families = [brand.headingFont, brand.bodyFont].filter((font) => /^[A-Za-z0-9 ]{2,40}$/.test(font || ""));
    if (families.length && document.head) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?${families.map((font) => `family=${font.replace(/ /g, "+")}:wght@400;600;700`).join("&")}&display=swap`;
      document.head.append(link);
    }
    const hero = document.querySelector("#hero");
    let photo = this.shop.hero && this.shop.hero.photo;
    if (photo && App.PREVIEW && App.PREVIEW.photo) {
      // The kit's preview: the photo is still in the owner's browser, not in img/.
      photo = App.PREVIEW.photo;
    }
    if (photo && (/^[\w./-]+$/.test(photo) || photo === (App.PREVIEW && App.PREVIEW.photo))) {
      hero.style.backgroundImage = `linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,.6)), url("${photo}")`;
      hero.setAttribute("role", "img");
      hero.setAttribute("aria-label", this.shop.hero.alt || "");
    }
  }

  /**
   * Render the name, tagline, contact links and footer.
   */
  renderIdentity() {
    const shop = this.shop;
    const say = App.words(shop);
    document.querySelector("#nav-book").textContent = say.nav;
    document.querySelector("#hero-book").textContent = say.action;
    document.querySelector("#book-heading").textContent = say.action;
    document.querySelector("#booking-intro").textContent = say.intro;
    document.querySelector("#booking-service-label").textContent = say.item;
    document.querySelector("#booking-submit").textContent = say.submit;
    document.querySelector("#receipt-heading").textContent = `${say.noun.charAt(0).toUpperCase()}${say.noun.slice(1)} request drafted, not yet confirmed`;
    document.title = shop.city ? `${shop.name} · ${shop.city}` : shop.name;
    const words = shop.name.split(" ");
    const brand = document.querySelector("#brand-name");
    brand.replaceChildren(words[0], words.length > 1 ? App.element("span", ` ${words.slice(1).join(" ")}`) : "");
    document.querySelector("#hero-eyebrow").textContent = [shop.kind, shop.city].filter(Boolean).join(" · ");
    document.querySelector("#hero-title").textContent = shop.tagline || shop.name;
    document.querySelector("#hero-intro").textContent = shop.intro || "";
    const call = document.querySelector("#hero-call");
    const contactPhone = document.querySelector("#contact-phone");
    if (shop.phone) {
      call.href = `tel:${App.dialable(shop.phone)}`;
      call.textContent = `Call ${shop.phone}`;
      contactPhone.href = call.href;
      contactPhone.textContent = shop.phone;
    } else {
      call.hidden = true;
      contactPhone.hidden = true;
    }
    const contactEmail = document.querySelector("#contact-email");
    if (shop.email) {
      contactEmail.href = `mailto:${shop.email}`;
      contactEmail.textContent = shop.email;
    } else {
      contactEmail.hidden = true;
    }
    document.querySelector("#address").textContent = shop.address || "";
    document.querySelector("#address-note").textContent = shop.addressNote || "";
    const directions = document.querySelector("#directions");
    if (shop.address) {
      directions.href = App.directionsLink(shop.address);
    } else {
      directions.hidden = true;
    }
    document.querySelector("#assistant-shop-name").textContent = shop.name;
    document.querySelector("#footer-name").textContent = shop.name;
    if (shop.footerNote) {
      document.querySelector("#footer-note").textContent = shop.footerNote;
    }
    const status = this.checkOpen({ date: this.now().date, time: this.now().time });
    const badge = document.querySelector("#open-now");
    const next = App.nextOpening(shop, this.now());
    badge.textContent = status.openAtTime ? `Open now · until ${status.closesAt}` : `Closed now${next ? ` · opens ${next}` : ""}`;
    badge.className = status.openAtTime ? "badge open" : "badge closed";
  }

  /**
   * Render one card per service.
   */
  renderServices() {
    const cards = [];
    for (const service of App.services(this.shop)) {
      const card = App.element("li", "", "card");
      const title = App.element("h3", service.name);
      title.append(App.element("b", service.price));
      card.append(title, App.element("p", service.note), App.element("p", service.length, "length"));
      cards.push(card);
    }
    document.querySelector("#services-list").replaceChildren(...cards);
  }

  /**
   * Render the weekly hours, with today marked, and the coming exceptions.
   */
  renderHours() {
    const today = App.DAY_NAMES[App.parseDate(this.now().date).weekday];
    const rows = [];
    for (const line of App.weeklyHours(this.shop)) {
      const row = App.element("tr", "", line.day === today ? "today" : undefined);
      row.append(App.element("td", line.day), App.element("td", line.hours));
      rows.push(row);
    }
    document.querySelector("#hours-rows").replaceChildren(...rows);
    const items = [];
    for (const exception of App.upcomingExceptions(this.shop, this.now().date)) {
      items.push(App.element("li", `${exception.day}: ${exception.hours}${exception.note ? ` (${exception.note})` : ""}`));
    }
    document.querySelector("#exceptions-list").replaceChildren(...items);
    document.querySelector("#exceptions").hidden = items.length === 0;
  }

  /**
   * Render the FAQ, policies and "not offered" lists.
   */
  renderInfoLists() {
    const faq = [];
    for (const item of this.shop.faq || []) {
      const entry = App.element("details", "", "faq-item");
      entry.append(App.element("summary", item.q), App.element("p", item.a));
      faq.push(entry);
    }
    document.querySelector("#faq-list").replaceChildren(...faq);
    document.querySelector("#policies-list").replaceChildren(...(this.shop.policies || []).map((text) => App.element("li", text)));
    document.querySelector("#not-offered-list").replaceChildren(...(this.shop.notOffered || []).map((text) => App.element("li", text)));
    document.querySelector("#not-offered").hidden = !(this.shop.notOffered || []).length;
  }

  /**
   * Fill the booking form's choices and date limits.
   */
  renderBookingForm() {
    const options = [new Option("Choose a service", "")];
    for (const service of App.services(this.shop)) {
      options.push(new Option(`${service.name} · ${service.price} · ${service.length}`, service.id));
    }
    this.serviceField.replaceChildren(...options);
    const today = this.now().date;
    const maxDays = (this.shop.booking && this.shop.booking.maxDaysAhead) || 60;
    this.dateField.min = today;
    this.dateField.max = App.addDays(today, maxDays);
    const open = App.bookingOpen(this.shop);
    this.form.hidden = !open;
    document.querySelector("#booking-closed").hidden = open;
    document.querySelector("#booking-cancel-note").textContent = (this.shop.booking && this.shop.booking.cancelNote) || "";
  }

  /**
   * Show the hours of the date picked in the form.
   */
  renderHoursHint() {
    const parsed = App.parseDate(this.dateField.value);
    if (!parsed) {
      this.hoursHint.textContent = "";
      return;
    }
    const hours = App.hoursOn(this.shop, parsed);
    this.hoursHint.textContent = `${parsed.day}: ${hours.open ? `open ${hours.hours}` : "closed"}${hours.note ? ` (${hours.note})` : ""}`;
  }

  /**
   * Show a drafted request in the booking section, with a link to open the email again.
   *
   * :param check: The checked request.
   */
  renderReceipt(check) {
    document.querySelector("#receipt-summary").textContent = `${check.service} (${check.price}) on ${check.day} at ${check.timeText}, for ${check.name}. Reply to ${check.contact}.`;
    const link = document.querySelector("#receipt-link");
    link.href = check.mailto;
    this.receipt.hidden = false;
  }

  /**
   * Clear the form's last refusal message and field messages, without moving focus.
   */
  clearError() {
    this.errorLine.textContent = "";
    this.errorLine.hidden = true;
    for (const field of [this.serviceField, this.dateField, this.timeField, this.nameField, this.contactField, this.noteField]) {
      field.setCustomValidity("");
    }
  }

  /**
   * Clear one field's message once the visitor changes it.
   *
   * :param field: The field.
   */
  clearFieldMessage(field) {
    field.setCustomValidity("");
  }

  /**
   * Map an operation's field name to the form field.
   *
   * :param name: The argument name.
   * :return: The field.
   */
  formField(name) {
    return {
      serviceId: this.serviceField,
      date: this.dateField,
      time: this.timeField,
      name: this.nameField,
      contact: this.contactField,
      note: this.noteField,
    }[name] || this.serviceField;
  }

  /**
   * The page's own booking form: the same operation the assistant calls.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const args = {
      serviceId: this.serviceField.value,
      date: this.dateField.value,
      time: this.timeField.value,
      name: this.nameField.value,
      contact: this.contactField.value,
    };
    if (this.noteField.value.trim()) {
      args.note = this.noteField.value;
    }
    const result = this.requestBooking(args);
    if (!result.ok) {
      const field = this.formField(result.field);
      field.setCustomValidity(result.reason);
      this.errorLine.textContent = result.reason;
      this.errorLine.hidden = false;
      field.reportValidity();
      field.focus();
      return;
    }
    document.querySelector("#receipt-heading").focus();
  }
}

// Make the page object only on the shop page. The bridge frame imports this file too,
// and has no page.
if (typeof document !== "undefined" && document.querySelector("#services-list")) {
  App.page = new App(App.DATA);
  App.page.start();
}
