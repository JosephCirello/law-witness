// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup from assistant-section.html.
// The Law Witness has no action that cannot be undone, so there is no dialog to fill.
// It imports the library's own rules to audit each answer after it is written.
import { App } from "./js/app.js";
import { RECORDED } from "./js/recorded-answers.js";
import { Witness } from "./js/witness.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Paste what a website, a vendor or a chatbot told you about an AI law, and I will check it against the law's own words, with the link and the date it was read. Or ask what applies in a state.";

  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings. With no irreversible action,
   * leave this empty.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.auditEveryAnswer(booted.engine);
      AssistantMount.offerRecorded();
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Everything the visitor has written in this chat, so their own dates and words pass
   * the audit.
   */
  static said = [];

  /**
   * After each answer, audit it against the library with fixed rules and say the result
   * under it. The model writes the answer; this checks every date, amount, quoted line
   * and link in it against the library, with no model.
   *
   * The engine's turn stream is passed through unchanged; only its end is watched.
   *
   * :param engine: The runtime's engine.
   */
  static auditEveryAnswer(engine) {
    const streamTurn = engine.streamTurn.bind(engine);
    engine.streamTurn = (text, options) => {
      const stream = streamTurn(text, options);
      AssistantMount.said.push(String(text || ""));
      const watched = (async function* () {
        let result = null;
        for await (const event of stream) {
          if (event.type === "turn.completed") {
            result = event.result;
          }
          yield event;
        }
        if (result && result.text) {
          // The chat draws the answer right after the stream ends; add the line after that.
          setTimeout(AssistantMount.showAudit, 60, result.text);
        }
      })();
      // The chat steers a running turn through this side channel.
      watched.steer = (more) => (stream.steer ? stream.steer(more) : false);
      return watched;
    };
  }

  /**
   * What the audit line says, as plain data, so tests can check it.
   *
   * :param answer: The answer's text.
   * :param said: The visitor's messages in this chat.
   * :param lawIds: Optional. The laws read in this chat; the answer is checked against them alone.
   * :return: {ok, summary, problems}.
   */
  static auditLine(answer, said, lawIds, mended = []) {
    const audit = Witness.audit(answer, said.join("\n"), lawIds);
    const against = Array.isArray(lawIds) ? "the laws read for this answer" : "the library";
    // A garbled address the page has already pointed back to the library's is said, not flagged.
    const fixes = audit.problems.filter((problem) => problem.kind === "link" && problem.closest).map((problem) => ({from: problem.text, to: problem.closest}));
    audit.problems = audit.problems.filter((problem) => !(problem.kind === "link" && mended.includes(problem.text)));
    const set = mended.length
      ? (mended.length === 1 ? "one link whose address had been changed: it now points to the library's own" : `${mended.length} links whose addresses had been changed: they now point to the library's own`)
      : "";
    const counted = audit.checked;
    const parts = [];
    for (const [count, one, many] of [[counted.dates, "date", "dates"], [counted.amounts, "amount", "amounts"], [counted.quote_lines, "quoted line", "quoted lines"], [counted.links, "link", "links"]]) {
      if (count) {
        parts.push(`${count} ${count === 1 ? one : many}`);
      }
    }
    if (audit.problems.length) {
      return {
        ok: false,
        summary: `Checked against ${against} by fixed rules. Not found there, so do not rely on it without reading the law:`,
        problems: [...audit.problems.map((problem) => `${problem.say}`), ...(set ? [`Also ${set}.`] : [])],
        // A garbled address and the library's own, so the page can mend the link it drew.
        fixes,
      };
    }
    return {
      ok: true,
      summary: parts.length
        ? `Checked against ${against} by fixed rules: ${parts.join(", ")}${set ? `. All found there, except ${set}.` : ", all found there."} The verdict itself is the model's reading: follow the source link.`
        : "",
      problems: [],
      fixes,
    };
  }

  /**
   * Put the audit line under the newest answer in the chat.
   *
   * :param answer: The answer's text.
   */
  static showAudit(answer) {
    const bubbles = document.querySelectorAll("#ns-msgs .ns-msg.bot");
    const last = bubbles[bubbles.length - 1];
    if (last) {
      AssistantMount.finishAnswer(last, answer, AssistantMount.said, App.page ? [...App.page.lawsRead] : undefined);
    }
  }

  /**
   * Tidy one drawn answer and say what was checked in it. Used for a live answer and for a
   * recorded one, so both are treated the same.
   *
   * :param last: The answer's element in the chat.
   * :param answer: The answer's text.
   * :param said: What the visitor wrote, as a list of messages.
   * :param lawIds: The laws read for the answer, or undefined for the whole library.
   */
  static finishAnswer(last, answer, said, lawIds) {
    // The chat draws a source address as plain text and a quoted line with its mark. Here
    // the library's addresses become links, a garbled one is set to the library's address,
    // and the law's own words are set apart. Then the line says what was checked.
    const mended = AssistantMount.polish(last, lawIds, AssistantMount.auditLine(answer, said, lawIds).fixes);
    const line = AssistantMount.auditLine(answer, said, lawIds, mended);
    if (!line.summary && line.ok) {
      return;
    }
    const note = document.createElement("div");
    note.className = `witness-audit ${line.ok ? "ok" : "flag"}`;
    note.setAttribute("role", "note");
    const summary = document.createElement("p");
    summary.textContent = line.summary;
    note.append(summary);
    if (line.problems.length) {
      const list = document.createElement("ul");
      for (const problem of line.problems) {
        const item = document.createElement("li");
        item.textContent = problem;
        list.append(item);
      }
      note.append(list);
    }
    // A warning is read before the answer it is about; a clean result goes under it.
    if (line.ok) {
      last.after(note);
    } else {
      last.before(note);
    }
    AssistantMount.showFromTheTop(line.ok ? last : note);
  }

  /**
   * Offer the recorded answers: real answers from the assistant, recorded once in testing,
   * for a visitor who has no AI key. Each button replays one in the chat, marked as recorded.
   */
  static offerRecorded() {
    const row = document.querySelector("#recorded-list");
    const note = document.querySelector("#recorded-note");
    if (!row || !RECORDED.answers.length) {
      return;
    }
    note.textContent = AssistantMount.recordedLabel();
    row.replaceChildren(...RECORDED.answers.map((item) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = item.label;
      chip.addEventListener("click", () => AssistantMount.replay(item));
      return chip;
    }));
  }

  /**
   * The one line that says what a recorded answer is.
   *
   * :return: The line.
   */
  static recordedLabel() {
    return `Recorded on ${RECORDED.recorded} with ${RECORDED.model.split("/").pop()}, the contest's default model, exactly as it answered. Replayed here: no AI model is running.`;
  }

  /**
   * Replay one recorded answer in the chat: the question, the answer as the chat would draw
   * it, the law opened beside it, and the page's own check, as for a live answer.
   *
   * :param item: One of RECORDED.answers.
   */
  static async replay(item) {
    const list = document.querySelector("#ns-msgs");
    if (!list) {
      return;
    }
    const { renderMarkdown } = await import("./runtime/cruse-render.js");
    const mark = document.createElement("div");
    mark.className = "recorded-mark";
    mark.textContent = AssistantMount.recordedLabel();
    const asked = document.createElement("div");
    asked.className = "ns-msg user";
    asked.textContent = item.question;
    const answer = document.createElement("div");
    answer.className = "ns-msg bot";
    renderMarkdown(answer, item.answer);
    list.append(mark, asked, answer);
    if (App.page && item.shown) {
      App.page.showLaw(item.shown);
    }
    AssistantMount.finishAnswer(answer, item.answer, [item.question], item.laws_read);
    // The line that says this is a recording stays in sight with the verdict, on a phone too.
    AssistantMount.showFromTheTop(mark);
  }

  /**
   * Split a piece of an answer into plain text and links. An address becomes a link only
   * when it is a source of the laws read, this site, or a garbled address with one clear
   * match in the library, which then points to the library's address.
   *
   * :param text: A piece of the answer's text.
   * :param sources: A Set of the source addresses of the laws read.
   * :param fixes: A list of {from, to}: garbled addresses and the library's own.
   * :return: A list of {text} and {text, href, mended, from} parts, in order.
   */
  static linkParts(text, sources, fixes) {
    const parts = [];
    const pieces = String(text).split(/(https?:\/\/[^\s)>\]"']+)/);
    pieces.forEach((piece, index) => {
      if (index % 2 === 0) {
        if (piece) {
          parts.push({text: piece});
        }
        return;
      }
      const tail = (piece.match(/[.,;:]+$/) || [""])[0];
      const written = tail ? piece.slice(0, -tail.length) : piece;
      const fix = fixes.find((item) => item.from === written);
      const ours = /^https:\/\/(www\.)?potestasai\.com\b/.test(written)
        || (typeof location !== "undefined" && location.origin && written.startsWith(`${location.origin}/`));
      if (sources.has(written) || ours) {
        parts.push({text: written, href: written, mended: false});
      } else if (fix) {
        parts.push({text: fix.to, href: fix.to, mended: true, from: written});
      } else {
        parts.push({text: written});
      }
      if (tail) {
        parts.push({text: tail});
      }
    });
    return parts;
  }

  /**
   * Tidy the answer the chat drew: source addresses become links, a garbled address is set
   * to the library's, and a line given as the law's own words (a line starting with ">")
   * is set apart without its mark.
   *
   * :param bubble: The answer's element in the chat.
   * :param lawIds: The laws read in this chat, or undefined for the whole library.
   * :param fixes: A list of {from, to} from the audit.
   * :return: The garbled addresses that were set to the library's, each once.
   */
  static polish(bubble, lawIds, fixes) {
    if (!bubble.querySelectorAll || typeof document.createTreeWalker !== "function") {
      return [];
    }
    const mended = new Set();
    // Links the chat already drew from [text](address).
    for (const fix of fixes) {
      for (const anchor of bubble.querySelectorAll("a[href]")) {
        const href = anchor.getAttribute("href") || "";
        if (href === fix.from || (href.startsWith(fix.from) && href.length - fix.from.length <= 1)) {
          if (anchor.textContent.includes(fix.from)) {
            anchor.textContent = anchor.textContent.replace(fix.from, fix.to);
          }
          anchor.setAttribute("href", fix.to);
          mended.add(fix.from);
        }
      }
    }
    // The law's own words: each line of a paragraph that starts with ">".
    const isQuoted = (line) => line[0] && line[0].nodeType === 3 && /^\s*>/.test(line[0].nodeValue);
    for (const paragraph of bubble.querySelectorAll("p")) {
      const lines = [[]];
      for (const child of [...paragraph.childNodes]) {
        if (child.nodeName === "BR") {
          lines.push([]);
        } else {
          lines[lines.length - 1].push(child);
        }
      }
      if (!lines.some(isQuoted)) {
        continue;
      }
      paragraph.replaceChildren();
      let afterQuote = false;
      lines.forEach((line, index) => {
        if (isQuoted(line)) {
          line[0].nodeValue = line[0].nodeValue.replace(/^\s*>\s?/, "");
          const words = document.createElement("span");
          words.className = "law-words";
          words.append(...line);
          paragraph.append(words);
          afterQuote = true;
          return;
        }
        if (index && !afterQuote) {
          paragraph.append(document.createElement("br"));
        }
        paragraph.append(...line);
        afterQuote = false;
      });
    }
    // Bare addresses in the text.
    const sources = Witness.sourcesOf(lawIds);
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      texts.push(walker.currentNode);
    }
    for (const node of texts) {
      if (!/https?:\/\//.test(node.nodeValue) || node.parentElement.closest("a, code, pre")) {
        continue;
      }
      const piece = document.createDocumentFragment();
      for (const part of AssistantMount.linkParts(node.nodeValue, sources, fixes)) {
        if (!part.href) {
          piece.append(part.text);
          continue;
        }
        const anchor = document.createElement("a");
        anchor.href = part.href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = part.text;
        piece.append(anchor);
        if (part.mended) {
          mended.add(part.from);
        }
      }
      node.replaceWith(piece);
    }
    return [...mended];
  }

  /**
   * Bring the first line of an answer into view. A chat scrolls to the end of what it
   * draws, and here the first line is the verdict: on a phone it was left far above the
   * screen. The list inside the chat moves first, then the page if the line is still out
   * of sight.
   *
   * :param first: The element that should be at the top: the answer, or the warning above it.
   */
  static showFromTheTop(first) {
    const list = document.querySelector("#ns-msgs");
    if (!list || !first.getBoundingClientRect) {
      return;
    }
    list.scrollTop += first.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
    // The page itself moves only when that line is off the screen, so a desktop does not jump.
    const top = first.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight - 120) {
      window.scrollBy({top: top - 12, behavior: "auto"});
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   allows the call when this returns nothing.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    // No irreversible actions on this site.
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
