"""Checks for content/guide_draft.json (FHC-4): every factual sentence has a registered claim,
every screen ends with a person to call, and banned phrases are absent. Run: python -m unittest discover -s tests -p "test_*.py"
"""
import json
import os
import re
import unittest

ROOT = os.path.join(os.path.dirname(__file__), "..")
GUIDE = os.path.join(ROOT, "content", "guide_draft.json")
CLAIMS = os.path.join(ROOT, "content", "claims.json")
BANNED = [r"\bbest\b", r"\btop\b", r"win rate", r"you must report"]


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def all_sentences(guide):
    for step in guide["steps"]:
        for s in step["sentences"]:
            yield step["title"], s
    for s in guide["minors_path"]["sentences"]:
        yield guide["minors_path"]["title"], s


class GuideDraftTests(unittest.TestCase):
    def setUp(self):
        self.guide = load(GUIDE)
        self.claim_ids = {c["id"] for c in load(CLAIMS)}

    def test_draft_is_marked_draft(self):
        self.assertEqual(self.guide["status"], "draft")

    def test_six_steps_and_minors_path_exist(self):
        self.assertEqual(len(self.guide["steps"]), 6)
        self.assertTrue(self.guide["minors_path"]["sentences"])

    def test_every_factual_sentence_has_a_registered_claim(self):
        for title, s in all_sentences(self.guide):
            if s["factual"]:
                self.assertTrue(s["claims"], f"{title}: no claim for: {s['text']}")
            for cid in s["claims"]:
                self.assertIn(cid, self.claim_ids, f"{title}: unknown claim {cid}")

    def test_non_factual_sentences_have_no_claims(self):
        for title, s in all_sentences(self.guide):
            if not s["factual"]:
                self.assertEqual(s["claims"], [], f"{title}: {s['text']}")

    def test_every_screen_ends_with_a_person_to_call(self):
        for step in self.guide["steps"]:
            last = step["sentences"][-1]["text"]
            self.assertIn("800-656-4673", last, f"step {step['id']} does not end with RAINN")

    def test_no_banned_phrases(self):
        for _title, s in all_sentences(self.guide):
            for pattern in BANNED:
                self.assertIsNone(re.search(pattern, s["text"], re.IGNORECASE), s["text"])

    def test_claims_used_in_the_guide_are_marked_confirm_or_verified(self):
        claims = {c["id"]: c for c in load(CLAIMS)}
        for _title, s in all_sentences(self.guide):
            for cid in s["claims"]:
                self.assertIn(claims[cid]["status"], ("Confirm", "Verified"), cid)


if __name__ == "__main__":
    unittest.main()
