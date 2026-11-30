// The actions this shop shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this shop's network, the bridge loads it in a hidden frame on this shop's origin,
// which has no page. Only the names in the manifest's "actions.agentTools" reach a
// partner's agents.
//
// script.js makes no page object here (the frame has no #services-list), so these reads
// run the page's own pure rules on shop-data.json. All three return only what the public
// page shows, so every site may call them ("*"). The booking request is not shared: it
// opens the visitor's email app and stays on this shop's own page.
import { App } from "../script.js";

/**
 * Shares the shop's three reads with every agent site: its facts, its services and the
 * opening-hours check. Nothing here can see the page or what one visitor did on it.
 */
class BridgeActions {
  /**
   * Every site on the web. These reads return only public facts: hours, prices,
   * address, policies.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.shopInfoAction());
    actions.register(BridgeActions.listServicesAction());
    actions.register(BridgeActions.checkOpenAction());
  }

  /**
   * Describe the shared read of the shop's facts. Same name and input as the page's.
   *
   * :return: The action definition.
   */
  static shopInfoAction() {
    return {
      name: "get_shop_info",
      description: "Read the shop's facts: address, phone, email, directions link, opening hours per weekday, special dates, today's date and time with the next 14 days and their hours, how booking works, policies, FAQ and what the shop does not offer. Changes nothing. Call it before answering about any of these.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.shopInfo,
    };
  }

  /**
   * Return the shop's public facts on the shop's own clock.
   *
   * :return: The facts.
   */
  static shopInfo() {
    return App.shopInfo(App.DATA, App.now(App.DATA));
  }

  /**
   * Describe the shared read of the services.
   *
   * :return: The action definition.
   */
  static listServicesAction() {
    return {
      name: "list_services",
      description: "Read every service with its id, price, length in minutes and note. Changes nothing. Call it before answering about services or prices.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.listServices,
    };
  }

  /**
   * Return the services.
   *
   * :return: {currency, services}.
   */
  static listServices() {
    return {
      currency: "USD",
      services: App.services(App.DATA),
    };
  }

  /**
   * Describe the shared opening-hours check.
   *
   * :return: The action definition.
   */
  static checkOpenAction() {
    return {
      name: "check_open",
      description: "Check whether the shop is open on a date, and at a time if given. With serviceId and time, also says whether that service finishes by closing. Changes nothing. Checks opening hours only, not which chairs or staff are free.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
            enum: App.services(App.DATA).map((service) => service.id),
            description: "Optional service id from website_list_services.",
          },
        },
      },
      execute: BridgeActions.checkOpen,
    };
  }

  /**
   * Check the hours with the page's own rule.
   *
   * :param args: The validated arguments.
   * :return: The answer or a refusal.
   */
  static checkOpen(args) {
    return App.checkOpen(App.DATA, args, App.now(App.DATA));
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
