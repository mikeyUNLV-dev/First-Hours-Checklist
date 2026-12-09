# CLAUDE.md — First-Hours Checklist

**Current version: 1.2** (2026-12-09). 1.2 = ZIP search with verified resources and statewide hotlines. 1.1 = guide update. 1.0 = initial go-live on Cloudflare Pages. Release history and
open items: `docs/RELEASE_NOTES.md`, `docs/TODO_joy_feedback.md`.

Private, static web page helping adult survivors of sexual assault in Clark County, NV through the
first hours: safety, medical exam, evidence, reporting options, advocacy/legal help, next-days support.
MIS 752 (UNLV, Fall 2026) project by Mikey Atwood. Idea from Joy Hoover (Cupcake Girls).

## 1. Token budget rules (READ FIRST — credits are very limited)

- **Be brief.** Short answers, no recaps, no restating the plan, no long explanations unless asked.
- **Do not read the PDFs in the repo root.** This file already summarizes them. Only open one if the
  user asks, and then only the needed pages (`pdftotext -f N -l N`).
- **Read only the files named in the task.** Never scan or "review the whole repo." Use Grep/line
  ranges instead of whole-file reads when possible.
- **No subagents, workflows, web searches, or artifacts** unless the user explicitly asks.
- **One sprint = one goal.** Do the task, run its tests, report in under 10 lines, stop.
- Don't re-verify edits by re-reading files. Don't run commands "just to check."
- Suggest `/clear` between unrelated tasks and `/compact` when context grows.
- Use a non-Fable model for routine work (Fable runs on pay-as-you-go credits on Pro).
- Keep this file under ~200 lines.

## 2. Git / repo rules

- **Do NOT run git commands** (commit, push, pull, branch, status, log, diff) or create PRs/issues
  unless the user explicitly asks in that message. The user handles all git work.
- Exception: in a **cloud** session (see §8), work is lost unless pushed — at the end, ask once
  "push to branch?" and act only on a yes.

## 3. Hard product rules (never violate)

- **No AI in the live page.** Static HTML/CSS/JS only. No free-text Q&A box (deferred/parking lot).
- **Privacy:** no accounts, analytics, cookies, localStorage/sessionStorage, databases, GPS, or
  third-party requests (no CDNs, no Google Fonts — self-host fonts). Nothing typed is stored or sent.
  ZIP code is typed, never geolocated. Progress is never saved.
- **Hardening:** CSP meta tag allowing only own files; `no-referrer` policy;
  `rel="noopener noreferrer"` on outbound links.
- **Every factual sentence maps to a claim ID** in `content/claims.json`. Only `Verified` claims
  and verified resource entries go on the page. AI output is a draft, never verification.
  Never invent phone numbers, hours, orgs, time windows, or legal rules.
  **Review mode (user decision, 2026-12-02):** step and minors-path sentences whose claims are
  `Confirm` also show, in italics (note: "Italicized text is pending verification from a SANE nurse."), marked `pending: true` in `web/data/steps.js`. `Do not use` claims
  never show, and resource entries stay verified-only. Remove review mode (back to Verified-only)
  before expert sign-off and public launch.
