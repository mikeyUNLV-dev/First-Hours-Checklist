"""Tests for src/validate_data.py. Run: python -m unittest discover -s tests -p "test_*.py" """
import copy
import datetime as dt
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, os.path.join(ROOT, "src"))

import validate_data as vd  # noqa: E402

TODAY = dt.date(2026, 11, 1)

# Fictional fixture for tests only. Never copy into data/ without verification.
GOOD_ENTRY = {
    "name": "Test Org",
    "type": "advocacy",
    "phone": "555-555-0100",
    "address": "1 Example Way, Las Vegas, NV",
    "zip": "89101",
    "hours": "Test hours",
    "languages": ["English"],
    "cost": "Free",
    "offers": ["Advocacy"],
    "requires_police_report": False,
    "highlights": [
        {"text": "Test highlight", "basis": "confirmed by us", "date": "2026-10-01"}
    ],
    "source": "https://example.com/",
    "confirmed_how": "Phone call",
    "last_verified": "2026-10-01",
    "verified_by": "Tester",
}

ATTORNEY_ENTRY = dict(
    GOOD_ENTRY,
    type="attorney",
    state_bar_standing="Active (test)",
    state_bar_checked="2026-10-01",
)


def errors_for(entry, today=TODAY):
    return vd.validate_entry(entry, today)


class ValidEntryTests(unittest.TestCase):
    def test_good_entry_has_no_errors(self):
        self.assertEqual(errors_for(GOOD_ENTRY), [])

    def test_missing_required_field_is_reported(self):
        entry = copy.deepcopy(GOOD_ENTRY)
        del entry["phone"]
        self.assertTrue(any("phone" in e for e in errors_for(entry)))

    def test_empty_required_string_is_reported(self):
        entry = dict(GOOD_ENTRY, name="   ")
        self.assertTrue(any("name" in e for e in errors_for(entry)))

    def test_unknown_field_is_reported(self):
        entry = dict(GOOD_ENTRY, nickname="x")
        self.assertTrue(any("nickname" in e for e in errors_for(entry)))


class FormatTests(unittest.TestCase):
    def test_phone_must_be_ddd_ddd_dddd(self):
        for bad in ["5555550100", "555-555-010", "(555) 555-0100", "555-555-01000"]:
            with self.subTest(phone=bad):
                self.assertTrue(any("phone" in e for e in errors_for(dict(GOOD_ENTRY, phone=bad))))

    def test_zip_must_be_five_digits(self):
        for bad in ["8910", "891011", "89101-1234", "ABCDE"]:
            with self.subTest(zip=bad):
                self.assertTrue(any("zip" in e for e in errors_for(dict(GOOD_ENTRY, zip=bad))))

    def test_source_must_be_https(self):
        entry = dict(GOOD_ENTRY, source="http://example.com/")
        self.assertTrue(any("source" in e for e in errors_for(entry)))

    def test_requires_police_report_must_be_boolean(self):
        entry = dict(GOOD_ENTRY, requires_police_report="no")
        self.assertTrue(any("requires_police_report" in e for e in errors_for(entry)))

    def test_languages_and_offers_must_be_nonempty_lists(self):
        self.assertTrue(any("languages" in e for e in errors_for(dict(GOOD_ENTRY, languages=[]))))
        self.assertTrue(any("offers" in e for e in errors_for(dict(GOOD_ENTRY, offers="Advocacy"))))

    def test_free_text_tags_are_rejected(self):
        self.assertTrue(any("not in fixed list" in e for e in errors_for(dict(GOOD_ENTRY, offers=["Free-text service"]))))
        self.assertTrue(any("not in fixed list" in e for e in errors_for(dict(GOOD_ENTRY, languages=["Klingon"]))))

    def test_bad_date_format_is_reported(self):
        entry = dict(GOOD_ENTRY, last_verified="10/01/2026")
        self.assertTrue(any("last_verified" in e for e in errors_for(entry)))


class HighlightTests(unittest.TestCase):
    def test_highlight_basis_must_be_one_of_two_values(self):
        entry = dict(GOOD_ENTRY, highlights=[{"text": "x", "basis": "trust me", "date": "2026-10-01"}])
        self.assertTrue(any("basis" in e for e in errors_for(entry)))

    def test_highlight_needs_text_basis_and_date(self):
        entry = dict(GOOD_ENTRY, highlights=[{"text": "x", "basis": "stated by the firm"}])
        self.assertTrue(any("date" in e for e in errors_for(entry)))

    def test_both_basis_values_are_accepted(self):
        entry = dict(GOOD_ENTRY, highlights=[
            {"text": "a", "basis": "stated by the firm", "date": "2026-10-01"},
            {"text": "b", "basis": "confirmed by us", "date": "2026-10-01"},
        ])
        self.assertEqual(errors_for(entry), [])


class StaleTests(unittest.TestCase):
    def test_verified_exactly_90_days_ago_is_fine(self):
        entry = dict(GOOD_ENTRY, last_verified=(TODAY - dt.timedelta(days=90)).isoformat())
        self.assertEqual(errors_for(entry), [])

    def test_verified_91_days_ago_is_stale(self):
        entry = dict(GOOD_ENTRY, last_verified=(TODAY - dt.timedelta(days=91)).isoformat())
        self.assertTrue(any("stale" in e for e in errors_for(entry)))

    def test_future_verification_date_is_reported(self):
        entry = dict(GOOD_ENTRY, last_verified="2027-01-01")
        self.assertTrue(any("last_verified" in e for e in errors_for(entry)))


class AttorneyTests(unittest.TestCase):
    def test_attorney_with_state_bar_fields_is_valid(self):
        self.assertEqual(errors_for(ATTORNEY_ENTRY), [])

    def test_attorney_missing_state_bar_standing_is_reported(self):
        entry = copy.deepcopy(ATTORNEY_ENTRY)
        del entry["state_bar_standing"]
        self.assertTrue(any("state_bar_standing" in e for e in errors_for(entry)))

    def test_attorney_missing_state_bar_check_date_is_reported(self):
        entry = copy.deepcopy(ATTORNEY_ENTRY)
        del entry["state_bar_checked"]
        self.assertTrue(any("state_bar_checked" in e for e in errors_for(entry)))

    def test_non_attorney_must_not_carry_state_bar_fields(self):
        entry = dict(GOOD_ENTRY, state_bar_standing="Active (test)")
        self.assertTrue(any("state_bar_standing" in e for e in errors_for(entry)))


class FileTests(unittest.TestCase):
    def _write(self, data):
        handle, path = tempfile.mkstemp(suffix=".json")
        with os.fdopen(handle, "w", encoding="utf-8") as f:
            if isinstance(data, str):
                f.write(data)
            else:
                json.dump(data, f)
        self.addCleanup(os.remove, path)
        return path

    def test_empty_list_is_valid_skeleton(self):
        self.assertEqual(vd.main([self._write([])], today=TODAY), 0)

    def test_valid_file_returns_zero(self):
        self.assertEqual(vd.main([self._write([GOOD_ENTRY])], today=TODAY), 0)

    def test_invalid_entry_returns_one(self):
        bad = dict(GOOD_ENTRY, phone="nope")
        self.assertEqual(vd.main([self._write([bad])], today=TODAY), 1)

    def test_top_level_must_be_a_list(self):
        self.assertEqual(vd.main([self._write({"name": "x"})], today=TODAY), 1)

    def test_malformed_json_returns_one(self):
        self.assertEqual(vd.main([self._write("{not json")], today=TODAY), 1)


if __name__ == "__main__":
    unittest.main()
