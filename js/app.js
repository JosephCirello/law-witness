// The Law Witness page: what applies to you, the clock, the library, one law in full,
// the outside checks and the checked claims.
// App.page is the page object. The page's own search box and buttons call the same
// methods the assistant's actions call (site-actions.js), so both follow one set of rules.
import { Witness } from "./witness.js";


/**
 * Builds a DOM element with text and attributes, never parsing HTML.
 *
 * :param tag: The element name.
 * :param attrs: Attributes, plus "text" for textContent.
 * :param children: Child nodes or strings.
 * :return: The element.
 */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") {
      node.textContent = value;
    } else if (key === "className") {
      node.className = value;
    } else {
      node.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (child !== null && child !== undefined) {
      node.append(child);
    }
  }
  return node;
}

/**
 * The page. One instance, App.page.
 */
export class App {
  static page = null;

  /**
   * Questions a visitor can try; the same ones the agent network publishes.
   */
  static SAMPLES = [
    "A compliance tracker says Texas's AI law is still pending. Is that right?",
    "Which AI laws reach a health insurer in Colorado, and what proof do they ask for?",
    "Does Minnesota ban prior-authorization denials made by AI alone?",
    "When does Colorado's AI law apply, and to whom?",
    "Is it legal for our clinic to use an AI scribe in Oregon?",
  ];

  /**
   * The banner at the top: the next date on which laws in the library start or change.
   *
   * :return: What Witness.nextDate gave, or null.
   */
  renderNextDate() {
    const next = Witness.nextDate(App.todayIso());
    const box = document.querySelector("#next-date");
    if (!next) {
      box.hidden = true;
      return null;
    }
    const when = next.days === 0 ? "Today" : next.days === 1 ? "Tomorrow" : `In ${next.days} days`;
    document.querySelector("#next-count").textContent = `${when}, on ${next.date}: ${next.laws} ${next.laws === 1 ? "law in this library starts or changes" : "laws in this library start or change"}.`;
    document.querySelector("#next-where").textContent = `In ${next.places.join(", ")}.`;
    document.querySelector("#next-list").replaceChildren(...next.rows.map((row) => {
      const open = el("button", {type: "button", className: "link", text: row.law_id});
      open.addEventListener("click", () => this.openLaw(row.law_id));
      return el("li", {}, el("strong", {text: `${row.jurisdiction}: `}), open, ` ${row.what}`);
    }));
    box.hidden = false;
    return next;
  }

  /**
   * What a calling site adds to its own files to ask this site: one tool in its network,
   * one peer in its manifest.
   *
   * :param here: This site's address, with no slash at the end.
   * :return: The sample, as text.
   */
  static callSample(here) {
    return [
      "# in your network (.hocon), on the agent that should ask:",
      `"tools": ["${here}/law_witness"]`,
      `"link_labels": {"${here}/law_witness": "The Law Witness"}`,
      "",
      "# in your agent-manifest.json:",
      `"allowed_peers": ["${new URL(here).origin}"]`,
    ].join("\n");
  }

  constructor() {
    this.query = "";
    this.results = Witness.ids();
    this.shownId = null;
    this.role = "";
    this.state = "";
    this.lawsRead = new Set();
  }

  /**
   * Remember which laws a read handed to the assistant, so an answer can be checked against
   * the laws it was read from and not against the whole library.
   *
   * :param result: What a read returned.
   * :return: The same result.
   */
  noteRead(result) {
    const text = JSON.stringify(result || {});
    for (const id of Witness.ids()) {
      if (text.includes(`"${id}"`)) {
        this.lawsRead.add(id);
      }
    }
    return result;
  }

  /**
   * Today's date, for the clock. A test sets App.today to pin it.
   *
   * :return: An ISO date.
   */
  static todayIso() {
    if (App.today) {
      return App.today;
    }
    // The visitor's own calendar day, not the day in London: at 7 PM in New York it is still today.
    const now = new Date();
    const two = (part) => String(part).padStart(2, "0");
    return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  }

