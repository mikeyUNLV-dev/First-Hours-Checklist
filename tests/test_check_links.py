"""Tests for src/check_links.py (FHC-25). Network is faked; no real requests here.
Run: python -m unittest discover -s tests -p "test_*.py"
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import check_links  # noqa: E402


class ExtractTests(unittest.TestCase):
    def test_finds_https_links_and_ignores_tel_and_relative(self):
        html = ('<a href="https://rainn.org" rel="noopener noreferrer">x</a>'
                '<a href="tel:800-656-4673">call</a>'
                '<a href="css/style.css">local</a>')
        self.assertEqual(check_links.extract_links(html), ["https://rainn.org"])

    def test_ignores_non_https_schemes_in_anchors(self):
        self.assertEqual(check_links.extract_links('<a href="mailto:a@b.c">m</a>'), [])


class CollectTests(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.root, "web"))
        os.makedirs(os.path.join(self.root, "data"))
        os.makedirs(os.path.join(self.root, "content"))

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def write(self, rel, text):
        with open(os.path.join(self.root, rel), "w", encoding="utf-8") as f:
            f.write(text)

    def test_collects_page_links_resource_sources_and_claim_sources(self):
        self.write("web/index.html", '<a href="https://rainn.org">r</a>')
        self.write("data/clark_county_resources.json",
                   json.dumps([{"name": "A", "source": "https://example.org/a"}]))
        self.write("content/claims.json",
                   json.dumps([{"id": "C1", "source_url": "https://example.org/c",
                                "source_url_2": "https://example.org/c2"}]))
        urls = check_links.collect_urls(self.root)
        self.assertEqual(
            sorted(urls),
            sorted(["https://rainn.org", "https://example.org/a", "https://example.org/c",
                    "https://example.org/c2"]))

    def test_empty_claims_and_resources_are_fine(self):
        self.write("web/index.html", "<p>no links</p>")
        self.write("data/clark_county_resources.json", "[]")
        self.write("content/claims.json", "[]")
        self.assertEqual(check_links.collect_urls(self.root), [])

    def test_claim_with_no_source_url_is_skipped(self):
        self.write("web/index.html", "")
        self.write("data/clark_county_resources.json", "[]")
        self.write("content/claims.json", json.dumps([{"id": "E1", "source_url": ""}]))
        self.assertEqual(check_links.collect_urls(self.root), [])


class CheckTests(unittest.TestCase):
    def test_ok_status_is_not_a_problem(self):
        self.assertEqual(check_links.check_all(["https://a.example"], lambda u, m: 200)["fail"], [])

    def test_error_status_is_reported(self):
        problems = check_links.check_all(["https://a.example"], lambda u, m: 404)["fail"]
        self.assertEqual(len(problems), 1)
        self.assertIn("404", problems[0])
        self.assertIn("https://a.example", problems[0])

    def test_network_failure_is_reported_not_raised(self):
        def boom(url, method):
            raise OSError("no route")
        problems = check_links.check_all(["https://a.example"], boom)["fail"]
        self.assertEqual(len(problems), 1)
        self.assertIn("no route", problems[0])

    def test_non_https_urls_are_refused(self):
        problems = check_links.check_all(["http://a.example"], lambda u, m: 200)["fail"]
        self.assertEqual(len(problems), 1)
        self.assertIn("https", problems[0])

    def test_head_refused_falls_back_to_get(self):
        calls = []

        def fetch(url, method):
            calls.append(method)
            return 405 if method == "HEAD" else 200

        self.assertEqual(check_links.check_all(["https://a.example"], fetch)["fail"], [])
        self.assertEqual(calls, ["HEAD", "GET"])

    def test_problems_are_sorted_and_deduplicated(self):
        urls = ["https://b.example", "https://a.example", "https://a.example"]
        problems = check_links.check_all(urls, lambda u, m: 500)["fail"]
        self.assertEqual(len(problems), 2)
        self.assertIn("a.example", problems[0])

    def test_403_is_a_manual_check_not_a_failure(self):
        result = check_links.check_all(["https://rainn.org"], lambda u, m: 403)
        self.assertEqual(result["fail"], [])
        self.assertEqual(len(result["manual"]), 1)
        self.assertIn("browser", result["manual"][0])

    def test_429_is_a_manual_check(self):
        result = check_links.check_all(["https://a.example"], lambda u, m: 429)
        self.assertEqual(result["fail"], [])
        self.assertEqual(len(result["manual"]), 1)

    def test_500_is_still_a_failure(self):
        result = check_links.check_all(["https://a.example"], lambda u, m: 500)
        self.assertEqual(len(result["fail"]), 1)
        self.assertEqual(result["manual"], [])


if __name__ == "__main__":
    unittest.main()
