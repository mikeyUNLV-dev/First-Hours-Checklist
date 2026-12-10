"""Build the static site (FHC-26). Build/test tool only. Python never ships to the browser.

Steps:
  1. Validate data/clark_county_resources.json (schema, formats, 90-day rule). Stop on any problem.
  2. Write web/data/resources.js with verified entries only.
  3. Check every tel: link on web/index.html against the verified phone numbers and the hotline numbers.
     Stop on any mismatch.
  4. Generate web/data/steps.js from content/guide_draft.json and content/claims.json (src/build_steps.py).
     Only Verified claims' sentences are included. Stop on any problem.
  5. Copy web/ to build/site/ for the privacy and content checks.

Usage: python src/build_site.py   (exit 0 = built, 1 = blocked by problems)
"""
import datetime as dt
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_steps  # noqa: E402
import validate_data  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, ".."))

# Hotline numbers on the page, with their claim IDs in content/claims.json.
HOTLINES = {
    "8006564673": "HOTLINE-RAINN-001",  # 800-656-4673
    "988": "HOTLINE-988-001",
}

TEL_RE = re.compile(r'href="tel:([^"]+)"')


def digits(text):
    return re.sub(r"\D", "", text or "")


def verified_entries(entries):
    return [e for e in entries if isinstance(e, dict) and e.get("last_verified")]


def allowed_phone_digits(entries):
    allowed = set(HOTLINES)
    for entry in verified_entries(entries):
        allowed.add(digits(entry.get("phone")))
    return allowed


def check_page_phones(html, allowed):
    problems = []
    for raw in TEL_RE.findall(html):
        if digits(raw) not in allowed:
            problems.append(f"index.html: tel:{raw} is not a verified phone number or a hotline")
    return problems


def resources_js_text(entries):
    body = json.dumps(entries, indent=2, ensure_ascii=False)
    return (
        "// Resource entries for the page. GENERATED from data/clark_county_resources.json by\n"
        "// src/build_site.py (FHC-26). Do not edit by hand.\n"
        "// Only entries with a last_verified date are included.\n"
        "(function (root) {\n"
        "  'use strict';\n"
        "\n"
        f"  var FHC_RESOURCES = {body};\n"
        "\n"
        "  root.FHCResources = FHC_RESOURCES;\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )


def copy_site(web_dir, out_dir):
    if os.path.exists(out_dir):
        shutil.rmtree(out_dir)
    shutil.copytree(web_dir, out_dir)


def build(root=ROOT, today=None):
    """Return {'ok': bool, 'problems': [str]}. Writes nothing if any check fails."""
    today = today or dt.date.today()
    data_path = os.path.join(root, "data", "clark_county_resources.json")
    web_dir = os.path.join(root, "web")
    index_path = os.path.join(web_dir, "index.html")
    out_js = os.path.join(web_dir, "data", "resources.js")

    try:
        with open(data_path, encoding="utf-8") as f:
            entries = json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        return {"ok": False, "problems": [f"could not read {data_path}: {exc}"]}

    problems = validate_data.validate_all(entries, today)
    if problems:
        return {"ok": False, "problems": problems}

    with open(index_path, encoding="utf-8") as f:
        html = f.read()
    problems = check_page_phones(html, allowed_phone_digits(entries))
    if problems:
        return {"ok": False, "problems": problems}

    steps_result = build_steps.build_steps(root)
    if not steps_result["ok"]:
        return {"ok": False, "problems": steps_result["problems"]}

    os.makedirs(os.path.dirname(out_js), exist_ok=True)
    with open(out_js, "w", encoding="utf-8", newline="\n") as f:
        f.write(resources_js_text(verified_entries(entries)))

    copy_site(web_dir, os.path.join(root, "build", "site"))
    return {"ok": True, "problems": []}


def main():
    result = build()
    if not result["ok"]:
        for p in result["problems"]:
            print(p)
        print(f"{len(result['problems'])} problem(s): build blocked")
        return 1
    print("Build OK: web/data/resources.js written; build/site/ copied")
    print("Next: FHC_SITE_DIR=build/site node --test tests/privacy.test.js (when the privacy test reads FHC_SITE_DIR)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
