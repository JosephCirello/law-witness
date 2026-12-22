# The Law Witness

**It does not tell you what the law says. It checks what everyone else says, against the law's own words, and dates it.**

[![tests](https://github.com/JosephCirello/law-witness/actions/workflows/tests.yml/badge.svg)](https://github.com/JosephCirello/law-witness/actions/workflows/tests.yml)

- **Try it now, nothing to install:** [law-witness.vercel.app](https://law-witness.vercel.app/)
- **A second website whose AI assistant asks it:** [law-witness-clinic-desk.vercel.app](https://law-witness-clinic-desk.vercel.app/)

---

## What it is

One website says Colorado's AI law starts in February 2026. A second says it was enacted in June. A third says it was replaced. Only one of the three matches the law, and when we read it on 2026-12-21 the legislature's own page for the old bill still showed the February date. Someone who plans to the wrong date finds out from the regulator, not from the website.

The Law Witness is a website that settles that kind of question. **You paste what a website, a vendor or a chatbot told you about a US AI law. It finds the law, puts the claim beside the law's own words, and gives a verdict, with the link to the government page and the date that page was read.**

It answers two kinds of visitor:

- **People.** Someone at a hospital, a health insurer, an employer or an AI company who was told something about a law and wants to know if it is true.
- **Other websites' AI assistants.** It is an open agentic website, built to the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md). An assistant on any other site can ask it to check a law claim before it tells its own visitor anything, after that visitor agrees.

Behind it is a library of 45 laws and rules from 18 states, New York City and two federal agencies. Every fact in the library was read on a legislature's, agency's or court's own page. Every quote carries its link and the date it was read, and every quote is fetched again from its source and matched word for word before the site is rebuilt. On 2026-12-22, 191 of 191 quotes matched.

## How to use it

There are five ways in. The first needs nothing at all.

### 1. In your browser, with nothing to set up

Open [law-witness.vercel.app](https://law-witness.vercel.app/). Everything in this table works with no account and no AI key.

| You want to know | Where on the page | What you do | What you get |
| --- | --- | --- | --- |
| Which AI laws reach me, and what date is next | *What applies to you* | Pick who you are (hospital, health insurer, AI developer, employer, AI auditor) and where | The laws that reach you and **the clock**: every date still ahead, soonest first |
| Is this thing I was told true | *Quick check* | Paste the claim, for example `Colorado's AI Act takes effect February 1, 2026`, and press **Find the law and compare** | The law it is about, whether that date is in the law, and whether the same claim was checked before |
| What a full verdict looks like | *Ask the Law Witness*, under *No AI key?* | Press **Texas: still pending?** | A real answer from the assistant, recorded and replayed: the verdict, the law's own words, each source as a link, and what the page checked |
| What one law actually says | The library list | Press any law | Its status, its dates and where each date comes from, who it reaches, what it asks you to keep or show, and the law's own words with links |
| How states differ on one subject | *Compare across states* | Pick a subject | Every place in the library side by side, with a spreadsheet to download |
| Something to take with me | Under *What applies to you* | Press **Download this list** or **Add the dates to my calendar** | A dated report of what applies to you, and the dates as a calendar file. Each view also has its own link you can keep |

### 2. Ask it your own question

The assistant answers any claim you type, not only the recorded ones. It runs in your own browser on your own AI key, so there is no server of ours in the middle.

1. On the page, open **AI model settings** under *Ask the Law Witness*.
2. Connect a provider (**Connect with Otari** or **Connect with OpenRouter**), or choose a provider, create a key on its site, paste it in and press **Save and start**. The key is saved in your browser only.
3. Type what you were told, for example: `A compliance tracker says Texas's AI law is still pending. Is that right?`
4. Read the verdict. Under it the page shows what it checked, and the law opens beside the chat so you can read it yourself.

Your messages, and the library entries the assistant reads, go to the AI provider you chose and nowhere else. When you are done, select **Delete setup** under **Advanced settings (optional)** and close the tab.

### 3. From your own website's AI assistant

This is the part the open agentic web makes possible. If your site has an assistant built to the same specification, it can ask the Law Witness instead of guessing what a law says. Add these lines:

```text
# in your network (.hocon), on the agent that should ask:
"tools": ["https://law-witness.vercel.app/law_witness"]
"link_labels": {"https://law-witness.vercel.app/law_witness": "The Law Witness"}

# in your agent-manifest.json:
"allowed_peers": ["https://law-witness.vercel.app"]
```

What happens then:

1. Your visitor asks your assistant something about a law.
2. Before anything leaves your site, your visitor sees a card that names the Law Witness and shows the start of the request. They choose **Allow** or **Decline**. If they decline, nothing is sent.
3. If they allow it, the Law Witness's two agents run in your page. They can read the library and nothing else. They cannot buy, book or send anything.
4. Your assistant gets back the verdict, the law's own words, the source link and the date read.

A working example is live at [law-witness-clinic-desk.vercel.app](https://law-witness-clinic-desk.vercel.app/): a made-up clinic's AI desk that asks the Law Witness about its own AI tools. Its code is in [`examples/clinic-desk/`](examples/clinic-desk/), with its own [README](examples/clinic-desk/README.md).

To confirm your site can reach it, from a checkout of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web):

```shell
node agentic-web/skills/agentify-website/scripts/check_partner.mjs https://law-witness.vercel.app/law_witness --origin https://your-site.example
```

### 4. As plain data

Nothing here needs the page or an AI model.

| What | Address |
| --- | --- |
| The whole library in one file: every law, date, quote, source link and read date | [`library.json`](https://law-witness.vercel.app/library.json) |
| One plain page per law, with no script, for search engines and AI crawlers | [`laws/`](https://law-witness.vercel.app/laws/) |
| A short guide for AI crawlers | [`llms.txt`](https://law-witness.vercel.app/llms.txt) |
| What the agent network is and how to call it | [`agent-manifest.json`](https://law-witness.vercel.app/agent-manifest.json) |

Other sites may read all four. The library is public, so the files answer requests from any origin.

### 5. On your own machine

You need [Node.js](https://nodejs.org/) and a checkout of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) beside this folder. The site is plain HTML, CSS and JavaScript; there is nothing to build or install.

```shell
git clone https://github.com/cognizant-ai-labs/agentic-web
git clone https://github.com/JosephCirello/law-witness

# serve the site, then open http://localhost:8080/
node agentic-web/skills/agentify-website/scripts/serve_site.mjs law-witness --port 8080

# check the agent network is built from its source
node agentic-web/skills/agentify-website/scripts/build_network.mjs law-witness/law_witness.hocon --manifest law-witness/agent-manifest.json --check

# run the tests
node --test "law-witness/tests/*.test.mjs"
```

The same tests run on every change to this repository; the badge at the top shows the last run.

## How to read a verdict

Every answer leads with one of six words, always in capitals.

| Verdict | What it means |
| --- | --- |
| **CONFIRMED** | The law's words say it |
| **WRONG** | The law's words say otherwise, and always did |
| **OUT OF DATE** | It was true once and has since been replaced |
| **IMPRECISE** | Right in part, with a date or the scope off |
| **CANNOT SETTLE** | The part of the law that would settle it has not been read, and the entry says so |
| **NOT IN THE LIBRARY** | The library does not hold that law. It says so and does not guess |

Under every verdict come the law's own words, the link to the government page, and the date that page was read. Follow the link: the point is that you never have to take this site's word for it.

## What we measured

We took 54 claims about these laws that we had checked at the source and asked the contest's default AI model whether each was right: three times from memory, three times through the Law Witness.

- **From memory it was right 43 times in 162 (27%), and gave a firm verdict that was wrong 93 times (57%).** It said it could not tell 26 times. Of the claims that do not match the law, it called 40 of 102 confirmed.
- **Through the Law Witness it was right 161 times in 162.**

Run on 2026-12-21, with the same verdict words both ways and no web search. The library already held these 54 claims with their verdicts, so the second figure shows the assistant reporting a checked record faithfully; on 42 other test questions it had not seen settled, it ruled from the law's text and matched all 42. The 54 are claims where sources disagreed, so this is not a score for chatbots in general.

## For the judges

**In one sentence:** paste what a website or a chatbot told you about a US AI law, and the Law Witness checks it against the law's own words, with the link and the date it was read. Another site's AI assistant can ask it the same thing.

**Three clicks to see it work, no AI key:** the first three rows of the table under [In your browser](#1-in-your-browser-with-nothing-to-set-up).

**The contest's own idea, one site's assistant asking another's:** [law-witness-clinic-desk.vercel.app](https://law-witness-clinic-desk.vercel.app/) is a second, made-up site whose assistant asks the Law Witness what the law says. Its visitor sees a card and agrees first; nothing is sent before that.

| The criterion | Where to look |
| --- | --- |
| **Technological implementation.** How well it is built and how it uses the open agentic web specification | The table below. Two agents with separate jobs: the one that talks to the visitor never rules, and the one that rules sees only the claim and the law, never the chat. After each answer the page checks it by fixed rules with no model. `tests/` covers the page, the network and the bridge. |
| **Design.** A complete product, not a proof of concept | Everything except the live chat works with no AI key: what applies to you, the clock, the comparison, the quick check, a report and a calendar file to take away. Each view has its own link. On a phone the page does not scroll sideways. |
| **Potential impact.** A real problem for a real audience | People at hospitals, insurers, employers and AI companies act on what a website, a vendor or a chatbot told them about a law. This checks the telling against the text and dates it. Another agent site can ask it before it acts, and the clinic example is one that does. |
| **Quality of the idea.** A non-obvious use of an open agentic website | Many sites tell you what the law says. This one checks what they said, shows the law's own words beside every verdict, and lists what it has not read. An agent on any other site can use it as a second opinion on a law. |

**How it uses the specification:**

| Part of the specification | How the Law Witness uses it | Why it matters here |
| --- | --- | --- |
| Agent network, written in HOCON and built to JSON | Two agents: `law_witness` finds the law, `verdict_clerk` rules on the claim | The agent that rules is not swayed by the conversation, because it never sees it. It gets only the claim and the law |
| Site actions with a declared effect | Four reads of the library and one write, `show_law`, that only opens a law on the page | An agent here can read and point. It cannot buy, book or send anything |
| Bridge for calls from other agent sites | The four reads are shared with every origin | The library is public, so any site's agent may check a law claim against it |
| Consent before a partner call | The clinic example shows the card. Nothing is sent to this site until the visitor allows it | The visitor decides which sites their question goes to |
| The visitor's own AI key, kept in the browser | The chat runs in the page. There is no server of ours in the middle | A question about your own compliance goes only to the AI provider you chose |
| Manifest and discovery files | `agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/` | Another agent can find the network and its samples without a person |

## What keeps an answer honest

- **Two agents, two jobs.** One finds the law. A second, the verdict clerk, rules on the claim from the law alone and never sees the chat.
- **It answers only from the library.** If a law is not there, the verdict is NOT IN THE LIBRARY.
- **Every answer is checked after it is written.** A model writes the answer. Then the page checks it by fixed rules, with no model: each date, amount, quoted line and link must be in the laws read for that answer. Anything that is not is flagged above the answer, and a garbled link is set back to the library's address. The verdict itself is the model's reading, and the page says so.
- **Every date says where it comes from:** the law's own words, a quoted rule, or the library's summary of a source it read.
- **Every quote is re-checked at its source.** Each one shows the date it was read and the date it was last confirmed.
- **Bills that are not laws are kept apart.** Bills that are pending, were never enacted, or were enacted without the AI provision do not appear among the laws that reach you.

## What it looks like

Pictures taken on 2026-12-22 on the live site.

**Pick who you are and where. The laws that reach you, and every date still ahead.** No AI key needed.

![What applies to you, and the clock](pictures/02_what_applies_and_the_clock.png)

**Paste a claim. The law it is about, whether its date is in the law, and whether that claim was checked before.** This is a lookup with no AI key; the assistant gives the verdict.

![The quick check](pictures/04_quick_check.png)

**The assistant's verdict, with the law's own words, each source as a link, and the page's own check under it.** This is one of the recorded answers any visitor can replay with no AI key: a real answer from the contest's default model, marked as recorded.

![A verdict from the assistant, recorded and replayed](pictures/08_a_recorded_verdict.png)

**One law in full: where each date comes from, the law's own words with the link and the date read, the claims checked against it, and what was not read.**

![One law with its own words](pictures/05_one_law_with_its_own_words.png)

**One subject across every place in the library, side by side.**

![Compare across states](pictures/03_compare_across_states.png)

**Where the law asks for someone outside to check, in the law's own terms.**

![Where the law asks for an outside check](pictures/06_outside_checks.png)

**A second website whose assistant asks the Law Witness.** The clinic is made up; the laws it gets back are real. Shown before a key is added.

![The clinic example, a second site that asks the Law Witness](pictures/10_a_second_site_that_asks.png)

## What is in the library

45 laws and rules from 18 states, New York City and two federal agencies: those that reach hospitals, health insurers, employers and AI developers, and those that set up independent AI audits. Every fact was read on a legislature's, agency's or court's own page; every quote carries its URL and the date read. What was not read is listed as not read, and is never relied on. The library covers the laws listed on the page, and names the places it holds.

Claims made about those laws were checked against them. They are shown on the page with their verdicts. Sources are shown without their names: the point is the error, not the site.

## How it works

| Part | File |
| --- | --- |
| The library, generated from the record | `js/library-data.js` |
| Real answers recorded in testing, replayed for a visitor with no AI key | `js/recorded-answers.js` |
| Search, read and list, with no page | `js/witness.js` |
| The page | `index.html`, `js/app.js`, `styles.css` |
| The agent network (source) | `law_witness.hocon` → `law_witness.network.json` |
| The site's actions, offered to the agent as `website_*` tools | `site-actions.js` |
| The reads shared with other agent sites | `bridge/bridge-actions.js` |
| The manifest and discovery files | `agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/` |
| The library as one plain file, and a guide for AI crawlers | `library.json`, `llms.txt` |
| Headers for static hosts | `vercel.json`, `_headers` |
| The browser runtime, unchanged from the agentify-website skill | `runtime/` |
| A second site that calls this one | `examples/clinic-desk/` |
| Tests | `tests/` |

Two agents. `law_witness` talks to the visitor and finds the law; `verdict_clerk` rules on a claim from the law alone. Five site actions: `search_laws`, `get_law`, `list_laws` and `list_checked_claims` read the library; `show_law` opens a law on the page beside the chat. Nothing on the site can be bought, booked or sent.

When another site calls it, the Law Witness's two agents run in that site's page with the four library reads and nothing else. The reads are shared with every origin because the library is public.

## Licence

The Law Witness's own code and library are under the [MIT License](LICENSE). The browser runtime in `runtime/` and in `examples/clinic-desk/runtime/` comes unchanged from the agentify-website skill of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) and stays under its own Apache License 2.0 (`runtime/LICENSE.txt`).

## Not legal advice

The Law Witness reports what a law's own text said on the date it was read. A law can change after that date: follow the link and read it again before you act.

---

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

**Potestas AI** · Forensic AI testing · [potestasai.com](https://potestasai.com)
Potestas AI tests what AI systems actually do. One sealed run per model release: [potestasai.com/assessments](https://www.potestasai.com/assessments) · What we have found: [potestasai.com/findings](https://www.potestasai.com/findings) · The free book, *Your AI Is Safe. Says Who?*: [potestasai.com/book](https://www.potestasai.com/book) · Talk to us: [a 30-minute call](https://calendly.com/joseph-cirello-potestasai/30min)

Joseph Cirello, Potestas AI, 2026.
