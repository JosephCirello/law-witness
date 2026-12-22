// The reads the Law Witness shares with other agent sites, through its action bridge.
// When another site's assistant calls this network, the bridge loads this module in a
// hidden frame on this site's origin, which has no page. Every read returns only what the
// public page shows: public law, quoted with its source and date. So every site may call
// them, and there is no write to share.
import { Witness } from "../js/witness.js";

const LAW_ID = {
  type: "string",
  enum: Witness.ids(),
  description: "A law id from website_search_laws or website_list_laws.",
};

/**
 * Shares the library's reads with every agent site.
 */
class BridgeActions {
  /**
   * Every site on the web. The library is public and these reads change nothing.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads. Their names and inputs match the page's own actions, so the
   * network's instructions fit both. show_law is not shared: a calling site has no page here.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.read("search_laws",
      "Find laws in the library by state, bill number or subject. Call it first for any question or claim about a law. A note starting NOT IN THE LIBRARY means there is no entry.",
      {required: ["query"], properties: {query: {type: "string", minLength: 1, maxLength: 200, description: "A state, bill number or subject."}}},
      (args) => Witness.searchLaws(args.query)));
    actions.register(BridgeActions.read("get_law",
      "Read one law in full: status, dates, coverage, requirements, the proof it asks for, any outside check, the law's own words with source URL and date read, what was not read, and claims already checked. Call it before any verdict.",
      {required: ["id"], properties: {id: LAW_ID}},
      (args) => Witness.getLaw(args.id)));
    actions.register(BridgeActions.read("list_laws",
      "List the laws in the library with dates, for one jurisdiction, one kind of reader, one subject, or any mix. Each law says whether it asks for an outside check.",
      {properties: {jurisdiction: {type: "string", maxLength: 60, description: "Optional, such as \"Colorado\"."}, who: {type: "string", maxLength: 60, description: "Optional: hospital, insurer, developer, employer or auditor."}, theme: {type: "string", maxLength: 60, description: "Optional subject, such as health insurance decisions, telling patients, clinical care, mental health, audits, frontier developers, hiring."}}},
      (args) => Witness.listLaws(args.jurisdiction, args.who, args.theme)));
    actions.register(BridgeActions.read("list_checked_claims",
      "List the claims already checked against the library, each with its verdict and reason. Optionally for one law.",
      {properties: {id: {...LAW_ID, description: "Optional law id."}}},
      (args) => Witness.listCheckedClaims(args.id)));
  }

  /**
   * One shared read.
   *
   * :param name: The action name, as on the page.
   * :param description: What the model reads to choose it.
   * :param schema: required and properties of the input schema.
   * :param execute: The function that answers it.
   * :return: The action definition.
   */
  static read(name, description, schema, execute) {
    return {
      name,
      description,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {type: "object", additionalProperties: false, properties: {}, ...schema},
      execute,
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
