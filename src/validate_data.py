"""Validate data/clark_county_resources.json: schema, formats, and the 90-day staleness rule.

Build/test tool only. Python never ships to the browser.
Usage: python src/validate_data.py [path]   (exit 0 = clean, 1 = errors)
"""
import datetime as dt
import json
import os
import re
import sys

MAX_AGE_DAYS = 90
BASES = ("stated by the firm", "confirmed by us")
DEFAULT_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "clark_county_resources.json")

REQUIRED_STRINGS = [
    "name", "type", "phone", "address", "zip", "hours", "cost",
    "source", "confirmed_how", "verified_by",
]
REQUIRED_LISTS_NONEMPTY = ["languages", "offers"]
REQUIRED_OTHER = ["requires_police_report", "highlights", "last_verified"]
ATTORNEY_FIELDS = ["state_bar_standing", "state_bar_checked"]
ALL_FIELDS = set(REQUIRED_STRINGS + REQUIRED_LISTS_NONEMPTY + REQUIRED_OTHER)
# Optional. statewide: true means the entry is shown on every ZIP search (at the bottom), e.g. a state hotline.
OPTIONAL_OTHER = ["statewide", "services_note"]
# Fixed tags. Must match SERVICE_TAGS / LANGUAGE_TAGS in web/js/lookup.js.
SERVICE_TAGS = ["Hotline", "Advocacy", "Shelter", "Counseling", "Legal help", "Compensation", "Medical exam", "Transportation"]
LANGUAGE_TAGS = ["English", "Spanish", "Other on request", "Not stated: call to confirm"]

PHONE_RE = re.compile(r"^\d{3}-\d{3}-\d{4}$")
ZIP_RE = re.compile(r"^\d{5}$")


def _parse_date(value):
    if not isinstance(value, str):
        return None
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        return None


def _check_highlights(highlights):
    errors = []
    if not isinstance(highlights, list):
        return ["highlights must be a list"]
    for i, h in enumerate(highlights):
        if not isinstance(h, dict):
            errors.append(f"highlights[{i}] must be an object")
            continue
        if not isinstance(h.get("text"), str) or not h["text"].strip():
            errors.append(f"highlights[{i}] needs non-empty text")
        if h.get("basis") not in BASES:
            errors.append(f"highlights[{i}] basis must be one of {BASES}")
        if _parse_date(h.get("date")) is None:
            errors.append(f"highlights[{i}] needs a date (YYYY-MM-DD)")
    return errors


def validate_entry(entry, today):
    """Return a list of error strings for one resource entry (empty = valid)."""
    if not isinstance(entry, dict):
        return ["entry must be an object"]

    errors = []
    is_attorney = entry.get("type") == "attorney"
    allowed = set(ALL_FIELDS) | set(OPTIONAL_OTHER)
    if "statewide" in entry and not isinstance(entry["statewide"], bool):
        errors.append("statewide must be true or false")
    if "services_note" in entry and (not isinstance(entry["services_note"], str) or not entry["services_note"].strip()):
        errors.append("services_note must be a non-empty string")
    for tag in entry.get("offers") if isinstance(entry.get("offers"), list) else []:
        if tag not in SERVICE_TAGS:
            errors.append(f"offers tag not in fixed list: {tag!r}")
    for tag in entry.get("languages") if isinstance(entry.get("languages"), list) else []:
        if tag not in LANGUAGE_TAGS:
            errors.append(f"languages tag not in fixed list: {tag!r}")
    if is_attorney:
        allowed |= set(ATTORNEY_FIELDS)

    for field in REQUIRED_STRINGS:
        if field not in entry:
            errors.append(f"missing field: {field}")
        elif not isinstance(entry[field], str) or not entry[field].strip():
            errors.append(f"{field} must be a non-empty string")

    for field in REQUIRED_LISTS_NONEMPTY:
        value = entry.get(field)
        if field not in entry:
            errors.append(f"missing field: {field}")
        elif not isinstance(value, list) or not value or not all(isinstance(v, str) and v.strip() for v in value):
            errors.append(f"{field} must be a non-empty list of strings")

    if "requires_police_report" not in entry:
        errors.append("missing field: requires_police_report")
    elif not isinstance(entry["requires_police_report"], bool):
        errors.append("requires_police_report must be true or false")

    if "highlights" not in entry:
        errors.append("missing field: highlights")
    else:
        errors.extend(_check_highlights(entry["highlights"]))

    if "phone" in entry and isinstance(entry["phone"], str) and not PHONE_RE.match(entry["phone"]):
        errors.append("phone must look like 800-656-4673")

    if "zip" in entry and isinstance(entry["zip"], str) and not ZIP_RE.match(entry["zip"]):
        errors.append("zip must be five digits")

    if "source" in entry and isinstance(entry["source"], str) and not entry["source"].startswith("https://"):
        errors.append("source must be an https:// URL")

    if "last_verified" not in entry:
        errors.append("missing field: last_verified")
    else:
        verified = _parse_date(entry["last_verified"])
        if verified is None:
            errors.append("last_verified must be a date (YYYY-MM-DD)")
        elif verified > today:
            errors.append("last_verified is in the future")
        elif (today - verified).days > MAX_AGE_DAYS:
            errors.append(f"stale: last_verified is older than {MAX_AGE_DAYS} days")

    if is_attorney:
        for field in ATTORNEY_FIELDS:
            if field not in entry:
                errors.append(f"attorney missing field: {field}")
        if "state_bar_checked" in entry and _parse_date(entry["state_bar_checked"]) is None:
            errors.append("state_bar_checked must be a date (YYYY-MM-DD)")
    else:
        for field in ATTORNEY_FIELDS:
            if field in entry:
                errors.append(f"{field} is only allowed for attorney entries")

    for field in entry:
        if field not in allowed:
            errors.append(f"unknown field: {field}")

    return errors


def validate_all(entries, today):
    """Return a list of 'entry N (name): error' strings for a whole file's entries."""
    if not isinstance(entries, list):
        return ["top level must be a list of entries"]
    problems = []
    for i, entry in enumerate(entries):
        label = entry.get("name", "?") if isinstance(entry, dict) else "?"
        for err in validate_entry(entry, today):
            problems.append(f"entry {i} ({label}): {err}")
    return problems


def main(argv=None, today=None):
    argv = sys.argv[1:] if argv is None else argv
    path = argv[0] if argv else DEFAULT_PATH
    today = today or dt.date.today()
    try:
        with open(path, encoding="utf-8") as f:
            entries = json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        print(f"could not read {path}: {exc}")
        return 1
    problems = validate_all(entries, today)
    for p in problems:
        print(p)
    if problems:
        print(f"{len(problems)} problem(s) found")
        return 1
    print(f"OK: {len(entries) if isinstance(entries, list) else 0} entries valid")
    return 0


if __name__ == "__main__":
    sys.exit(main())
