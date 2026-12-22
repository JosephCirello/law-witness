# Sample Clinic AI Desk: a site that asks the Law Witness

A small second agent site, to show the Law Witness doing what an open agentic website is for: **another site's agent asks it, with the visitor's agreement, and gets an answer with sources.**

The clinic is made up. Its page lists four AI tools and the states they are used in. Its assistant reads that list, and for anything about the law it asks the Law Witness as a partner network. It holds no law itself.

## Linked site

- **Partner network:** `https://law-witness.vercel.app/law_witness`, the live Law Witness. It is named in `clinic_desk.hocon` (`tools` and `link_labels`) and its origin in `agent-manifest.json` (`allowed_peers`). To run both on one machine, put `http://127.0.0.1:8091` in those three places and build again.
- **The consent card.** Before anything is sent, a card names the Law Witness, shows its host and the first 140 characters of the request, and offers **Allow**, **Always allow** and **Decline**. **Always allow** skips the card for that host until the page is reloaded.
- **What a request contains.** One or two sentences naming the state and the kind of tool. The assistant is told never to put names, emails, phone numbers or patients' details in it; the runtime does not filter it, so check it on the card.
- **Where it runs.** The Law Witness's network runs in this browser on the visitor's own model key, with only the four library reads its bridge shares (`search_laws`, `get_law`, `list_laws`, `list_checked_claims`). A call costs more than the card's token estimate.

## Run both on one machine

With the local address in place (see above), from a checkout of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), with the `law-witness` folder beside it. The two sites must be opened under different host names, or the runtime's key cookie reaches the other site:

```shell
node agentic-web/skills/agentify-website/scripts/serve_site.mjs law-witness --port 8091 --open-as 127.0.0.1
node agentic-web/skills/agentify-website/scripts/serve_site.mjs law-witness/examples/clinic-desk --port 8092 --open-as localhost
```

Open `http://localhost:8092/`, add a model key in **AI model settings**, and ask: *Do we have to tell patients that we use the visit note scribe?* When you are done, select **Delete setup** under **Advanced settings (optional)** and close the tab.

## Checked

```shell
node agentic-web/skills/agentify-website/scripts/build_network.mjs law-witness/examples/clinic-desk/clinic_desk.hocon --manifest law-witness/examples/clinic-desk/agent-manifest.json --check
node agentic-web/skills/agentify-website/scripts/check_partner.mjs https://law-witness.vercel.app/law_witness --origin <this site's address>
node agentic-web/conformance/check_site.mjs http://localhost:8092/ --local-site --scripted-only
```

The conformance check passes, including *the page asks before it contacts a partner*: the check declined on the card, and the page sent the Law Witness nothing.
