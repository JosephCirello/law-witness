// Registers the Law Witness's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Each action wraps a method of the page object, so the assistant and the page's own
// search box follow one set of rules. Nothing here judges a claim.
import { App } from "./js/app.js";
import { Witness } from "./js/witness.js";

const LAW_ID = {
  type: "string",
  enum: Witness.ids(),
  description: "A law id from website_search_laws or website_list_laws.",
};

/**
 * The site's operations as actions the agent can call.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.searchLawsAction());
    actions.register(SiteActions.getLawAction());
    actions.register(SiteActions.listLawsAction());
    actions.register(SiteActions.listCheckedClaimsAction());
    actions.register(SiteActions.showLawAction());
  }

  static searchLawsAction() {
    return {
      name: "search_laws",
      description: "Find laws in the library by state, bill number or subject, such as \"Minnesota prior authorization\" or \"TRAIGA\". Call it first for any question or claim about a law. Search again with other words if nothing fits. A note starting NOT IN THE LIBRARY means there is no entry: say so and do not answer from memory.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {type: "string", minLength: 1, maxLength: 200, description: "A state, bill number or subject."},
        },
      },
      execute: (args) => App.page.noteRead(Witness.searchLaws(args.query)),
    };
  }

  static getLawAction() {
    return {
      name: "get_law",
      description: "Read one law in full: status, dates, who it covers, what it requires, what proof it asks for, whether it asks for an outside check, the law's own words with source URL and date read, what was not read, and claims already checked against it. Call it before giving any verdict, and quote from it.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {id: LAW_ID},
      },
      execute: (args) => App.page.noteRead(Witness.getLaw(args.id)),
    };
  }

  static listLawsAction() {
    return {
      name: "list_laws",
      description: "List the laws in the library with dates, for one jurisdiction, one kind of reader, one subject, or any mix. Call it when asked what the library holds or what applies to someone, such as a hospital in Colorado. Each law says whether it asks for an outside check.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          jurisdiction: {type: "string", maxLength: 60, description: "Optional, such as \"Colorado\"."},
          who: {type: "string", maxLength: 60, description: "Optional: hospital, insurer, developer, employer or auditor."},
          theme: {type: "string", maxLength: 60, description: "Optional subject, such as health insurance decisions, telling patients, clinical care, mental health, audits, frontier developers, hiring."},
        },
      },
      execute: (args) => App.page.noteRead(Witness.listLaws(args.jurisdiction, args.who, args.theme)),
    };
  }

  static listCheckedClaimsAction() {
    return {
      name: "list_checked_claims",
      description: "List the claims already checked against the library (what trackers, newsletters and working notes said), each with its verdict and reason. Optionally for one law.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {id: {...LAW_ID, description: "Optional law id."}},
      },
      execute: (args) => App.page.noteRead(Witness.listCheckedClaims(args.id)),
    };
  }

  static showLawAction() {
    return {
      name: "show_law",
      description: "Open one law on this page, so the visitor sees its full text and sources beside the chat. Call it once, for the law your answer rests on.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {id: LAW_ID},
      },
      // The reply reaches the model at the moment it is tempted to stop: say what is still owed.
      execute: (args) => {
        const shown = App.page.showLaw(args.id);
        return shown.ok
          ? {...shown, next: "The law is now open beside the chat, but the visitor has NOT seen your answer yet. Write the whole answer now: every law, date, proof and source they asked for. Do not reply that you opened it."}
          : shown;
      },
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
