"""Build the step screens for the page (FHC-4 / FR-04, FR-05, FR-06). Build/test tool only.

Reads content/guide_draft.json and content/claims.json, keeps only sentences the page may show,
and writes web/data/steps.js. Python never ships to the browser.

Rules (fail closed):
  - Fixed wording (factual=false, no claims) is always shown.
  - A factual sentence is shown only when every claim it cites is Verified.
    Anything else (Confirm, Do not use, unknown status) is dropped without an error.
  - A factual sentence with no claims, an unknown claim ID, or a Verified claim without a source
    or date is a problem: the build stops and nothing is written.
  - Every step and the minors path must end with a person to call.
  - Banned phrases must not appear in visible text.

Usage: python src/build_steps.py   (exit 0 = written, 1 = blocked by problems)
"""
import json
import os
import re
import sys
from urllib.parse import urlsplit

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

STEP_COUNT = 6
VERIFIED = "Verified"
PENDING = "Confirm"  # shown in italics on the page until verified (CLAUDE.md section 3, review mode)
CALL_MARKERS = ("800-656-4673", "911", "702-399-0081")
BANNED = [r"\bbest\b", r"\btop\b", r"win rate", r"you must report"]


def _line(sentence, where, claims, problems, used):
    """Return {'text', 'claims'} if the sentence may be shown, else None (dropped)."""
    if not isinstance(sentence, dict):
        problems.append(f"{where}: sentence is not an object")
        return None
    text = sentence.get("text")
    if not isinstance(text, str) or not text.strip():
        problems.append(f"{where}: sentence has no text")
        return None
    factual = sentence.get("factual")
    if not isinstance(factual, bool):
        problems.append(f"{where}: 'factual' must be true or false: {text}")
        return None
    ids = sentence.get("claims", [])
    if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
        problems.append(f"{where}: 'claims' must be a list of IDs: {text}")
        return None

    if not factual:
        if ids:
            problems.append(f"{where}: non-factual sentence has claims: {text}")
            return None
        return {"text": text, "claims": [], "pending": False}

    if not ids:
        problems.append(f"{where}: factual sentence has no claim: {text}")
        return None

    statuses = []
    for cid in ids:
        if cid not in claims:
            problems.append(f"{where}: unknown claim {cid}: {text}")
            return None
        statuses.append((cid, claims[cid]))
    if any(c.get("status") not in (VERIFIED, PENDING) for _cid, c in statuses):
        return None  # "Do not use" or unknown status: dropped silently
    if any(c.get("status") == PENDING for _cid, c in statuses):
        # Review mode (CLAUDE.md section 3): shown in italics, marked pending. No source checks yet.
        return {"text": text, "claims": list(ids), "pending": True}

    for cid, c in statuses:
        if not c.get("source_url"):
            problems.append(f"{where}: claim {cid} is Verified but has no source_url")
            return None
        if not _host(c.get("source_url")):
            problems.append(f"{where}: claim {cid} source_url must be an https address")
            return None
        if not c.get("date_checked"):
            problems.append(f"{where}: claim {cid} is Verified but has no date_checked")
            return None
    for cid, c in statuses:
        used[cid] = {"host": _host(c["source_url"]), "date_checked": c["date_checked"]}
    return {"text": text, "claims": list(ids), "pending": False}


def _host(url):
    """Host name only (e.g. 'rainn.org'). The page shows it as text; no full URL is written to the JS file."""
    if not isinstance(url, str):
        return ""
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        return ""
    return parts.hostname


CATEGORIES = ("lead", "medical", "evidence", "choice", "shared")  # lead: no heading, shown first on a screen


def _grouping(sentence, where, problems):
    """Return (category, heading). Category groups the line on the page; heading is an optional label above it."""
    category = sentence.get("category", "shared")
    if category not in CATEGORIES:
        problems.append(f"{where}: category must be one of {', '.join(CATEGORIES)}: {sentence.get('text')}")
        category = "shared"
    heading = sentence.get("heading", "")
    if not isinstance(heading, str):
        problems.append(f"{where}: heading must be text: {sentence.get('text')}")
        heading = ""
    return category, heading


def _lines(sentences, where, claims, problems, used):
    if not isinstance(sentences, list):
        problems.append(f"{where}: sentences must be a list")
        return []
    out = []
    for s in sentences:
        line = _line(s, where, claims, problems, used)
        if line is not None:
            line["category"], line["heading"] = _grouping(s, where, problems)
            out.append(line)
    return out


def _ends_with_call(lines):
    return bool(lines) and any(m in lines[-1]["text"] for m in CALL_MARKERS)


def _banned_problems(lines, where, problems):
    for line in lines:
        for pattern in BANNED:
            if re.search(pattern, line["text"], re.IGNORECASE):
                problems.append(f"{where}: banned phrase in: {line['text']}")


TIMINGS = ("time-sensitive", "optional")


