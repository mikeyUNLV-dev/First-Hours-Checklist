# First-Hours-Checklist
Repository for First-Hours Checklist

## Build and deploy
- Build and check: `python src/build_site.py` (writes `web/data/` and `build/site/`; stops on any problem).
- Tests: `node --test` on `tests/*.test.js` with `FHC_SITE_DIR=build/site`, and `python -m unittest discover -s tests -p "test_*.py"`.
- Publish (Cloudflare Pages, free): `.\deploy.ps1`. One-time: `npx wrangler login`.
- Live site: https://first-hours-checklist.pages.dev

## Checks and files
- Link check: `python src/check_links.py` (network; checks page links, resource sources, and claim sources). Sites that return 403 to scripts need a manual browser check.
- Data check: `python src/validate_data.py` (schema and 90-day staleness; currently 0 valid resource entries).
- `data/verification_log.csv`: phone-verification log (header only; user-maintained, no survivor data).
- `docs/expert_signoff.md`: reviewer sign-off checklist (FHC-29, FHC-8).

## Review mode (since 2026-12-02)
Step and minors-path sentences whose claims are `Confirm` show in red and are marked `pending: true`.
`Do not use` claims are dropped. Turn review mode off (Verified-only, per CLAUDE.md section 3) before
expert sign-off and public launch. Logic: `src/build_steps.py` (`PENDING`), red style: `.pending-claim` in `web/css/style.css`.

## AI use
Claude (Anthropic) was used to design, build and implement this website, including the page layout,
JavaScript, CSS, tests, build and deploy scripts, and first drafts of the documentation and content.
The live page contains no AI and makes no AI calls. AI output is treated as a draft: every factual claim
must be checked against its source and logged before it goes on the page, and the author owns the final
content and decisions.