  /**
   * Show what applies to one kind of reader in one place: the laws and the dates ahead.
   * No model is involved: this reads the library.
   *
   * :param role: A role name or a word for one, or "" for anyone.
   * :param state: A jurisdiction, or "" for all.
   * :return: {ok: true, laws, clock} or {ok: false, reason}.
   */
  applies(role, state) {
    const found = Witness.listLaws(state || "", role || "");
    if (!found.ok) {
      this.renderApplies([], [], found.reason);
      return found;
    }
    this.role = role ? Witness.role(role) : "";
    this.state = state || "";
    App.keepAddress({who: this.role, where: this.state});
    const ids = new Set(found.laws.map((law) => law.id));
    const clock = Witness.upcoming(App.todayIso(), this.role).filter((row) => ids.has(row.law_id));
    const others = found.not_laws || [];
    this.renderApplies(found.laws, clock, others.length
      ? ` Also in the library for this choice, but not an AI law in force: ${others.map((law) => `${law.id} (${law.standing})`).join(", ")}.`
      : "");
    return {ok: true, laws: found.laws, not_laws: others, clock};
  }

  /**
   * Draw the laws that reach the reader, and the clock.
   *
   * :param laws: Law summaries.
   * :param clock: Rows from Witness.upcoming.
   * :param reason: Why nothing is shown, or "".
   */
  renderApplies(laws, clock, extra) {
    const note = document.querySelector("#applies-note");
    const who = this.role ? `For: ${this.role}` : "For anyone";
    const where = this.state || "every place in the library";
    note.textContent = (extra || "").startsWith("NOT IN") || (extra || "").startsWith("Unknown")
      ? extra
      : `${who}, in ${where}: ${laws.length} ${laws.length === 1 ? "law" : "laws"}. Read on ${Witness.readDates().join(", ")}. The library does not hold every law.${extra || ""}`;
    const list = document.querySelector("#applies-list");
    list.replaceChildren(...laws.map((law) => {
      const open = el("button", {type: "button", className: "law-pick"},
        el("span", {className: "law-juris", text: law.jurisdiction}),
        el("span", {className: "law-name", text: law.law}),
        el("span", {className: "law-dates", text: `${law.status}, ${law.status_date}${law.independent_check === "required" ? " · outside check required" : ""}`}));
      open.addEventListener("click", () => this.openLaw(law.id));
      return el("li", {}, open);
    }));
    const clockList = document.querySelector("#clock-list");
    clockList.replaceChildren(...clock.slice(0, 12).map((row) => {
      const open = el("button", {type: "button", className: "link", text: row.law_id});
      open.addEventListener("click", () => this.openLaw(row.law_id));
      return el("li", {},
        el("strong", {text: row.date}),
        el("span", {className: "days", text: row.days === 0 ? " today" : ` in ${row.days} ${row.days === 1 ? "day" : "days"}`}),
        " ", open, ` ${row.what}`);
    }));
    if (!clock.length) {
      clockList.append(el("li", {className: "fine", text: "No date ahead in the library for this choice. The laws listed are already in force, or pending."}));
    }
  }

  /**
   * Show one subject across every place in the library.
   *
   * :param theme: A theme name.
   * :return: What Witness.compare gives.
   */
  compare(theme) {
    const found = Witness.compare(theme, App.todayIso());
    const note = document.querySelector("#compare-note");
    const body = document.querySelector("#compare-body");
    if (!found.ok) {
      note.textContent = found.reason;
      body.replaceChildren();
      return found;
    }
    this.theme = found.theme;
    App.keepAddress({subject: found.theme});
    const ahead = found.rows.filter((row) => !row.started).length;
    note.textContent = `${found.rows.length} ${found.rows.length === 1 ? "law" : "laws"}${ahead ? `, ${ahead} not yet started` : ""}.`
      + (found.not_laws.length ? ` Described as laws on this subject, but not: ${found.not_laws.map((entry) => `${entry.jurisdiction} (${entry.standing})`).join(", ")}.` : "");
    body.replaceChildren(...found.rows.map((row) => {
      const open = el("button", {type: "button", className: "link", text: row.id});
      open.addEventListener("click", () => this.openLaw(row.id));
      return el("tr", {},
        el("td", {}, el("strong", {text: row.jurisdiction}), el("div", {}, open)),
        el("td", {}, row.starts, row.started ? null : el("div", {}, el("span", {className: "badge c-optional", text: "NOT YET"}))),
        el("td", {text: row.rule}),
        el("td", {text: row.proof}),
        // The badge alone can be over-read: the law's own terms go under it.
        el("td", {}, App.checkBadge(row.outside_check), el("div", {className: "fine", text: row.outside_check_what})),
        el("td", {}, el("q", {text: row.quote}), " ", el("a", {href: row.source, rel: "noopener", target: "_blank", text: "source"}), el("span", {className: "fine", text: ` read ${row.read}`})));
    }));
    return found;
  }

