"""Tests for src/build_site.py (FHC-26). Run: python -m unittest discover -s tests -p "test_*.py"."""
import datetime as dt
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import build_site  # noqa: E402

TODAY = dt.date(2026, 11, 2)

VALID_ENTRY = {
    "name": "Test Clinic",
    "type": "clinic",
    "phone": "702-555-0100",
    "address": "1 Main St, Las Vegas, NV 89101",
    "zip": "89101",
    "hours": "Mon-Fri 9-5",
    "languages": ["English"],
    "cost": "Free",
    "offers": ["Medical exam"],
    "requires_police_report": False,
    "highlights": [{"text": "Offers exams", "basis": "stated by the firm", "date": "2026-10-15"}],
    "source": "https://example.org/clinic",
    "confirmed_how": "phone call",
    "verified_by": "tester",
    "last_verified": "2026-10-15",
}

INDEX_HTML = """<!doctype html><html><body>
<a href="tel:800-656-4673">800-656-4673</a>
<a href="tel:988">988</a>
</body></html>"""


class BuildSiteTests(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.root, "data"))
        os.makedirs(os.path.join(self.root, "web", "data"))
        with open(os.path.join(self.root, "web", "index.html"), "w", encoding="utf-8") as f:
            f.write(INDEX_HTML)
        # Minimal valid step data (FHC-4): six steps, each ending with the RAINN line, which is Verified.
        os.makedirs(os.path.join(self.root, "content"))
        call = {"text": "Call RAINN at 800-656-4673.", "factual": True, "claims": ["HOTLINE-RAINN-001"]}
        steps = [
            {"id": i, "title": f"Step {i}", "sentences": [call]} for i in range(1, 7)
        ]
        guide = {"steps": steps, "minors_path": {"title": "Under 18", "sentences": [call]}}
        claims = [{
            "id": "HOTLINE-RAINN-001",
            "status": "Verified",
            "source_url": "https://rainn.org/",
            "date_checked": "2026-11-02",
        }]
        with open(os.path.join(self.root, "content", "guide_draft.json"), "w", encoding="utf-8") as f:
            json.dump(guide, f)
        with open(os.path.join(self.root, "content", "claims.json"), "w", encoding="utf-8") as f:
            json.dump(claims, f)

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def write_data(self, entries):
        with open(os.path.join(self.root, "data", "clark_county_resources.json"), "w", encoding="utf-8") as f:
            json.dump(entries, f)

    def resources_js(self):
        with open(os.path.join(self.root, "web", "data", "resources.js"), encoding="utf-8") as f:
            return f.read()

    def test_empty_data_writes_an_empty_list_and_passes(self):
        self.write_data([])
        result = build_site.build(self.root, TODAY)
        self.assertTrue(result["ok"], result["problems"])
        self.assertIn("var FHC_RESOURCES = [];", self.resources_js())

    def test_verified_entry_is_published(self):
        self.write_data([VALID_ENTRY])
        result = build_site.build(self.root, TODAY)
        self.assertTrue(result["ok"], result["problems"])
        js = self.resources_js()
        self.assertIn("Test Clinic", js)
        self.assertIn("702-555-0100", js)

    def test_entry_without_last_verified_blocks_the_build(self):
        entry = dict(VALID_ENTRY)
        del entry["last_verified"]
        self.write_data([entry])
        result = build_site.build(self.root, TODAY)
        self.assertFalse(result["ok"])
        self.assertFalse(os.path.exists(os.path.join(self.root, "web", "data", "resources.js")))

    def test_stale_entry_blocks_the_build(self):
        entry = dict(VALID_ENTRY, last_verified="2026-06-01")
        self.write_data([entry])
        result = build_site.build(self.root, TODAY)
        self.assertFalse(result["ok"])
        self.assertTrue(any("stale" in p for p in result["problems"]))

    def test_invalid_data_keeps_the_previous_resources_file(self):
        self.write_data([])
        build_site.build(self.root, TODAY)
        before = self.resources_js()
        self.write_data([dict(VALID_ENTRY, phone="7025550100")])
        result = build_site.build(self.root, TODAY)
        self.assertFalse(result["ok"])
        self.assertEqual(self.resources_js(), before)

    def test_page_phone_not_in_verified_table_blocks_the_build(self):
        with open(os.path.join(self.root, "web", "index.html"), "w", encoding="utf-8") as f:
            f.write('<a href="tel:800-555-0199">call</a>')
        self.write_data([])
        result = build_site.build(self.root, TODAY)
        self.assertFalse(result["ok"])
        self.assertTrue(any("800-555-0199" in p for p in result["problems"]))

    def test_page_phone_from_verified_entry_passes(self):
        with open(os.path.join(self.root, "web", "index.html"), "w", encoding="utf-8") as f:
            f.write('<a href="tel:702-555-0100">call</a>')
        self.write_data([VALID_ENTRY])
        result = build_site.build(self.root, TODAY)
        self.assertTrue(result["ok"], result["problems"])

    def test_hotline_numbers_are_allowed_without_data(self):
        self.write_data([])
        result = build_site.build(self.root, TODAY)
        self.assertTrue(result["ok"], result["problems"])

    def test_build_copies_the_site_to_build_site(self):
        self.write_data([])
        result = build_site.build(self.root, TODAY)
        self.assertTrue(result["ok"], result["problems"])
        copied = os.path.join(self.root, "build", "site", "index.html")
        self.assertTrue(os.path.exists(copied))
        self.assertTrue(os.path.exists(os.path.join(self.root, "build", "site", "data", "resources.js")))


if __name__ == "__main__":
    unittest.main()
