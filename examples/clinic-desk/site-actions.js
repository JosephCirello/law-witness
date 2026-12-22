// Registers the Sample Clinic AI Desk's one operation with the agent runtime.
// It reads the clinic's own list. Everything about the law comes from the Law Witness,
// another agent site, which the assistant asks as a partner.
import { ClinicApp } from "./js/clinic.js";

/**
 * The site's operations as actions the agent can call.
 */
class SiteActions {
  /**
   * Register the action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      name: "get_clinic_tools",
      description: "Read the AI tools this clinic uses, what each does and the states it is used in, and the link to the Law Witness's own page. Call it before answering about the clinic's tools, and before asking the Law Witness, so your request names the right state and kind of tool.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: () => ClinicApp.page.getState(),
    });
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