def _timing(step, claims, where, problems):
    """Return 'time-sensitive' only when every claim in timing_claims is Verified.
    A step flagged time-sensitive whose claims are not all Verified returns 'time-sensitive-pending'
    (shown as "Time-sensitive, but optional"). Otherwise 'optional'."""
    timing = step.get("timing", "optional")
    if timing not in TIMINGS:
        problems.append(f"{where}: timing must be one of {', '.join(TIMINGS)}")
        return "optional"
    if timing == "optional":
        return "optional"
    ids = step.get("timing_claims", [])
    if not isinstance(ids, list) or not ids or not all(isinstance(i, str) for i in ids):
        return "optional"
    if all(i in claims and claims[i].get("status") == VERIFIED for i in ids):
        return "time-sensitive"
    return "time-sensitive-pending"  # flagged, but a claim is not Verified yet: shown as "Time-sensitive, but optional"


def make_model(guide, claims):
    """Return (model, problems). model = {'steps': [...], 'minors': {...} | None, 'claims': {...}}."""
    problems = []
    used = {}
    model = {"steps": [], "minors": None, "claims": {}}

    if not isinstance(guide, dict):
        return model, ["guide must be a JSON object"]

    steps = guide.get("steps")
    if not isinstance(steps, list):
        problems.append("steps must be a list")
        steps = []
    elif len(steps) != STEP_COUNT:
        problems.append(f"expected {STEP_COUNT} steps, found {len(steps)}")

    for index, step in enumerate(steps, start=1):
        if not isinstance(step, dict):
            problems.append(f"step {index} is not an object")
            continue
        title = step.get("title")
        where = f"step {index} ({title})"
        if not isinstance(title, str) or not title.strip():
            problems.append(f"step {index} has no title")
            title = ""
        lines = _lines(step.get("sentences"), where, claims, problems, used)
        _banned_problems(lines, where, problems)
        if not _ends_with_call(lines):
            problems.append(f"{where} does not end with a person to call")
        timing = _timing(step, claims, where, problems)
        model["steps"].append({"id": step.get("id", index), "title": title, "timing": timing, "lines": lines})

    minors = guide.get("minors_path")
    if not isinstance(minors, dict):
        problems.append("minors_path is missing")
    else:
        where = "minors path"
        title = minors.get("title") if isinstance(minors.get("title"), str) else ""
        lines = _lines(minors.get("sentences"), where, claims, problems, used)
        _banned_problems(lines, where, problems)
        if not _ends_with_call(lines):
            problems.append("minors path does not end with a person to call")
        model["minors"] = {"title": title, "lines": lines}

    advocate = guide.get("advocate_path")
    if advocate is None:
        pass  # optional section: pages built without it simply omit the advocate screen
    elif not isinstance(advocate, dict):
        problems.append("advocate_path must be an object")
    else:
        where = "advocate path"
        title = advocate.get("title") if isinstance(advocate.get("title"), str) else ""
        lines = _lines(advocate.get("sentences"), where, claims, problems, used)
        _banned_problems(lines, where, problems)
        if not _ends_with_call(lines):
            problems.append("advocate path does not end with a person to call")
        model["advocate"] = {"title": title, "lines": lines}

    model["claims"] = dict(sorted(used.items()))
    return model, problems


def steps_js_text(model):
    # ensure_ascii keeps the file plain ASCII (no U+2028 or other stray characters).
    # Escaping "</" stops any text from closing a <script> element if this file is ever inlined.
    body = json.dumps(model, indent=2, ensure_ascii=True).replace("</", "<\\/")
    return (
        "// Step screens for the page. GENERATED from content/guide_draft.json and content/claims.json\n"
        "// by src/build_steps.py (FHC-4). Do not edit by hand.\n"
        "// Sentences whose claims are Verified, or Confirm (pending, marked pending: true and shown in red),\n"
        "// plus fixed wording. Claims marked Do not use are dropped.\n"
        "(function (root) {\n"
        "  'use strict';\n"
        "\n"
        f"  var FHC_STEPS = {body};\n"
        "\n"
        "  root.FHCSteps = FHC_STEPS;\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )


def _load_claims(path):
    with open(path, encoding="utf-8") as f:
        raw = json.load(f)
    if not isinstance(raw, list):
        raise ValueError("claims register must be a list")
    claims = {}
    for entry in raw:
        if isinstance(entry, dict) and isinstance(entry.get("id"), str):
            claims[entry["id"]] = entry
    return claims


def build_steps(root=ROOT):
    """Return {'ok': bool, 'problems': [str]}. Writes web/data/steps.js only when there are no problems."""
    guide_path = os.path.join(root, "content", "guide_draft.json")
    claims_path = os.path.join(root, "content", "claims.json")
    out_path = os.path.join(root, "web", "data", "steps.js")

    try:
        with open(guide_path, encoding="utf-8") as f:
            guide = json.load(f)
    except (OSError, ValueError) as exc:
        return {"ok": False, "problems": [f"could not read {guide_path}: {exc}"]}
    try:
        claims = _load_claims(claims_path)
    except (OSError, ValueError) as exc:
        return {"ok": False, "problems": [f"could not read {claims_path}: {exc}"]}

    model, problems = make_model(guide, claims)
    if problems:
        return {"ok": False, "problems": problems}

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(steps_js_text(model))
    return {"ok": True, "problems": []}


def main():
    result = build_steps()
    if not result["ok"]:
        for p in result["problems"]:
            print(p)
        print(f"{len(result['problems'])} problem(s): steps not written")
        return 1
    print("Steps OK: web/data/steps.js written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
