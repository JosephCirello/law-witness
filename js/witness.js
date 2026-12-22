// The Law Witness library: search it, read a law, list what was checked.
// Pure data and rules, no page. The page (js/app.js) and the bridge that other agent
// sites call (bridge/bridge-actions.js) both use this one module, so they answer alike.
import { LIBRARY } from "./library-data.js";

/**
 * Reads the library. Every fact in it was read on a government's own page, with the URL
 * and the date. Nothing here judges a claim: the agent compares a claim with the law's
 * own words, and the page shows them side by side.
 */
export class Witness {
  /**
   * The verdicts, and what each one means.
   */
  static VERDICTS = {
    "CONFIRMED": "The law's own words say it, as of the date read.",
    "WRONG": "The law's own words say otherwise, and always did.",
    "OUT OF DATE": "It was true once; a later law or date replaced it.",
    "IMPRECISE": "Right in part; a date or a scope is off.",
    "CANNOT SETTLE": "The source that would settle it was not read.",
    "NOT IN THE LIBRARY": "There is no entry for it here. The Law Witness never guesses.",
  };

  /**
   * Every law id, for input schemas.
   *
   * :return: The ids in library order.
   */
  static ids() {
    return LIBRARY.laws.map((law) => law.id);
  }

  /**
   * The last re-check of every quote against its source.
   *
   * :return: {date, quotes, confirmed, changed}.
   */
  static recheck() {
    return {...LIBRARY.recheck};
  }

  /**
   * What changed in the library, newest first.
   *
   * :return: A list of {date, what}.
   */
  static changes() {
    return LIBRARY.changes.map((row) => ({...row}));
  }

  /**
   * The dates the library was read on.
   *
   * :return: A list of ISO dates.
   */
  static readDates() {
    return [...LIBRARY.read_dates];
  }

  /**
   * One short line per law, for lists.
   *
   * :param law: A library entry.
   * :return: The summary.
   */
  static summary(law) {
    return {
      id: law.id,
      law: law.law,
      jurisdiction: law.jurisdiction,
      status: law.status.value,
      status_date: law.status.date,
      effective: law.effective.map((item) => `${item.date}: ${item.what}`),
      covers: law.covers,
      applies_to: law.applies_to,
      themes: law.themes,
      independent_check: law.independent_check.level,
      standing: law.standing,
      known_as: Witness.alsoCalled(law),
    };
  }

  /**
   * The source addresses of some laws, or of the whole library.
   *
   * :param lawIds: Optional. The ids of the laws; left out, every law.
   * :return: A Set of addresses.
   */
  static sourcesOf(lawIds) {
    const laws = Array.isArray(lawIds) ? LIBRARY.laws.filter((law) => lawIds.includes(law.id)) : LIBRARY.laws;
    return new Set(laws.flatMap((law) => [
      ...law.quotes.map((quote) => quote.url),
      ...(law.related ? [law.related.url] : []),
    ]));
  }

