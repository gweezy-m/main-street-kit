// Registers Ask Chattanooga's one page operation with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Import the page script by the same URL the page uses, so both share one page object.
import { App } from "./script.js";

/**
 * Describes the hub's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.directoryAction());
  }

  /**
   * Describe the read action that lists the partner shops.
   *
   * :return: The action definition.
   */
  static directoryAction() {
    return {
      name: "get_directory",
      description: "Read today's date and the partner shops on this page: each shop's name, kind, a short description, the partner tool that asks it, and the link to its own site. Call it first in every conversation. It has no prices or hours: ask the partner tools for those.",
      effect: "read",
      availability: "local-only",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getDirectory,
    };
  }

  /**
   * Return the directory the page shows.
   *
   * :return: The directory.
   */
  static getDirectory() {
    return App.page.directory();
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
