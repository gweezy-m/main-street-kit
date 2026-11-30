// Registers the shop page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object script.js exports, so the
// assistant and the page's own booking form share one set of rules. This module imports
// script.js by the same URL index.html loads it from, so both use the same page state.
// Nothing here is about one shop: the service ids come from shop-data.json.
import { App } from "./script.js";

/**
 * Describes the shop page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. Operations refuse bad input by
 * returning {ok: false, reason, field} and change nothing then.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.shopInfoAction());
    actions.register(SiteActions.listServicesAction());
    actions.register(SiteActions.checkOpenAction());
    actions.register(SiteActions.requestBookingAction());
  }

  /**
   * The service ids, so the model cannot invent a service.
   *
   * :return: The ids from shop-data.json.
   */
  static serviceIds() {
    return App.page.serviceIds();
  }

  /**
   * Describe the read of the shop's facts.
   *
   * :return: The action definition.
   */
  static shopInfoAction() {
    return {
      name: "get_shop_info",
      description: "Read the shop's facts: address, phone, email, directions link, opening hours per weekday, special dates (holidays, early closing, extra open days), today's date and time with the next 14 days and their hours, how booking works, policies, FAQ, what the shop does not offer, and the booking request drafted in this tab, if any. Call it before answering about any of these, and to work out a date such as \"next Tuesday\" from today. Call it again in each turn that needs it.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.shopInfo,
    };
  }

  /**
   * Return the shop's facts.
   *
   * :return: The page state as plain JSON data.
   */
  static shopInfo() {
    return App.page.getState();
  }

  /**
   * Describe the read of the services.
   *
   * :return: The action definition.
   */
  static listServicesAction() {
    return {
      name: "list_services",
      description: "Read every service with its id, price, length in minutes and note. Call it before answering about services or prices, and to get the serviceId for other tools.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.listServices,
    };
  }

  /**
   * Return the services.
   *
   * :return: {currency, services}.
   */
  static listServices() {
    return App.page.listServices();
  }

  /**
   * Describe the read that checks the hours on a date and time.
   *
   * :return: The action definition.
   */
  static checkOpenAction() {
    return {
      name: "check_open",
      description: "Check whether the shop is open on a date, and at a time if given, using its weekly hours and special dates. With serviceId and time, also says whether that service finishes by closing, and the latest start for it. Changes nothing. It does not know which chairs or staff are free: it checks opening hours only.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date"],
        properties: {
          date: {
            type: "string",
            maxLength: 10,
            description: "The date as YYYY-MM-DD, worked out from today in website_get_shop_info.",
          },
          time: {
            type: "string",
            maxLength: 5,
            description: "Optional time as HH:MM on a 24-hour clock, such as 16:30.",
          },
          serviceId: {
            type: "string",
            enum: SiteActions.serviceIds(),
            description: "Optional service id from website_list_services.",
          },
        },
      },
      execute: SiteActions.checkOpen,
    };
  }

  /**
   * Check the hours through the page's own rule.
   *
   * :param args: The validated arguments.
   * :return: The answer or a refusal.
   */
  static checkOpen(args) {
    return App.page.checkOpen(args);
  }

  /**
   * Describe the irreversible booking request that the visitor must confirm.
   *
   * :return: The action definition.
   */
  static requestBookingAction() {
    return {
      name: "request_booking",
      description: "Draft a booking request email to the shop for one service. First ask for the service, date, time, the visitor's name, and an email or phone for the shop's reply; a note is optional. The browser asks the visitor to confirm, then opens the visitor's own email app with the request filled in, and the visitor sends it. It is a request, not a confirmed appointment: say so, and that the shop replies to confirm. Returns the drafted request, or ok false with a reason. Takes no payment.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "date", "time", "name", "contact"],
        properties: {
          serviceId: {
            type: "string",
            enum: SiteActions.serviceIds(),
            description: "Service id from website_list_services.",
          },
          date: {
            type: "string",
            maxLength: 10,
            description: "The date as YYYY-MM-DD, worked out from today in website_get_shop_info.",
          },
          time: {
            type: "string",
            maxLength: 5,
            description: "Start time as HH:MM on a 24-hour clock, such as 10:00.",
          },
          name: {
            type: "string",
            maxLength: 80,
            description: "The name the visitor gave.",
          },
          contact: {
            type: "string",
            maxLength: 120,
            description: "The email or phone number the visitor gave for the reply.",
          },
          note: {
            type: "string",
            maxLength: 300,
            description: "Optional note from the visitor, in their words.",
          },
        },
      },
      execute: SiteActions.requestBooking,
    };
  }

  /**
   * Draft the request through the same operation the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The receipt, or {ok: false, reason} when the shop's rules refuse it.
   */
  static requestBooking(args) {
    return App.page.requestBooking(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