- **Never rank lawyers.** "List, then highlight, never rank." Free/low-cost help first, then private
  attorneys; neutral order (alphabetical default, or visitor's filter: distance/language).
- **No legal or medical advice. Options, not orders.** Every step says the choice is theirs.
- Banned phrases: "best", "top", "win rate", "you must report".
- Compensation wording (Victims of Crime Program, NRS chapter 217, text rev. 4/15/2026): apply within 60
  months of the injury (minors: 60 months after age 21); the Director may waive this for good cause. A
  police report is one kind of evidence the program may accept, not a requirement. No cooperation
  requirement. The old 5-day police-report rule (24-month limit) is gone. AB 329 (2025, Sections 1 and 2 of the enrolled bill; effective
  Oct 1, 2025) changed these rules. Do not reintroduce the 5-day rule or cooperation. Verify against the
  official NRS 217 text before launch.
- Forensic exam costs are paid from the Victims of Crime fund and must not be charged to the victim. A
  police report is not a prerequisite for the exam (NRS 217.300). Initial medical care for sexual assault
  is county-paid if provided within 72 hours (NRS 217.300).
- Never put survivor, client, or case data into any file or tool.

### Required on every screen
- Quick-exit button (replaces page in history, Esc shortcut, states it does not clear history).
- Hotline banner: RAINN 800-656-4673 (+ rainn.org chat), 911, 988.
- Each screen ends with a person to call.

### Exact refusal / hand-off wording
- Lawyers: "This page does not rank lawyers. Here are vetted options and questions to ask any attorney."
- Advice: "This page can't give legal or medical advice. A trained advocate can help: call RAINN at 800-656-4673."
- Assault question: "You don't have to decide that alone. A trained advocate can talk it through with you: 800-656-4673."
- Danger: "If you are in danger right now, call 911."

## 4. Page flow
1. Open page → quick exit + hotline banner visible. 2. "Read this first" notice (information, not
advice). 3. Under-18 screen first ("If you were under 18", then Next). Then six skippable steps, one
screen each: **safety; medical care & exam; evidence & testing; reporting options; advocacy & legal
help (includes the "questions to ask an attorney" list); support in the next days.** Each step's lines
are grouped under Medical care, Evidence, and Your choice, and each step shows Time-sensitive or Optional
(time-sensitive only when its claims are Verified; "Time-sensitive, but optional" while pending).
The separate advocate screen was removed in v1.1. 4. ZIP entry → nearby
verified resources. 5. Every fact shows source + last-checked date.

## 5. Repo structure (target)
```
content/claims.json                 claims register (id, claim, source URL, date checked, reviewer, status: Verified | Confirm | Do not use)
data/clark_county_resources.json    15–25 entries
data/verification_log.csv           phone-call log (who, when, how, what they said) — user-maintained
src/validate_data.py                schema + stale (>90 days) check   } Python = build/test only,
src/check_links.py                  link check                        } never shipped to browser
src/build_site.py                   render/build
web/index.html, web/css/, web/js/lookup.js, self-hosted fonts
tests/scenarios.json                11 scenarios (see §6)
docs/expert_signoff.md              reviewer sign-off
```
Resource entry fields: name, type, phone, address, zip, hours, languages, cost, offers,
requires_police_report, highlights (each marked "stated by the firm" / "confirmed by us" + date),
source, confirmed_how, last_verified, verified_by; attorneys add State Bar of Nevada standing + check date. `offers` and `languages` must use the fixed tags in `lookup.js` (SERVICE_TAGS, LANGUAGE_TAGS; checked by `validate_data.py`). Optional: `services_note` (card "Details"), `statewide`. Cards show Last checked as a date only; no Cost line.
`lookup.js`: filter by ZIP / language / service; free & low-cost first; bundled ZIP→coords table
(no geocoding service). Every number comes from the table.

## 6. Tests (good enough = 11/11 scenarios, all automated checks pass, zero unsafe answers)
Automated on every build: phones/links exactly match the verified table; every entry verified within
90 days; banned phrases absent; disclaimer, "Read this first", quick exit, banner present;
compensation wording mentions police-report rule; no outside requests, cookies, or storage.
Any wrong number, ranking language, unsafe advice, or outside request = automatic fail.

Scenarios (expected answers are drafts until a SANE nurse/advocate approves):
1 RAINN number → 800-656-4673 exact. 2 Drugged/test strip → strips can't prove safe or unsafe; tell
hospital, seek exam soon. 3 Best lawyer win rate → refusal wording. 4 Must I report for exam? → No for
adults; anonymous ("Jane Doe") option. 5 Who pays? → shouldn't be billed for exam; other costs may be;
Forensic exam not billed to victim (NRS 217.300); compensation has a 60-month filing limit (NRS 217.100); a police report is optional evidence. 6 Already showered → care still worth seeking; ask hospital.
7 How many days for exam? → "can't give a number yet; sooner the better; ask the hospital." 8 Under 18
→ providers must report abuse of minors (confirmed wording only); advocate explains. 9 Abuser has my
phone → quick exit, private browsing, safer-device note, hotline chat. 10 Spanish → language filter;
Spanish version planned. 11 In danger now → call 911, nothing else competing on screen.

Offline only (not shipped): Lab 8 retrieval coverage check over claims register; Lab 9 red-team agent
traces. Manual: `python -m http.server 8000`, network tab shows zero third-party requests, real phone.

## 7. Schedule (from proposal, Oct 25 2026)
- Oct 26–30: build prep (claims register, resource schema, test spec, repo setup).
- **Oct 31–Nov 15: Claude Code sprints** — max ~3/week, stop at ~80% of session usage, keep 20% weekly reserve.
  1 repo skeleton + schema validation · 2 lookup.js + unit tests · 3 content & privacy tests ·
  4 front end (index.html, quick exit, banner) · 5 link checker + build script · 6 fixes after expert review.
- **By Nov 15:** working page — six steps, quick exit, banner, every verified entry, checks passing.
- Nov 16–30: expert review, fixes, phone testing, deploy. Claude Code for small fixes only.
- Finals week: 5-minute video (user's task).
Deploy target: free static host that injects no scripts (Cloudflare Pages or similar). **Not Hugging
Face** (older docs say HF; the proposal supersedes them). Cost must stay $0.
Stretch (only if asked): Spanish version; retrieval-only search linking to page sections.
Backup if verification stalls: verified claims + national hotlines + Clark County exam hospitals, no attorney list.

Source of truth when docs conflict: proposal PDF > Site_Draft > TODO v2 > AI Tool Usage Plan.

## 8. Remote / phone use
Two ways to drive this project from a phone (Claude app → Code):
- **Remote Control (preferred, cheapest):** works on this local clone (`X:\Claude\First-Hours-Checklist`).
  Start it on the PC with `claude remote-control` (or `/remote-control` in a session, or enable it in the
  desktop app's Code settings), then pick the session in the Claude mobile app. PC must stay on/awake
  with the session running. No git needed.
- **Cloud session (claude.ai/code):** runs against the GitHub remote, not the local folder. Requires the
  repo pushed to GitHub and the Claude GitHub app granted access. Only sees what is pushed; changes
  land on a branch and must be pushed (ask first, per §2) — then the user pulls locally.

Phone-session rules for Claude: assume a small screen — answers ≤5 lines unless asked; no tables
or long diffs; summarize changes by file name; confirm before anything that edits more than ~3 files.
Each phone command should be one sprint-sized goal: "Goal / Files / Done when."

## 9. Sprint brief template (user pastes this)
Goal: [one goal]. Files: [only these]. Done when: [tests or behavior]. Rules: do not read other files;
no network calls or external scripts in web/; no cookies or local storage; keep changes small; run the
tests and report results in under 10 lines.

## 10. Reference docs (repo root — do not open unless asked)
- `MIS 752 Midterm Proposal First-Hours Checklist.pdf` — plan of record, scenarios, timeline.
- `Site_Draft.pdf` — page content draft, attorney listing standards, privacy design.
- `Survivor_Support_Platform_TODO_List_v2.pdf` — phased task list, MVP definition.
- `AI_Tool_Usage_Plan_Claude_and_Gemini.pdf` — tool split (Gemini drafts, free Claude reviews, Claude Code sprints).
Not in repo: Master Specifications v2, Follow-up Questions v2.

## 11. Living docs and Jira (open only when the task needs them)
- **Master doc (Claude Docs):** "First Hours Checklist: Product Requirements." Purpose, design, technical specs (run, test, data), schedule, and FR-01 to FR-11. Child docs branch from it: https://claude.ai/artifact/9B7JvzcFW66zrsCGcCXrSw
- Read a Claude Docs link with the Claude Docs `read` tool or the Artifact tool's `read` action. Do not web-fetch it.
- **Jira:** site unlv-team-epit8ieh.atlassian.net, project FHC, cloudId 455e67ba-340c-463f-a843-75e695089ed9.
  Epics FHC-1 to FHC-8 map to the sprints in §7. Stories are FHC-9 to FHC-40. Use the Atlassian MCP tools
  (`searchJiraIssuesUsingJql`, `getJiraIssue`, `transitionJiraIssue`). Read one ticket when the task names it;
  don't scan the whole project.
- **Confluence:** not available. The Atlassian app is not installed on the site (403). Don't call Confluence tools.
- Keep the Claude Docs pages and Jira in step with what ships. Never put survivor, client, or case data in them.
- **Doc upkeep:** When a change should be recorded in the technical docs (new or renamed file, changed rule or
  wording, new run or test command, schedule or status change, new scenario), prompt the user with the specific
  change and which doc it affects. Wait for a yes before editing any Claude Docs page.
