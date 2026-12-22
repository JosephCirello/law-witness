// The Sample Clinic AI Desk page: a made-up clinic's list of AI tools.
// ClinicApp.page is the page object; the assistant's read action returns the same list.

/**
 * The clinic's AI tools. The clinic, the tools and the places are invented for the demo.
 */
const TOOLS = [
  {id: "scribe", name: "Visit note scribe", does: "Writes a draft of the visit note from the conversation in the exam room.", where: ["Rhode Island", "Texas"]},
  {id: "messages", name: "Patient message drafter", does: "Drafts replies to patients' portal messages about their care, using generative AI.", where: ["California"]},
  {id: "triage", name: "Diagnosis support", does: "Suggests possible diagnoses to the clinician from the chart.", where: ["Texas", "California"]},
  {id: "therapy-notes", name: "Therapy session notes", does: "Transcribes behavioral health sessions and drafts session notes.", where: ["Illinois", "Nevada"]},
];

/**
 * The page. One instance, ClinicApp.page.
 */
export class ClinicApp {
  static page = null;

  /**
   * The clinic's tools and places, and where the Law Witness's own page is.
   *
   * :return: Plain data.
   */
  getState() {
    const link = typeof document !== "undefined" ? document.querySelector("#witness-link") : null;
    return {
      clinic: "Sample Clinic (made up for this demo)",
      tools: TOOLS.map((tool) => ({...tool, where: [...tool.where]})),
      law_witness_page: link ? link.href : "",
      note: "This site holds no law. For what a law says, ask the Law Witness.",
    };
  }

  /**
   * Draw the tools table.
   */
  mount() {
    const body = document.querySelector("#tools-body");
    body.replaceChildren(...TOOLS.map((tool) => {
      const row = document.createElement("tr");
      for (const text of [tool.name, tool.does, tool.where.join(", ")]) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      return row;
    }));
  }
}

ClinicApp.page = new ClinicApp();
if (typeof document !== "undefined" && document.querySelector("#tools-body")) {
  ClinicApp.page.mount();
}