  /**
   * The one source address a garbled address was most likely meant to be, if there is one.
   * The same address in another letter case counts, and so does a difference of up to three
   * letters or marks, but only when no second source is as close and every digit matches.
   *
   * :param link: The address as written in an answer.
   * :param sources: The library's source addresses to compare with.
   * :return: The source address, or null when none or more than one is close.
   */
  static closestLink(link, sources) {
    const distance = (a, b) => {
      if (Math.abs(a.length - b.length) > 3) {
        return 99;
      }
      let row = Array.from({length: b.length + 1}, (unused, index) => index);
      for (let i = 1; i <= a.length; i += 1) {
        const next = [i];
        for (let j = 1; j <= b.length; j += 1) {
          next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        row = next;
      }
      return row[b.length];
    };
    // A different number is a different page (section 22601 is not section 22603), so the
    // digits must be the same, in the same order. Only letters and marks may differ.
    const digits = (text) => text.replace(/\D/g, "");
    const written = link.toLowerCase();
    const scored = [...new Set(sources)].filter((source) => digits(source) === digits(link))
      .map((source) => ({source, far: distance(written, source.toLowerCase())})).filter((item) => item.far <= 3);
    scored.sort((a, b) => a.far - b.far);
    if (!scored.length || (scored.length > 1 && scored[1].far === scored[0].far)) {
      return null;
    }
    return scored[0].source;
  }

  /**
   * The names in common use for a law, as text. A name that is not in the law's text says so.
   *
   * :param law: A library entry.
   * :return: A list of names.
   */
  static alsoCalled(law) {
    return (law.known_as || []).map((item) => (item.in_the_law ? item.name : `${item.name} (a label: not in the law's text)`));
  }

  /**
   * A text made plain for matching a name inside it: lower case, no possessives, single spaces.
   *
   * :param text: Any text.
   * :return: The text, padded with one space at each end.
   */
  static phrase(text) {
    const plain = String(text || "").toLowerCase().replace(/['\u2019]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return ` ${plain} `;
  }

  /**
   * List the laws, optionally for one jurisdiction.
   *
   * :param jurisdiction: Optional, such as "Colorado". Matched without case.
   * :return: {ok: true, laws} or {ok: false, reason}.
   */
  static listLaws(jurisdiction, who, theme) {
    let laws = LIBRARY.laws;
    if (theme) {
      const compared = Witness.compare(theme, "9999-12-31");
      if (!compared.ok) {
        return compared;
      }
      laws = laws.filter((law) => law.themes.includes(compared.theme));
    }
    if (who) {
      const role = Witness.role(who);
      if (!role) {
        return {ok: false, reason: `Unknown role "${Witness.short(who)}". Roles: ${LIBRARY.roles.join("; ")}.`};
      }
      laws = laws.filter((law) => law.applies_to.includes(role));
    }
    if (jurisdiction) {
      const wanted = jurisdiction.trim().toLowerCase();
      laws = laws.filter((law) => law.jurisdiction.toLowerCase().includes(wanted));
      if (!laws.length) {
        return {
          ok: false,
          reason: `NOT IN THE LIBRARY: no law for "${Witness.short(jurisdiction)}"${who ? " and that role" : ""}. Jurisdictions held: ${Witness.jurisdictions().join(", ")}.`,
        };
      }
    }
    // Only a law in force or enacted counts as a law that reaches someone. A pending bill,
    // a bill that was not enacted, or an act with no AI provision is listed apart.
    const real = laws.filter((law) => law.standing === "law");
    const others = laws.filter((law) => law.standing !== "law");
    const result = {ok: true, read_dates: Witness.readDates(), quotes_rechecked_at_source: LIBRARY.recheck.date, laws: real.map(Witness.summary)};
    if (others.length) {
      result.not_laws = others.map(Witness.summary);
      result.note = "not_laws are entries for bills that are pending, were not enacted, or hold no AI provision: say so, and never count them as laws that apply.";
    }
    return result;
  }

  /**
   * The subjects a reader can compare across states, with how many laws each holds.
   *
   * :return: A list of {theme, laws}.
   */
  static themes() {
    return LIBRARY.themes
      .map((theme) => ({theme, laws: LIBRARY.laws.filter((law) => law.standing === "law" && law.themes.includes(theme)).length}))
      .filter((row) => row.laws > 0);
  }

  /**
   * One subject across every place in the library: each law's rule, start, proof and
   * outside check on one row, with its source. Bills that are not laws are listed apart.
   *
   * :param theme: A theme from Witness.themes(), or a few words of one.
   * :param today: An ISO date, to say whether a law has started.
   * :return: {ok: true, theme, rows, not_laws} or {ok: false, reason}.
   */
  static compare(theme, today) {
    const said = String(theme || "").trim().toLowerCase();
    const match = LIBRARY.themes.find((name) => name.toLowerCase() === said)
      || LIBRARY.themes.find((name) => said && name.toLowerCase().includes(said))
      || LIBRARY.themes.find((name) => said && Witness.words(said).some((word) => word.length > 3 && name.toLowerCase().includes(word)));
    if (!match) {
      return {ok: false, reason: `No such subject. Subjects: ${LIBRARY.themes.join("; ")}.`};
    }
    const rows = [];
    const others = [];
    for (const law of LIBRARY.laws) {
      if (!law.themes.includes(match)) {
        continue;
      }
      if (law.standing !== "law") {
        others.push({id: law.id, jurisdiction: law.jurisdiction, law: law.law, standing: law.standing, why: law.warning || law.requires[0]});
        continue;
      }
      const first = law.effective.map((item) => item.date).sort()[0] || law.status.date;
      const source = law.quotes[0];
      rows.push({
        id: law.id,
        jurisdiction: law.jurisdiction,
        law: law.law,
        starts: first,
        started: first <= today,
        rule: law.requires[0],
        proof: law.proof[0],
        outside_check: law.independent_check.level,
        outside_check_what: law.independent_check.what,
        quote: source ? source.text : "",
        source: source ? source.url : "",
        read: source ? source.read : "",
      });
    }
    rows.sort((a, b) => a.jurisdiction.localeCompare(b.jurisdiction) || a.id.localeCompare(b.id));
    return {ok: true, theme: match, rows, not_laws: others};
  }

  /**
   * A comparison as a CSV file a spreadsheet opens.
   *
   * :param compared: What Witness.compare returned.
   * :return: The file's text.
   */
  static csv(compared) {
    const cell = (value) => {
      const text = String(value ?? "");
      // A cell starting with =, +, - or @ would run as a formula in a spreadsheet.
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const head = ["Place", "Law", "Starts", "Started", "The rule", "What it asks you to keep or show", "Outside check", "The law's own words", "Source", "Read"];
    const lines = [head.map(cell).join(",")];
    for (const row of compared.rows) {
      lines.push([row.jurisdiction, row.law, row.starts, row.started ? "yes" : "not yet", row.rule, row.proof, `${row.outside_check}: ${row.outside_check_what}`, row.quote, row.source, row.read].map(cell).join(","));
    }
    lines.push("", cell(`From The Law Witness, by Potestas AI. Subject: ${compared.theme}. Reports each law's text as read on the date shown. Not legal advice. The library does not hold every law.`));
    return lines.join("\r\n") + "\r\n";
  }

  /**
   * How many entries are laws in force or enacted.
   *
   * :return: The count.
   */
  static lawCount() {
    return LIBRARY.laws.filter((law) => law.standing === "law").length;
  }

  /**
   * Entries for bills described as AI laws that are not: pending, not enacted, or
   * enacted with no AI provision.
   *
   * :return: A list of {id, law, jurisdiction, standing, why}.
   */
  static notLaws() {
    return LIBRARY.laws
      .filter((law) => law.standing !== "law")
      .map((law) => ({id: law.id, law: law.law, jurisdiction: law.jurisdiction, standing: law.standing, why: law.warning || law.requires[0]}));
  }

  /**
   * The roles a law can reach, as the library names them.
   *
   * :return: The role names.
   */
  static roles() {
    return [...LIBRARY.roles];
  }

  /**
   * Match what a visitor or an agent calls themselves to one of the library's roles.
   *
   * :param who: Such as "hospital", "insurer", "vendor", "employer" or "auditor".
   * :return: The role name, or null.
   */
  static role(who) {
    const said = String(who || "").toLowerCase();
    const hints = [
      [/hospital|clinic|provider|physician|doctor|nurse|health system|practice/, "Hospital or clinic"],
      [/insur|payer|payor|health plan|utilization|reviewer|carrier/, "Health insurer or reviewer"],
      [/developer|vendor|builder|startup|lab|model maker|software/, "AI developer or vendor"],
      [/employer|hiring|hr\b|recruit/, "Employer"],
      [/audit|verif|evaluator|tester|assessor/, "AI auditor"],
    ];
    const exact = LIBRARY.roles.find((role) => role.toLowerCase() === said);
    if (exact) {
      return exact;
    }
    const hit = hints.find(([pattern]) => pattern.test(said));
    return hit ? hit[1] : null;
  }

  /**
   * The next date on which anything in the library starts or changes, and everything that
   * does so on that day.
   *
   * :param today: An ISO date.
   * :return: {date, days, rows, laws, places}, or null when nothing is ahead.
   */
  static nextDate(today) {
    const ahead = Witness.upcoming(today, "");
    if (!ahead.length) {
      return null;
    }
    const rows = ahead.filter((row) => row.date === ahead[0].date);
    return {
      date: rows[0].date,
      days: rows[0].days,
      rows,
      laws: [...new Set(rows.map((row) => row.law_id))].length,
      places: [...new Set(rows.map((row) => row.jurisdiction))].sort(),
    };
  }

  /**
   * The clock: every date a law starts or changes, from a given day on, soonest first.
   *
   * :param today: An ISO date, such as "2026-12-21".
   * :param who: Optional role, to keep only laws that reach it.
   * :return: A list of {date, days, law_id, law, jurisdiction, what, date_source}.
   */
  static upcoming(today, who) {
    const role = who ? Witness.role(who) : null;
    const start = Date.parse(`${today}T00:00:00Z`);
    const rows = [];
    for (const law of LIBRARY.laws) {
      if (law.standing !== "law" || (role && !law.applies_to.includes(role))) {
        continue;
      }
      for (const item of law.effective) {
        const at = Date.parse(`${item.date}T00:00:00Z`);
        if (at >= start) {
          rows.push({
            date: item.date,
            days: Math.round((at - start) / 86400000),
            law_id: law.id,
            law: law.law,
            jurisdiction: law.jurisdiction,
            what: item.what,
            date_source: item.date_source,
          });
        }
      }
    }
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.law_id.localeCompare(b.law_id));
    return rows;
  }

  /**
   * The laws that ask for a check by someone outside, or allow one.
   *
   * :return: A list of {law_id, law, jurisdiction, level, what, applies_to}, required first.
   */
  static outsideChecks() {
    const order = {required: 0, optional: 1};
    return LIBRARY.laws
      .filter((law) => law.standing === "law" && law.independent_check.level !== "none")
      .map((law) => ({
        law_id: law.id,
        law: law.law,
        jurisdiction: law.jurisdiction,
        level: law.independent_check.level,
        what: law.independent_check.what,
        applies_to: law.applies_to,
      }))
      .sort((a, b) => order[a.level] - order[b.level] || a.law_id.localeCompare(b.law_id));
  }

  /**
   * A report of what applies to one kind of reader in one place, as plain Markdown text
   * for a compliance file: each law with its dates, proof, outside check and the law's own
   * words with links, then the dates ahead.
   *
   * :param who: A role or a word for one, or "".
   * :param jurisdiction: A place, or "".
   * :param today: An ISO date, for the clock and the report's date.
   * :return: {ok: true, text, laws} or {ok: false, reason}.
   */
  static report(who, jurisdiction, today) {
    const found = Witness.listLaws(jurisdiction || "", who || "");
    if (!found.ok) {
      return found;
    }
    const role = who ? Witness.role(who) : "";
    const lines = [
      "# AI laws that reach you: a dated list",
      "",
      `For: ${role || "anyone"}. Place: ${jurisdiction || "every place in the library"}. Made ${today} from The Law Witness, by Potestas AI.`,
      `The library was read on ${Witness.readDates().join(", ")}; its quotes were last confirmed at their sources on ${LIBRARY.recheck.date}.`,
      "This reports what each law's text said on the date read. It is not legal advice, and the library does not hold every law.",
      "",
    ];
    const ids = new Set(found.laws.map((law) => law.id));
    const clock = Witness.upcoming(today, role).filter((row) => ids.has(row.law_id));
    lines.push("## Dates ahead", "");
    if (!clock.length) {
      lines.push("None in the library for this choice.", "");
    }
    for (const row of clock) {
      lines.push(`- ${row.date} (in ${row.days} days): ${row.law_id}, ${row.what}`);
    }
    if (found.not_laws) {
      lines.push("", "## Described as AI laws, but not", "");
      for (const other of found.not_laws) {
        const entry = LIBRARY.laws.find((item) => item.id === other.id);
        lines.push(`- ${entry.law} (${entry.standing}): ${entry.warning || entry.requires[0]}`);
      }
    }
    lines.push("", "## The laws", "");
    for (const summary of found.laws) {
      const law = LIBRARY.laws.find((item) => item.id === summary.id);
      lines.push(`### ${law.law}`, "", `${law.jurisdiction}. Status: ${law.status.value}, ${law.status.date}.`, "");
      lines.push("When it applies:");
      for (const item of law.effective) {
        lines.push(`- ${item.date}: ${item.what} (date from: ${item.date_source})`);
      }
      lines.push("", `Who it covers: ${law.covers}`, "", "What it asks you to keep or show:");
      for (const proof of law.proof) {
        lines.push(`- ${proof}`);
      }
      lines.push("", `Outside check: ${law.independent_check.level}. ${law.independent_check.what}`, "", "The law's own words:");
      for (const quote of law.quotes) {
        lines.push(`- "${quote.text}" ${quote.url} (read ${quote.read}${quote.rechecked ? `, confirmed ${quote.rechecked}` : ""})`);
      }
      if (law.not_read && law.not_read.length) {
        lines.push("", `Not read, so not relied on: ${law.not_read.join("; ")}.`);
      }
      lines.push("");
    }
    return {ok: true, text: lines.join("\n"), laws: found.laws.length};
  }

  /**
   * The dates ahead as a calendar file (iCalendar), one all-day event each.
   *
   * :param rows: Rows from Witness.upcoming.
   * :param today: An ISO date, for the file's stamp.
   * :return: The file's text.
   */
  static calendar(rows, today) {
    const stamp = `${today.replace(/-/g, "")}T000000Z`;
    const clean = (text) => String(text).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, " ");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Potestas AI//The Law Witness//EN", "CALSCALE:GREGORIAN"];
    for (const row of rows) {
      const day = row.date.replace(/-/g, "");
      const next = new Date(Date.parse(`${row.date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${row.law_id}-${day}@law-witness`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day}`,
        `DTEND;VALUE=DATE:${next}`,
        `SUMMARY:${clean(`${row.jurisdiction}: ${row.law_id}`)}`,
        `DESCRIPTION:${clean(`${row.what}. ${row.law}. From The Law Witness (library read ${Witness.readDates().join(", ")}). A law can change: read the source before acting. Not legal advice.`)}`,
        "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }

  /**
   * A lookup with no model: find the law a claim is about, set the claim's dates beside
   * the law's dates, and show any claim already checked that reads like it. It gives no
   * verdict of its own.
   *
   * :param text: The claim, as pasted.
   * :return: {ok: true, law, dates, known, note} or {ok: false, reason}.
   */
  static quickCheck(text) {
    const found = Witness.searchLaws(text);
    if (!found.ok) {
      return found;
    }
    if (!found.laws.length) {
      return {ok: true, law: null, dates: [], known: [], note: found.note};
    }
    const law = LIBRARY.laws.find((item) => item.id === found.laws[0].id);
    const lawDates = [{date: law.status.date, what: `status: ${law.status.value}`}, ...law.effective.map((item) => ({date: item.date, what: item.what}))];
    const dates = Witness.datesIn(text).map((date) => {
      const hit = lawDates.find((item) => item.date === date);
      // A date can be in the law and still not be the last word: the later dates are listed.
      const later = law.effective.map((item) => item.date).filter((other) => other > date);
      return {date, in_the_law: Boolean(hit), what: hit ? hit.what : "not among this law's dates in the library", later: hit ? later : []};
    });
    const claimWords = new Set(Witness.words(text));
    const known = [];
    for (const claim of law.claims_settled) {
      const words = Witness.words(claim.claim);
      const shared = words.filter((word) => claimWords.has(word)).length;
      // The same claim, by its words or by a date it shares with the pasted text.
      const sameDate = Witness.datesIn(claim.claim).some((date) => dates.some((item) => item.date === date));
      if (sameDate || (words.length && shared / words.length >= 0.6)) {
        known.push(claim);
      }
    }
    // The law's words that bear on the pasted text come first: a quote that writes a date the
    // text gives, then a quote that writes one of the law's start dates, then the rest.
    const asked = new Set(dates.map((item) => item.date));
    const starts = new Set(law.effective.map((item) => item.date));
    const rank = (quote) => {
      const written = Witness.datesIn(quote.text);
      return written.some((date) => asked.has(date)) ? 0 : written.some((date) => starts.has(date)) ? 1 : 2;
    };
    // With no date in the text, the quote that shares the most words with it comes first.
    const shares = (quote) => Witness.words(quote.text).filter((word) => claimWords.has(word)).length;
    const ranked = law.quotes.map((quote, index) => ({quote, index, rank: rank(quote), shares: shares(quote)}));
    const closest = (asked.size
      ? ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).filter((item, index) => index === 0 || item.rank < 2)
      : ranked.sort((a, b) => b.shares - a.shares || a.index - b.index).filter((item, index) => index === 0 || item.shares > 0))
      .slice(0, 2)
      .map((item) => item.quote);
    return {
      ok: true,
      law: {id: law.id, law: law.law, jurisdiction: law.jurisdiction, status: law.status, effective: law.effective, quotes: law.quotes},
      closest_words: closest,
      other_laws: found.laws.slice(1, 4).map((item) => item.id),
      dates,
      known,
      note: "A lookup, not a verdict: the law's dates and words are beside your text for you to compare. Ask the Law Witness for a verdict.",
    };
  }

  /**
   * Text made comparable: lower case, straight quotes and dashes, no Markdown marks,
   * single spaces, no punctuation at the ends.
   *
   * :param text: Any text.
   * :return: The plain text.
   */
  static plain(text) {
    return String(text)
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/[*_`]/g, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s"'.,;:]+|[\s"'.,;:]+$/g, "")
      .trim();
  }

  /**
   * Audit an answer against the library with fixed rules, no model: every date, every
   * dollar amount, every line shown as the law's own words and every link in it must be
   * in the library (or in what the visitor wrote). It judges nothing else: not the
   * verdict, not the reasoning.
   *
   * :param answer: The answer's text, as Markdown.
   * :param said: Everything the visitor wrote in this chat, so their own dates and words pass.
   * :param lawIds: Optional. The ids of the laws read for the answer. When given, the answer
   *   is checked against those laws alone; when left out, against the whole library.
   * :return: {checked: {dates, amounts, quote_lines, links}, problems: [{kind, text, say}]}.
   */
  static audit(answer, said, lawIds) {
    const text = String(answer || "");
    const visitor = String(said || "");
    // Given the laws that were read for the answer, it is checked against those alone: a
    // date that belongs to some other law in the library is not support for this one.
    const scoped = Array.isArray(lawIds);
    const laws = scoped ? LIBRARY.laws.filter((law) => lawIds.includes(law.id)) : LIBRARY.laws;
    const whole = JSON.stringify(scoped ? laws : LIBRARY);
    const where = scoped ? "the laws read for this answer" : "the library";
    const problems = [];

    // Dates: in the library, in the visitor's words, or one day either side of a library
    // date (the last day before a law starts is worked out, not invented).
    const known = new Set([...Witness.datesIn(whole), ...Witness.datesIn(visitor)]);
    const near = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    const dates = Witness.datesIn(text);
    for (const date of dates) {
      if (!known.has(date) && !known.has(near(date, 1)) && !known.has(near(date, -1))) {
        problems.push({kind: "date", text: date, say: `The date ${date} is not in ${where}.`});
      }
    }
    // A date glued to more digits, such as 2021-09-09-07, is a slip even when its start is real.
    for (const slip of text.match(/\b20\d\d-\d\d-\d\d-\d+\b/g) || []) {
      if (!problems.some((problem) => slip.startsWith(problem.text))) {
        problems.push({kind: "date", text: slip, say: `"${slip}" is not a date in ${where}.`});
      }
    }

    // Dollar amounts: "$1 million" and "$1M" are the same figure.
    // "$50 to $100 million" and "$50\u2013$100 million": the first figure takes the unit of the second.
    const spread = (source) => source.replace(/\$(\d[\d,.]*)(\s?(?:\u2013|\u2014|-|to|and)\s?\$\d[\d,.]*\s?(million|billion)\b)/gi, "$$$1 $3$2");
    const money = (source) => (spread(source).match(/\$\s?\d[\d,.]*(\s?(million|billion|m|k)\b)?/gi) || [])
      .map((figure) => figure.replace(/\s+/g, "").toLowerCase().replace(/[.,]$/, "").replace(/million$/, "m").replace(/billion$/, "b")
        .replace(/^\$(\d+),000,000,000$/, "$$$1b").replace(/^\$(\d+),000,000$/, "$$$1m"));
    const knownMoney = new Set([...money(whole), ...money(visitor)]);
    const amounts = money(text);
    for (const amount of amounts) {
      if (!knownMoney.has(amount)) {
        problems.push({kind: "amount", text: amount, say: `The amount ${amount} is not in ${where}.`});
      }
    }

    // Lines shown as the law's own words (a quote block) must be a library quote.
    const lawWords = laws.flatMap((law) => [
      ...law.quotes.map((quote) => Witness.plain(quote.text)),
      ...[...JSON.stringify(law).matchAll(/'([^']{12,300})'/g)].map((match) => Witness.plain(match[1])),
    ]);
    const blockLines = text.split("\n").filter((line) => /^\s*>/.test(line)).map((line) => line.replace(/^\s*>\s*/, ""));
    let quoteLines = 0;
    for (const line of blockLines) {
      const hasQuote = /["\u201c][^"\u201d]+["\u201d]/.test(line);
      if (!hasQuote && /https?:\/\/|^\s*(\u2014|-|source\b)|\bsource\b.*\bread 20\d\d|\bsame (url|source|link)\b/i.test(line)) {
        continue;
      }
      // A note on where the words came from, such as "(enrolled act, read 2026-12-21)".
      if (!hasQuote && (/\bread 20\d\d-\d\d-\d\d\b/.test(line) || /^\s*\([^()]*\)\s*$/.test(line))) {
        continue;
      }
      const inner = Witness.plain((line.match(/["\u201c]([^"\u201d]+)["\u201d]/) || [null, line])[1]);
      if (inner.length <= 3) {
        continue;
      }
      quoteLines += 1;
      if (!lawWords.some((words) => words.includes(inner) || inner.includes(words))) {
        problems.push({kind: "quote", text: line.trim().slice(0, 160), say: `A line shown as the law's own words is not a quote in ${where}.`});
      }
    }

    // Links: only the library's own sources, this site, or links the visitor gave.
    const sources = Witness.sourcesOf(scoped ? lawIds : undefined);
    const links = [...new Set((text.match(/https?:\/\/[^\s)>\]"']+/g) || []).map((link) => link.replace(/[.,;:]+$/, "")))];
    const here = typeof location !== "undefined" && location.origin ? location.origin : null;
    for (const link of links) {
      const ours = /^https:\/\/(www\.)?potestasai\.com\b/.test(link) || (here && link.startsWith(`${here}/`));
      if (!sources.has(link) && !ours && !visitor.includes(link)) {
        // A model can garble an address by a character or two. When exactly one source is
        // that close, it is named, so the reader is not left with a dead link.
        const closest = Witness.closestLink(link, [...sources]);
        const say = scoped ? "A link in the answer is not a source of the laws read for it." : "A link in the answer is not one of the library's sources.";
        problems.push({kind: "link", text: link, closest, say: closest ? `${say} The library's link is ${closest}` : say});
      }
    }

    // A visitor who wrote in plain English gets an answer in it: a small model can drift
    // into another script.
    const otherScript = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff]/g;
    const strays = (text.match(otherScript) || []).length;
    const letters = (text.match(/\p{L}/gu) || []).length;
    // Five stray characters, or a reply that is mostly in another script however short it is.
    if (visitor && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff]/.test(visitor) && (strays >= 5 || (strays && strays / Math.max(letters, 1) > 0.3))) {
      problems.push({kind: "language", text: "", say: "Part of this answer is not in the language you wrote in. Ask again."});
    }
    // A model can return next to nothing. A reply this short is not an answer.
    if (text.trim().length < 20) {
      problems.push({kind: "empty", text: text.trim(), say: "The assistant returned almost nothing. Ask again."});
    }

    return {checked: {dates: dates.length, amounts: amounts.length, quote_lines: quoteLines, links: links.length}, problems};
  }

  /**
   * Every date written in a text, as ISO dates.
   *
   * :param text: Any text.
   * :return: A list of YYYY-MM-DD strings.
   */
  static datesIn(text) {
    const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    const found = new Set(String(text).match(/\b20\d\d-\d\d-\d\d\b/g) || []);
    const long = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/gi;
    for (const match of String(text).matchAll(long)) {
      found.add(`${match[3]}-${String(months.indexOf(match[1].toLowerCase()) + 1).padStart(2, "0")}-${match[2].padStart(2, "0")}`);
    }
    const slashed = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/g;
    for (const match of String(text).matchAll(slashed)) {
      found.add(`${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`);
    }
    return [...found];
  }

  /**
   * The jurisdictions the library holds.
   *
   * :return: Sorted names.
   */
  static jurisdictions() {
    return [...new Set(LIBRARY.laws.map((law) => law.jurisdiction))].sort();
  }

  /**
   * One law in full: dates, duties, the law's own words with URL and date read, what was
   * not read, and the claims already checked against it.
   *
   * :param id: A law id from listLaws or searchLaws.
   * :return: {ok: true, law} or {ok: false, reason}.
   */
  static getLaw(id) {
    const law = LIBRARY.laws.find((item) => item.id === id);
    if (!law) {
      return {ok: false, reason: `NOT IN THE LIBRARY: no law with id "${id}".`};
    }
    return {
      ok: true,
      how_to_quote: "Only the text in law.quotes is the law's own words: quote that, with its url and read date. A law's standing says whether it is a law in force or enacted (\"law\"), pending, not enacted, or an act with no AI provision: say so plainly when it is not \"law\". Everything else (covers, requires, proof, independent_check, audit, warning, effective) is a summary in the library's words: give it in plain words, never in quotation marks or a quote block. Each date has a date_source: 'quote' (the law's words write it), 'rule' (worked out from a quoted rule, such as California's constitutional start date: say so), or 'summary' (only the library's summary of a source it read, not in a quote: when the verdict turns on it, say so). known_as lists names in common use for the law: they are not always its own title, and one marked in_the_law false is a label that is not in the law's text.",
      law: structuredClone(law),
      verdicts: Witness.VERDICTS,
    };
  }

  /**
   * Find laws by words, such as a state, a bill number or a subject. A word the law's own
   * text does not use, such as "AI" for a law that says "automated processing", still finds
   * it through the entry's topics.
   *
   * :param query: Plain words.
   * :return: {ok: true, laws} with the best matches first, or {ok: false, reason}.
   */
  static searchLaws(query) {
    const words = Witness.words(query);
    if (!words.length) {
      return {ok: false, reason: "Give a state, a bill number or a subject to search for."};
    }
    const lowered = ` ${String(query).toLowerCase()} `;
    // A state the visitor names limits the search to it; a state the library does not hold
    // is said plainly, never answered with another state's law.
    const held = Witness.jurisdictions();
    const named = Witness.STATES.filter((state) => lowered.includes(` ${state} `) || lowered.includes(` ${state},`) || lowered.includes(` ${state}'`) || lowered.includes(` ${state}?`));
    const namedHeld = named.filter((state) => held.some((name) => name.toLowerCase().startsWith(state)));
    const namedMissing = named.filter((state) => !namedHeld.includes(state));
    if (namedMissing.length && !namedHeld.length) {
      return {
        ok: true,
        laws: [],
        note: `NOT IN THE LIBRARY: no law for ${namedMissing.join(", ")}. Jurisdictions held: ${held.join(", ")}.`,
      };
    }
    let pool = LIBRARY.laws;
    if (namedHeld.length) {
      pool = pool.filter((law) => namedHeld.some((state) => law.jurisdiction.toLowerCase().startsWith(state)));
    }
    const docs = LIBRARY.laws.map((law) => ({law, tokens: Witness.tokens(law)}));
    const asked = Witness.phrase(query);
    const scored = [];
    for (const doc of docs) {
      if (!pool.includes(doc.law)) {
        continue;
      }
      let score = 0;
      for (const word of words) {
        if (doc.tokens.has(word)) {
          const frequency = docs.filter((other) => other.tokens.has(word)).length;
          score += Math.log(1 + docs.length / frequency);
        }
      }
      // A law asked for by a name in common use ("the Colorado AI Act") comes first.
      if ((doc.law.known_as || []).some((item) => asked.includes(Witness.phrase(item.name)))) {
        score += 100;
      }
      if (score) {
        scored.push({score, law: doc.law});
      }
    }
    scored.sort((a, b) => b.score - a.score);
    if (!scored.length && namedHeld.length) {
      return {ok: true, laws: pool.map(Witness.summary)};
    }
    if (!scored.length) {
      return {
        ok: true,
        laws: [],
        note: `NOT IN THE LIBRARY: nothing matches "${Witness.short(query)}". Jurisdictions held: ${held.join(", ")}.`,
      };
    }
    const result = {ok: true, laws: scored.slice(0, 6).map((item) => Witness.summary(item.law))};
    if (namedMissing.length) {
      result.note = `NOT IN THE LIBRARY: no law for ${namedMissing.join(", ")}.`;
    }
    return result;
  }

  /**
   * A query as it is echoed back: at most 80 characters.
   *
   * :param query: What the visitor typed.
   * :return: The text to show.
   */
  static short(query) {
    const text = String(query || "").trim();
    return text.length > 80 ? `${text.slice(0, 80)}…` : text;
  }

  /**
   * US state names, lower case, so a named state the library lacks is reported.
   */
  static STATES = ["alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington", "west virginia", "wisconsin", "wyoming"];

  /**
   * The search words of one law, as a set, so "ai" matches the word and not "claims".
   *
   * :param law: A library entry.
   * :return: A set of lower-case words.
   */
  static tokens(law) {
    return new Set(Witness.words(Witness.haystack(law)));
  }

  /**
   * Every claim already checked, optionally for one law.
   *
   * :param id: Optional law id.
   * :return: {ok: true, claims} or {ok: false, reason}.
   */
  static listCheckedClaims(id) {
    const laws = id ? LIBRARY.laws.filter((law) => law.id === id) : LIBRARY.laws;
    if (id && !laws.length) {
      return {ok: false, reason: `NOT IN THE LIBRARY: no law with id "${id}".`};
    }
    const claims = [];
    for (const law of laws) {
      for (const claim of law.claims_settled) {
        claims.push({law_id: law.id, jurisdiction: law.jurisdiction, ...claim});
      }
    }
    return {ok: true, claims};
  }

  /**
   * Count the checked claims by verdict.
   *
   * :return: An object of verdict to count.
   */
  static tally() {
    const counts = {};
    for (const claim of Witness.listCheckedClaims().claims) {
      counts[claim.verdict] = (counts[claim.verdict] || 0) + 1;
    }
    return counts;
  }

  /**
   * Split a query into lower-case search words, dropping filler words.
   *
   * :param query: Plain words.
   * :return: A list of words.
   */
  static words(query) {
    const filler = new Set(["the", "a", "an", "of", "in", "on", "for", "to", "and", "or", "law", "laws", "is", "does", "what", "which", "about", "act"]);
    return String(query || "")
      .toLowerCase()
      // Letters of any alphabet stay together, so an accented word is one word, not fragments.
      .split(/[^\p{L}\p{N}.-]+/u)
      .map((word) => word.replace(/^[.-]+|[.-]+$/g, ""))
      .filter((word) => word.length > 1 && !filler.has(word))
      // "insurers" finds "insurer", "denials" finds "denial".
      .map((word) => (word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word));
  }

  /**
   * The text a search looks through for one law.
   *
   * :param law: A library entry.
   * :return: Lower-case text.
   */
  static haystack(law) {
    const bill = law.id.toLowerCase().replace(/-/g, " ");
    const names = (law.known_as || []).map((item) => item.name);
    return [law.id, bill, law.law, law.jurisdiction, law.covers, ...(law.requires || []), ...law.topics, ...names]
      .join(" ")
      .toLowerCase();
  }
}
