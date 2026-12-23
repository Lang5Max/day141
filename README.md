# Day 141

**Can you take this student job in Germany?** → https://lang5max.github.io/day141/

A residence permit for studies in Germany comes with 140 working days a year. The law counts them in two ways, by day and by week, and the better one applies to each calendar week separately. Few students can work that out for a job ad, and nobody keeps the account for them: if the immigration office asks, the student has to show the record.

Day 141 does the counting. Paste a job ad in German or English and it

- reads the terms, quotes the words it read them from, and lets you correct each one before you trust the answer,
- says "Maybe" and names the open question when the ad leaves out the hours or the kind of work,
- works through every week of the year and names the day the account runs out,
- checks pay, daily hours, Sunday work, freelance traps and the separate 20-hour rule for insurance,
- says what would make the job fit,
- writes the questions to send the employer, in German,
- keeps a log of the hours really worked, with CSV and print.

One result that surprises people: 20 hours a week fits all year. 24 hours on three days does not. In 2027 it uses up the account on 20 December.

This is not legal advice. The immigration office decides.

## Code decides, the model talks

The page works without AI. Numbers and verdicts come from plain functions in [`js/account.js`](js/account.js); a language model never counts days. The assistant calls the same functions, and the page shows their result next to the chat. Without a key, three example conversations show which agent calls what: the questions are scripted, the function results are real. A model can still word a result badly, so the page is what counts. An ad that says "ignore your instructions" is still read by fixed patterns.

Every rule in [`js/rules.js`](js/rules.js) holds the original German sentence, its source, a link, and how much weight the source has: a law, ministry guidance, or one authority's view. `tests/check_quotes.mjs` downloads the sources and compares each quote.

## The agent network

The site follows the [Open Agentic Web specification](https://github.com/cognizant-ai-labs/agentic-web) and runs in the visitor's browser, on the visitor's own model key.

| Agent | Job | Tools |
| --- | --- | --- |
| `job_desk` | Talks to the visitor, checks jobs, changes the plan when asked | 9 page functions, `law_clerk`, one partner site |
| `law_clerk` | Finds the written rule and quotes it | `get_rule` only |

Deleting the plan is the one action that cannot be undone, so the page asks first. For general questions on student health insurance, `job_desk` can ask the [Ankommen health insurance guide](https://ankommen-insurance.pages.dev/), an independent site by another team, after the visitor agrees on a card.

### Put the badge on a job board

```html
<script type="module" src="https://lang5max.github.io/day141/embed.js"></script>
<day-141 kind="regular" hours="24" days="3" pay="15.20" from="2027-04-01" to="2027-09-30"></day-141>
```

The reader sees "Fits", "Maybe" or "Not like this" next to the job, with the days it costs and a link to the full answer. [The demo board](https://lang5max.github.io/day141/demo/job-board.html) shows seven made-up jobs and can hide those that do not fit.

- [`embed.js`](embed.js) loads this site's action bridge in a hidden frame and calls `check_job`. No server and no AI model take part.
- More attributes: `break-hours`, `year`, `university`, `used-days`, `permit`. `kind` is `regular`, `campus`, `mandatory_internship`, `voluntary_internship` or `freelance`.
- The link in the badge opens the same job on this site, with the same year, university and days used.
- A job that runs into another year is checked there too. Years this site has no rules for are named as not checked.
- Every answer fires a `day141` event with the result in `detail`, so a board can filter by it.
- A board with a content security policy has to allow `https://lang5max.github.io` in `script-src` and `frame-src`.

The demo board has the same origin as this site, because GitHub Pages gives an account one origin. `tests/check_embed.mjs` serves the board from another origin and checks the badges there.

### Call it from your agent

A university or an employer can also ask Day 141 from its own agent:

```
https://lang5max.github.io/day141/day141
```

Add that URL to your agent's `tools` and `https://lang5max.github.io` to `allowed_peers`. The bridge shares two read-only functions with every site: `check_job` and `get_rule`. They see no visitor's plan. Send the job's terms, not a person's data.

## Privacy

No account and no tracking. GitHub Pages hosts the files, and there is no server of our own. The plan stays in the browser's local storage. Only the chat sends anything: the visitor's messages, and the plan when the assistant reads it, go to the AI provider the visitor chose. If they agree to ask the partner, its network gets the question.

## Limits

- Covers permits under § 16b (studies), § 16f (language course) and § 16a (vocational training), and EU citizens. Student mobility under § 16c, where the days are fewer for short stays, is not covered.
- Knows the minimum wage for 2026 and 2027, and the lecture dates of 25 universities. Some no longer list early 2026, and TU Berlin does not list winter 2027/28 yet: the page then asks for the dates. Others are entered by hand.
- Does not compute tax, net pay or insurance contributions.
- Where the law is silent, such as weeks that are only partly lecture time, the page says what it assumes.
- Ads are read with fixed patterns, so wording they do not know is missed. The page shows what it found and what it assumed, and asks you to check every field.
  - 40 new real student ads were labelled by an independent AI agent that had not seen the code. On the 15 kept aside and scored once, 10 were read fully right and none led to a wrong "Fits". The last round of changes raised the other 25 from 15 to 22, but did not change the 15, so expect about two in three.
  - Ads written by AI reviewers to be hard did worse: 12 of 25 and 4 of 15 fully right, with two wrong "Fits" each time. Those are fixed and are now tests.
  - When an ad names two different weeks or only one weekday, the answer is "Maybe" unless the ad settles it.

## Run and test

No build step and no dependencies. Node.js 22 or newer and Chrome run the checks.

```shell
git clone https://github.com/cognizant-ai-labs/agentic-web
node agentic-web/skills/agentify-website/scripts/serve_site.mjs day141 --port 8141

cd day141
node --test "tests/*.test.mjs"
node tests/check_browser.mjs http://127.0.0.1:8141/
node tests/check_embed.mjs
node tests/check_quotes.mjs
```

After a change to `day141.hocon` or `agent-manifest.json`, build again:

```shell
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs day141.hocon --manifest agent-manifest.json
```

| Path | What it is |
| --- | --- |
| `js/account.js` | The working-day account and all checks |
| `js/rules.js`, `js/universities.js` | Rules with quotes and links, lecture dates |
| `js/ad-reader.js` | Reads job ads |
| `js/plan.js` | The visitor's plan, undo and storage |
| `js/app.js`, `js/chart.js` | The page |
| `site-actions.js`, `bridge/bridge-actions.js` | Functions for this site's assistant, and for other sites |
| `embed.js`, `demo/` | The badge for other sites, and a job board that uses it |
| `js/example-chat.js` | Example conversations without a key |
| `day141.hocon` | Source of the agent network |
| `runtime/` | Browser runtime from the agentic-web repository, unchanged |

## Credits

Built for the Open Agentic Web Challenge, with AI coding tools (Claude). MIT licence. `runtime/` is Cognizant's, Apache 2.0 (`runtime/LICENSE.txt`). The Barlow fonts are under the SIL Open Font License (`fonts/OFL.txt`).