  /**
   * Keep the view in the page's address, so copying the address shares the view.
   *
   * :param view: Any of who, where and subject; an empty value removes it.
   */
  static keepAddress(view) {
    if (App.settingUp || typeof location === "undefined" || typeof history === "undefined" || !history.replaceState) {
      return;
    }
    const asked = new URLSearchParams(location.search || "");
    for (const [key, value] of Object.entries(view)) {
      if (value) {
        asked.set(key, value);
      } else {
        asked.delete(key);
      }
    }
    asked.delete("fresh");
    const query = asked.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash || ""}`);
  }

  /**
   * Hand the visitor a file made in the page: nothing is sent anywhere.
   *
   * :param name: The file's name.
   * :param text: Its text.
   * :param type: Its media type.
   * :return: True when the browser could save it.
   */
  static saveFile(name, text, type) {
    if (typeof Blob === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
      return false;
    }
    const link = el("a", {href: URL.createObjectURL(new Blob([text], {type})), download: name});
    document.body.append(link);
    link.click();
    link.remove();
    return true;
  }

  /**
   * The quick check: find the law a pasted claim is about and set them side by side.
   * No model is involved.
   *
   * :param text: The pasted claim.
   * :return: What Witness.quickCheck gives.
   */
  quickCheck(text) {
    const found = Witness.quickCheck(text);
    const box = document.querySelector("#quick-result");
    if (!found.ok || !found.law) {
      box.replaceChildren(el("p", {className: "warning", text: found.reason || found.note}));
      return found;
    }
    const open = el("button", {type: "button", className: "link", text: `${found.law.law} (${found.law.jurisdiction})`});
    open.addEventListener("click", () => this.openLaw(found.law.id));
    const parts = [
      el("p", {}, el("strong", {text: "The law this looks like: "}), open),
      el("p", {text: `Status: ${found.law.status.value}, ${found.law.status.date}. ${found.law.effective.map((item) => `${item.date}: ${item.what}`).join(" · ")}`}),
    ];
    for (const date of found.dates) {
      parts.push(el("p", {}, el("span", {className: `badge ${date.in_the_law ? "v-confirmed" : "v-wrong"}`, text: date.in_the_law ? "DATE IN THE LAW" : "DATE NOT IN THE LAW"}),
        ` Your text says ${date.date}: ${date.in_the_law ? `that date is in the law (${date.what}).` : "that date is not among this law's dates in the library."}`
        + (date.later.length ? ` The law also has later dates: ${date.later.join(", ")}.` : "")));
    }
    for (const claim of found.known) {
      parts.push(el("p", {}, App.badge(claim.verdict), " Already checked: ", el("q", {text: claim.claim}), ` ${claim.why}`));
    }
    for (const quote of found.closest_words) {
      parts.push(el("p", {}, "The law's own words: ", el("q", {text: quote.text}), " ",
        el("a", {href: quote.url, rel: "noopener", target: "_blank", text: "source"}),
        el("span", {className: "fine", text: ` read ${quote.read}`})));
    }
    parts.push(el("p", {className: "fine", text: found.note}));
    box.replaceChildren(...parts);
    return found;
  }

  /**
   * Open a law and bring it into view.
   *
   * :param id: A law id.
   */
  openLaw(id) {
    this.showLaw(id);
    const detail = document.querySelector("#law-detail");
    if (detail.scrollIntoView) {
      detail.scrollIntoView({behavior: "smooth", block: "start"});
    }
    detail.focus({preventScroll: true});
  }

  /**
   * What the page shows now.
   *
   * :return: Plain data.
   */
  getState() {
    return {
      search: this.query,
      listed_law_ids: [...this.results],
      shown_law_id: this.shownId,
      read_dates: Witness.readDates(),
    };
  }

  /**
   * Search the library and list the results on the page.
   *
   * :param query: Plain words; empty shows every law.
   * :return: The search result, as Witness.searchLaws gives it.
   */
  search(query) {
    this.query = String(query || "").trim();
    let result;
    if (!this.query) {
      result = Witness.listLaws();
    } else {
      result = Witness.searchLaws(this.query);
    }
    if (result.ok) {
      this.results = result.laws.map((law) => law.id);
    } else {
      // A search with no usable words shows the whole library, with the reason above it.
      this.results = Witness.ids();
    }
    this.renderList(result.note || (result.ok ? "" : result.reason));
    return result;
  }

  /**
   * Open one law on the page.
   *
   * :param id: A law id.
   * :return: {ok: true, shown_law_id} or {ok: false, reason}.
   */
  showLaw(id) {
    const found = Witness.getLaw(id);
    if (!found.ok) {
      return found;
    }
    this.shownId = id;
    if (!this.results.includes(id)) {
      this.results = [id, ...this.results];
      this.renderList("");
    }
    this.renderLaw(found.law);
    this.markSelected();
    // Each law has its own address, so a reader can send a link to it.
    if (typeof history !== "undefined" && history.replaceState && typeof location !== "undefined") {
      history.replaceState(null, "", `${location.pathname}${location.search || ""}#law=${id}`);
    }
    return {ok: true, shown_law_id: id, law: found.law.law};
  }

  /**
   * Draw the law list.
   *
   * :param note: A line to show above it, or "".
   */
  renderList(note) {
    const list = document.querySelector("#law-list");
    const noteLine = document.querySelector("#search-note");
    noteLine.textContent = note || (this.query ? `${this.results.length} found.` : `${this.results.length} laws.`);
    list.replaceChildren();
    this.pickButtons = [];
    for (const id of this.results) {
      const law = Witness.getLaw(id).law;
      const button = el("button", {type: "button", "data-law": id, className: "law-pick"},
        el("span", {className: "law-juris", text: law.jurisdiction}),
        el("span", {className: "law-name", text: law.law}),
        el("span", {className: "law-dates", text: law.effective.map((item) => item.date).join(" · ")}));
      button.addEventListener("click", () => {
        this.showLaw(id);
        document.querySelector("#law-detail").focus();
      });
      this.pickButtons.push({id, button});
      list.append(el("li", {}, button));
    }
    this.markSelected();
  }

  /**
   * Mark the shown law in the list.
   */
  markSelected() {
    for (const pick of this.pickButtons || []) {
      pick.button.setAttribute("aria-pressed", String(pick.id === this.shownId));
    }
  }

  /**
   * Draw one law in full.
   *
   * :param law: A library entry.
   */
  renderLaw(law) {
    const detail = document.querySelector("#law-detail");
    const parts = [
      el("p", {className: "law-juris", text: law.jurisdiction}),
      el("h3", {text: law.law}),
      law.known_as.length ? el("p", {className: "fine", text: `Also called: ${Witness.alsoCalled(law).join("; ")}. These are names in common use, not always the law's own title.`}) : null,
      el("p", {className: "status", text: `${law.status.value}, ${law.status.date}${law.status.note ? `. ${law.status.note}` : ""}`}),
      law.standing === "law" ? null : el("p", {className: "warning", text: `This is not an AI law in force: ${law.standing}.`}),
      el("h4", {text: "When it applies"}),
      el("ul", {}, ...law.effective.map((item) => el("li", {}, el("strong", {text: item.date}), ` ${item.what}`, App.dateSource(item.date_source)))),
      el("h4", {text: "Who it covers"}),
      el("p", {text: law.covers}),
      el("h4", {text: "What it requires"}),
      el("ul", {}, ...(law.requires || []).map((line) => el("li", {text: line}))),
    ];
    parts.push(el("h4", {text: "What it asks you to keep or show"}), el("ul", {}, ...law.proof.map((line) => el("li", {text: line}))));
    parts.push(el("h4", {text: "Outside check"}),
      el("p", {}, App.checkBadge(law.independent_check.level), ` ${law.independent_check.what}`));
    parts.push(el("p", {className: "fine", text: `Reaches: ${law.applies_to.join("; ")}.`}));
    if (law.warning) {
      parts.push(el("p", {className: "warning", text: law.warning}));
    }
    if (law.court) {
      parts.push(el("h4", {text: "In court"}), el("p", {text: `${law.court.case}. ${law.court.order}. ${law.court.after}.`}));
    }
    parts.push(el("h4", {text: "The law's own words"}));
    const quotes = el("ul", {className: "quotes"});
    for (const quote of law.quotes) {
      quotes.append(el("li", {},
        el("q", {text: quote.text}), " ",
        el("a", {href: quote.url, rel: "noopener", target: "_blank", text: "source"}),
        el("span", {className: "fine", text: ` read ${quote.read}${quote.rechecked ? `, confirmed at the source ${quote.rechecked}` : ""}${quote.note ? `. ${quote.note}` : ""}`}),
        quote.recheck_problem ? el("div", {className: "warning", text: quote.recheck_problem}) : null));
    }
    if (!law.quotes.length) {
      quotes.append(el("li", {className: "fine", text: "No quote: nothing enacted to quote."}));
    }
    parts.push(quotes);
    if (law.claims_settled.length) {
      parts.push(el("h4", {text: "Claims checked against it"}));
      const claims = el("ul", {className: "claims-mini"});
      for (const claim of law.claims_settled) {
        claims.append(el("li", {},
          App.badge(claim.verdict), " ", el("q", {text: claim.claim}),
          el("span", {className: "fine", text: ` (${claim.seen_on}) `}), claim.why));
      }
      parts.push(claims);
    }
    if (law.not_read && law.not_read.length) {
      parts.push(el("h4", {text: "Not read, so not relied on"}), el("ul", {className: "fine"}, ...law.not_read.map((line) => el("li", {text: line}))));
    }
    const copy = el("button", {type: "button", className: "quiet", text: "Copy citation"});
    copy.addEventListener("click", () => {
      const done = App.copyText(App.citation(law));
      copy.textContent = done ? "Copied" : "Copy not available here";
    });
    const link = el("a", {href: `#law=${law.id}`, className: "fine", text: "Link to this law"});
    parts.push(el("p", {className: "law-tools"}, copy, " ", link));
    // replaceChildren would print an empty slot as the word "null": leave the empty slots out.
    detail.replaceChildren(...parts.filter(Boolean));
  }

  /**
   * A dated citation of one law, as plain text for a compliance file.
   *
   * :param law: A library entry.
   * :return: The text.
   */
  static citation(law) {
    const lines = [`${law.law} (${law.jurisdiction}). Status: ${law.status.value}, ${law.status.date}.`];
    for (const item of law.effective) {
      lines.push(`- ${item.date}: ${item.what}`);
    }
    for (const quote of law.quotes) {
      lines.push(`"${quote.text}" ${quote.url} (read ${quote.read}${quote.rechecked ? `, confirmed ${quote.rechecked}` : ""})`);
    }
    lines.push("Source: The Law Witness, by Potestas AI. Reports the law's text as read on the date shown. Not legal advice.");
    return lines.join("\n");
  }

  /**
   * Put text on the clipboard where the browser allows it.
   *
   * :param text: The text.
   * :return: True when the browser took it.
   */
  static copyText(text) {
    if (typeof navigator === "undefined" || !navigator.clipboard || !navigator.clipboard.writeText) {
      return false;
    }
    navigator.clipboard.writeText(text).catch(() => {});
    return true;
  }

  /**
   * A badge for an outside-check level.
   *
   * :param level: "required", "optional" or "none".
   * :return: The element.
   */
  static checkBadge(level) {
    const words = {required: "REQUIRED", optional: "ALLOWED, NOT REQUIRED", none: "NONE"}[level];
    return el("span", {className: `badge c-${level}`, text: words});
  }

  /**
   * Say where a date comes from, beside it.
   *
   * :param source: "quote", "rule" or "summary".
   * :return: The element, or null for a date in the law's own words.
   */
  static dateSource(source) {
    const words = {
      rule: " (from the state constitution's start-date rule, quoted below)",
      summary: " (from our summary of the source; not in a quote below)",
    }[source];
    return words ? el("span", {className: "fine", text: words}) : null;
  }

  /**
   * A verdict badge.
   *
   * :param verdict: A verdict name.
   * :return: The element.
   */
  static badge(verdict) {
    return el("span", {className: `badge v-${verdict.toLowerCase().replace(/\s+/g, "-")}`, text: verdict});
  }

  /**
   * Draw the tally, the claims table and the verdict key.
   */
  renderStatic() {
    const claims = Witness.listCheckedClaims().claims;
    const matched = (list) => list.filter((claim) => claim.verdict === "CONFIRMED").length;
    const wrong = claims.filter((claim) => claim.verdict === "WRONG").length;
    const laws = Witness.lawCount();
    document.querySelector("#tally").replaceChildren(
      el("div", {className: "stat"}, el("strong", {text: String(laws)}), el("span", {text: "laws read at the source"})),
      el("div", {className: "stat"}, el("strong", {text: `${matched(claims)} of ${claims.length}`}), el("span", {text: "claims matched the law"})),
      el("div", {className: "stat"}, el("strong", {text: String(wrong)}), el("span", {text: "flatly wrong"})));
    const recheck = Witness.recheck();
    document.querySelector("#tally-note").textContent =
      `Read on ${Witness.readDates().join(", ")}. On ${recheck.date}, ${recheck.confirmed} of ${recheck.quotes} quotes were confirmed again at their sources${recheck.changed ? `; ${recheck.changed} could not be, and say so` : ""}. We checked claims where sites disagreed, so this is not an error rate for any site.`;

    const body = document.querySelector("#claims-body");
    body.replaceChildren(...claims.map((claim) => {
      const open = el("button", {type: "button", className: "link", text: claim.law_id});
      open.addEventListener("click", () => {
        this.showLaw(claim.law_id);
        document.querySelector("#law-detail").scrollIntoView({behavior: "smooth", block: "start"});
        document.querySelector("#law-detail").focus({preventScroll: true});
      });
      return el("tr", {},
        el("td", {}, open),
        el("td", {}, el("q", {text: claim.claim})),
        el("td", {text: claim.seen_on}),
        el("td", {}, App.badge(claim.verdict)),
        el("td", {text: claim.why}));
    }));

    document.querySelector("#not-laws-list").replaceChildren(...Witness.notLaws().map((entry) => {
      const open = el("button", {type: "button", className: "link", text: entry.law});
      open.addEventListener("click", () => this.openLaw(entry.id));
      return el("li", {}, el("span", {className: "badge v-wrong", text: entry.standing.toUpperCase()}), " ", open, el("div", {text: entry.why}));
    }));

    const checks = document.querySelector("#checks-body");
    checks.replaceChildren(...Witness.outsideChecks().map((row) => {
      const open = el("button", {type: "button", className: "link", text: row.law_id});
      open.addEventListener("click", () => this.openLaw(row.law_id));
      return el("tr", {},
        el("td", {}, open, el("div", {className: "fine", text: row.jurisdiction})),
        el("td", {}, App.checkBadge(row.level)),
        el("td", {text: row.what}),
        el("td", {text: row.applies_to.join("; ")}));
    }));

    document.querySelector("#changes-list").replaceChildren(...Witness.changes().map((row) =>
      el("li", {}, el("strong", {text: row.date}), ` ${row.what}`)));

    const key = document.querySelector("#verdict-key");
    key.replaceChildren(...Object.entries(Witness.VERDICTS).flatMap(([name, meaning]) =>
      [el("dt", {}, App.badge(name)), el("dd", {text: meaning})]));
  }

  /**
   * Wire the page's own controls and draw it.
   */
  mount() {
    // Read what the address asks for before anything below changes it.
    const here = typeof location !== "undefined" ? location : {search: "", hash: ""};
    const asked = new URLSearchParams(here.search || "");
    const askedLaw = /^#law=([A-Za-z0-9-]+)$/.exec(here.hash || "");
    App.settingUp = true;
    document.querySelector("#search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.search(document.querySelector("#search-input").value);
    });
    document.querySelector("#search-clear").addEventListener("click", () => {
      document.querySelector("#search-input").value = "";
      this.search("");
    });
    const role = document.querySelector("#applies-role");
    const state = document.querySelector("#applies-state");
    role.replaceChildren(el("option", {value: "", text: "anyone"}), ...Witness.roles().map((name) => el("option", {value: name, text: name})));
    state.replaceChildren(el("option", {value: "", text: "every place in the library"}), ...Witness.jurisdictions().map((name) => el("option", {value: name, text: name})));
    const choose = () => this.applies(role.value || "", state.value || "");
    role.addEventListener("change", choose);
    state.addEventListener("change", choose);
    const note = document.querySelector("#download-note");
    document.querySelector("#report-download").addEventListener("click", () => {
      const report = Witness.report(this.role, this.state, App.todayIso());
      const saved = report.ok && App.saveFile(`ai-laws-${App.todayIso()}.md`, report.text, "text/markdown");
      note.textContent = saved ? "Saved. The file was made in your browser; nothing was sent." : "Your browser could not save the file.";
    });
    document.querySelector("#calendar-download").addEventListener("click", () => {
      const listed = Witness.listLaws(this.state, this.role);
      const ids = new Set(listed.ok ? listed.laws.map((law) => law.id) : []);
      const rows = Witness.upcoming(App.todayIso(), this.role).filter((row) => ids.has(row.law_id));
      const saved = rows.length && App.saveFile(`ai-law-dates-${App.todayIso()}.ics`, Witness.calendar(rows, App.todayIso()), "text/calendar");
      note.textContent = saved ? `Saved ${rows.length} dates. Open the file to add them to your calendar.` : "No date ahead for this choice.";
    });
    // Sample questions: a click puts one in the chat's box, ready to send or edit.
    document.querySelector("#try-list").replaceChildren(...App.SAMPLES.map((sample) => {
      const chip = el("button", {type: "button", className: "chip", text: sample});
      chip.addEventListener("click", () => {
        const box = document.querySelector("#ns-input");
        if (box) {
          box.value = sample;
          box.focus();
        } else {
          document.querySelector("#quick-input").value = sample;
          document.querySelector("#quick-input").focus();
        }
      });
      return chip;
    }));
    this.renderNextDate();
    // How another agent site calls this one, with this site's own address filled in.
    const siteAddress = new URL("./", document.baseURI).href.replace(/\/$/, "");
    document.querySelector("#call-sample").textContent = App.callSample(siteAddress);
    const themeSelect = document.querySelector("#compare-theme");
    themeSelect.replaceChildren(...Witness.themes().map((row) => el("option", {value: row.theme, text: `${row.theme} (${row.laws})`})));
    themeSelect.addEventListener("change", () => this.compare(themeSelect.value));
    document.querySelector("#compare-download").addEventListener("click", () => {
      const compared = Witness.compare(this.theme, App.todayIso());
      const saved = compared.ok && App.saveFile(`ai-laws-compared-${App.todayIso()}.csv`, Witness.csv(compared), "text/csv");
      document.querySelector("#compare-note").textContent = saved ? "Saved. The file was made in your browser; nothing was sent." : "Your browser could not save the file.";
    });
    this.compare(Witness.themes()[0].theme);
    document.querySelector("#quick-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.quickCheck(document.querySelector("#quick-input").value);
    });
    this.renderStatic();
    this.search("");
    this.applies("", "");
    // The address can name a view, so a reader can send it: ?who=insurer&where=Colorado
    // for what applies, ?subject=mental+health for a comparison, #law=TX-HB149 for a law.
    App.settingUp = false;
    {
      const who = Witness.role(asked.get("who") || "") || "";
      const where = Witness.jurisdictions().find((name) => name.toLowerCase() === (asked.get("where") || "").toLowerCase()) || "";
      if (who || where) {
        role.value = who;
        state.value = where;
        this.applies(who, where);
      }
      const subject = asked.get("subject");
      if (subject && Witness.compare(subject, App.todayIso()).ok) {
        themeSelect.value = this.compare(subject).theme;
      }
      // ?claim=... runs the quick check on it, so a link can carry a claim.
      const claim = (asked.get("claim") || "").slice(0, 600);
      if (claim) {
        document.querySelector("#quick-input").value = claim;
        this.quickCheck(claim);
      }
      if (askedLaw && Witness.getLaw(askedLaw[1]).ok) {
        // A link to a law lands on the law.
        this.openLaw(askedLaw[1]);
      }
    }
  }
}

App.page = new App();
if (typeof document !== "undefined" && document.querySelector("#law-list")) {
  App.page.mount();
}
