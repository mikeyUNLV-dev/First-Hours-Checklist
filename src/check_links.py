"""Check that every outside link the project depends on still loads (FHC-25).

Checks: https links on the page (web/*.html), the source of every resource entry, and the
source URLs in content/claims.json. Build/test tool only. Python never ships to the browser.
This tool makes network requests, so run it on your own machine. It sends no survivor data.

Usage: python src/check_links.py   (exit 0 = all links load, 1 = problems found)
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
TIMEOUT_SECONDS = 15
USER_AGENT = "FHC-link-check/1.0 (build tool; no personal data)"

HREF_RE = re.compile(r'<a\b[^>]*?\bhref="(https://[^"]+)"', re.IGNORECASE)


def extract_links(html):
    """Return the https:// hrefs on <a> tags, in order."""
    return HREF_RE.findall(html)


def _load_json(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def collect_urls(root=ROOT):
    """Return the sorted, unique set of outside URLs the project depends on."""
    urls = set()
    web_dir = os.path.join(root, "web")
    for dirpath, _dirs, files in os.walk(web_dir):
        for name in files:
            if name.endswith(".html"):
                with open(os.path.join(dirpath, name), encoding="utf-8") as f:
                    urls.update(extract_links(f.read()))

    for entry in _load_json(os.path.join(root, "data", "clark_county_resources.json")):
        if isinstance(entry, dict) and str(entry.get("source", "")).startswith("https://"):
            urls.add(entry["source"])

    for claim in _load_json(os.path.join(root, "content", "claims.json")):
        if not isinstance(claim, dict):
            continue
        for key in ("source_url", "source_url_2"):
            value = str(claim.get(key, "") or "")
            if value.startswith("https://"):
                urls.add(value)

    return sorted(urls)


def _fetch(url, method):
    """Return the HTTP status code. Raises OSError (or a subclass) on network failure."""
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return response.status
    except urllib.error.HTTPError as exc:
        return exc.code


MANUAL_CODES = {401, 403, 429}


def check_one(url, fetch):
    """Return ('fail' | 'manual', message) for this URL, or None if it loads.

    'manual' means the site refused an automated request (for example, HTTP 403). A person
    should open the link in a browser; it is not counted as a failure.
    """
    if not url.startswith("https://"):
        return ("fail", f"{url}: not an https link")
    try:
        status = fetch(url, "HEAD")
    except Exception as exc:  # network errors are reported, not raised
        return ("fail", f"{url}: {exc}")
    if status >= 400:
        # Some servers refuse HEAD. Try GET before reporting.
        try:
            status = fetch(url, "GET")
        except Exception as exc:
            return ("fail", f"{url}: {exc}")
    if status in MANUAL_CODES:
        return ("manual", f"{url}: HTTP {status}. The site refuses automated checks; open it in a browser.")
    if status >= 400:
        return ("fail", f"{url}: HTTP {status}")
    return None


def check_all(urls, fetch):
    """Return {'fail': [...], 'manual': [...]}, each sorted. Empty lists = all links load."""
    result = {"fail": [], "manual": []}
    for url in sorted(set(urls)):
        outcome = check_one(url, fetch)
        if outcome:
            result[outcome[0]].append(outcome[1])
    return {kind: sorted(items) for kind, items in result.items()}


def main():
    urls = collect_urls(ROOT)
    if not urls:
        print("No outside links to check.")
        return 0
    print(f"Checking {len(urls)} link(s)...")
    result = check_all(urls, _fetch)
    for m in result["manual"]:
        print("MANUAL:", m)
    for p in result["fail"]:
        print(p)
    if result["fail"]:
        print(f"{len(result['fail'])} problem(s) found")
        return 1
    if result["manual"]:
        print(f"OK: no failures. {len(result['manual'])} link(s) need a manual check.")
        return 0
    print("OK: all links load")
    return 0


if __name__ == "__main__":
    sys.exit(main())
