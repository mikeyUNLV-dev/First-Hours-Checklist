"""Tests for src/build_steps.py (FHC-4 / FR-04, FR-05, FR-06): step data generation.

Covers the Verified-only filter, fail-closed handling of bad claim data, call-line and banned-phrase
checks, source fields, the generated JS file, and the build_steps() file writer.
Run: python -m unittest discover -s tests -p "test_*.py"
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "src"))

import build_steps as bs  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, ".."))
CALL = "Call RAINN at 800-656-4673, or text HOPE to 64673."
FIXED = "Options, not orders. The choice is yours."


def claim(status, cid="X-1"):
    return {
        "id": cid,
        "status": status,
        "source_url": f"https://example.gov/{cid}",
        "date_checked": "2026-11-02",
    }


def sentence(text, factual=True, claims=("X-1",)):
    return {"text": text, "factual": factual, "claims": list(claims)}


def call_sentence():
    return sentence(CALL, True, ("HOTLINE-RAINN-001",))


def good_steps(extra_sentences=None):
    """Six steps, each ending with the call line. extra_sentences applies to step 1 only."""
    steps = []
    for i in range(1, 7):
        sents = [sentence(f"Step {i} fact.", True, ("X-1",)), call_sentence()]
        if i == 1 and extra_sentences:
            sents = extra_sentences + [call_sentence()]
        steps.append({"id": i, "title": f"Title {i}", "sentences": sents})
    return steps


def good_guide(steps=None, minors=None):
    return {
        "status": "draft",
        "steps": steps if steps is not None else good_steps(),
        "minors_path": minors if minors is not None else {
            "title": "If you were under 18",
            "sentences": [sentence("Minor fact.", True, ("X-2",)), call_sentence()],
        },
    }


def good_claims(extra=None):
    claims = {
        "X-1": claim("Verified", "X-1"),
        "X-2": claim("Verified", "X-2"),
        "HOTLINE-RAINN-001": claim("Verified", "HOTLINE-RAINN-001"),
    }
    claims.update(extra or {})
    return claims


def model(guide=None, claims=None):
    return bs.make_model(guide if guide is not None else good_guide(),
                         claims if claims is not None else good_claims())


class FilterTests(unittest.TestCase):
    def test_verified_factual_sentence_is_kept(self):
        m, problems = model()
        self.assertEqual(problems, [])
        self.assertEqual(m["steps"][0]["lines"][0]["text"], "Step 1 fact.")

    def test_confirm_claim_is_shown_as_pending(self):
        guide = good_guide(good_steps([sentence("Unverified fact.", True, ("C-1",))]))
        claims = good_claims({"C-1": claim("Confirm", "C-1")})
        m, problems = bs.make_model(guide, claims)
        self.assertEqual(problems, [])
        line = [l for l in m["steps"][0]["lines"] if l["text"] == "Unverified fact."][0]
        self.assertTrue(line["pending"])

    def test_mixed_verified_and_confirm_claims_are_shown_as_pending(self):
        guide = good_guide(good_steps([sentence("Mixed.", True, ("X-1", "C-1"))]))
        claims = good_claims({"C-1": claim("Confirm", "C-1")})
        m, problems = bs.make_model(guide, claims)
        self.assertEqual(problems, [])
        line = [l for l in m["steps"][0]["lines"] if l["text"] == "Mixed."][0]
        self.assertTrue(line["pending"])

    def test_verified_sentence_is_not_pending(self):
        guide = good_guide(good_steps([sentence("Verified fact.", True, ("X-1",))]))
        m, _ = bs.make_model(guide, good_claims())
        line = [l for l in m["steps"][0]["lines"] if l["text"] == "Verified fact."][0]
        self.assertFalse(line["pending"])

    def test_all_verified_multi_claim_sentence_is_kept(self):
        guide = good_guide(good_steps([sentence("Two verified.", True, ("X-1", "X-2"))]))
        m, problems = bs.make_model(guide, good_claims())
        self.assertEqual(problems, [])
        self.assertIn("Two verified.", [l["text"] for l in m["steps"][0]["lines"]])

    def test_do_not_use_claim_drops_the_sentence(self):
        guide = good_guide(good_steps([sentence("Old rule.", True, ("OLD-1",))]))
        claims = good_claims({"OLD-1": claim("Do not use", "OLD-1")})
        m, problems = bs.make_model(guide, claims)
        self.assertEqual(problems, [])
        self.assertNotIn("Old rule.", [l["text"] for l in m["steps"][0]["lines"]])

    def test_non_factual_fixed_wording_is_always_kept(self):
        guide = good_guide(good_steps([sentence(FIXED, False, ())]))
        m, problems = bs.make_model(guide, good_claims())
        self.assertEqual(problems, [])
        self.assertEqual(m["steps"][0]["lines"][0], {"text": FIXED, "claims": [], "pending": False,
                                                     "category": "shared", "heading": ""})

    def test_order_of_steps_and_lines_is_preserved(self):
        guide = good_guide(good_steps([
            sentence("First.", True, ("X-1",)),
            sentence(FIXED, False, ()),
            sentence("Third.", True, ("X-1",)),
        ]))
        m, _ = bs.make_model(guide, good_claims())
        self.assertEqual([s["id"] for s in m["steps"]], [1, 2, 3, 4, 5, 6])
        self.assertEqual([s["title"] for s in m["steps"]], [f"Title {i}" for i in range(1, 7)])
        self.assertEqual([l["text"] for l in m["steps"][0]["lines"]][:3], ["First.", FIXED, "Third."])

    def test_model_is_deterministic(self):
        self.assertEqual(model(), model())

    def test_input_guide_is_not_mutated(self):
        guide = good_guide()
        snapshot = json.dumps(guide, sort_keys=True)
        bs.make_model(guide, good_claims())
        self.assertEqual(json.dumps(guide, sort_keys=True), snapshot)


class FailClosedTests(unittest.TestCase):
    def test_unknown_claim_id_drops_sentence_and_reports_problem(self):
        guide = good_guide(good_steps([sentence("Ghost.", True, ("NOPE-9",))]))
        m, problems = bs.make_model(guide, good_claims())
        self.assertNotIn("Ghost.", [l["text"] for l in m["steps"][0]["lines"]])
        self.assertTrue(any("NOPE-9" in p for p in problems))

    def test_factual_sentence_without_claims_reports_problem(self):
        guide = good_guide(good_steps([sentence("No claim.", True, ())]))
        m, problems = bs.make_model(guide, good_claims())
        self.assertNotIn("No claim.", [l["text"] for l in m["steps"][0]["lines"]])
        self.assertTrue(any("No claim." in p for p in problems))

    def test_non_factual_sentence_with_claims_reports_problem(self):
        guide = good_guide(good_steps([sentence(FIXED, False, ("X-1",))]))
        _, problems = bs.make_model(guide, good_claims())
        self.assertTrue(any("non-factual" in p.lower() or "factual" in p.lower() for p in problems))

    def test_missing_factual_flag_reports_problem(self):
        guide = good_guide(good_steps([{"text": "Flag missing.", "claims": ["X-1"]}]))
        _, problems = bs.make_model(guide, good_claims())
        self.assertTrue(problems)

    def test_empty_or_blank_text_reports_problem(self):
        for text in ("", "   "):
            guide = good_guide(good_steps([sentence(text, False, ())]))
            _, problems = bs.make_model(guide, good_claims())
            self.assertTrue(problems, repr(text))

    def test_unknown_status_is_treated_as_not_verified(self):
        guide = good_guide(good_steps([sentence("Odd status.", True, ("ODD-1",))]))
        claims = good_claims({"ODD-1": claim("Maybe", "ODD-1")})
        m, problems = bs.make_model(guide, claims)
        self.assertNotIn("Odd status.", [l["text"] for l in m["steps"][0]["lines"]])
        self.assertEqual(problems, [])

    def test_verified_claim_missing_source_reports_problem(self):
        claims = good_claims({"X-1": {"id": "X-1", "status": "Verified", "date_checked": "2026-11-02"}})
        _, problems = bs.make_model(good_guide(), claims)
        self.assertTrue(any("X-1" in p and "source" in p.lower() for p in problems))

    def test_verified_claim_missing_date_reports_problem(self):
        claims = good_claims({"X-1": {"id": "X-1", "status": "Verified", "source_url": "https://e.gov/x"}})
        _, problems = bs.make_model(good_guide(), claims)
        self.assertTrue(any("X-1" in p and "date" in p.lower() for p in problems))


class StructureTests(unittest.TestCase):
    def test_wrong_number_of_steps_reports_problem(self):
        guide = good_guide(good_steps()[:5])
        _, problems = bs.make_model(guide, good_claims())
        self.assertTrue(any("6" in p for p in problems))

    def test_step_without_call_at_the_end_reports_problem(self):
        steps = good_steps()
        steps[2]["sentences"] = [sentence("No call here.", True, ("X-1",))]
        _, problems = bs.make_model(good_guide(steps), good_claims())
        self.assertTrue(any("Title 3" in p or "step 3" in p.lower() for p in problems))

    def test_step_whose_call_line_is_dropped_reports_problem(self):
        steps = good_steps()
        steps[0]["sentences"][-1] = sentence(CALL, True, ("C-9",))
        claims = good_claims({"C-9": claim("Do not use", "C-9")})
        _, problems = bs.make_model(good_guide(steps), claims)
        self.assertTrue(problems)

    def test_pending_call_line_is_still_a_call_line(self):
        steps = good_steps()
        steps[0]["sentences"][-1] = sentence(CALL, True, ("C-9",))
        claims = good_claims({"C-9": claim("Confirm", "C-9")})
        _, problems = bs.make_model(good_guide(steps), claims)
        self.assertEqual(problems, [])

    def test_911_counts_as_a_call_line(self):
        steps = good_steps()
        steps[0]["sentences"][-1] = sentence("If you are in danger right now, call 911.", False, ())
        _, problems = bs.make_model(good_guide(steps), good_claims())
        self.assertEqual(problems, [])

    def test_missing_minors_path_reports_problem(self):
        guide = good_guide()
        del guide["minors_path"]
        _, problems = bs.make_model(guide, good_claims())
        self.assertTrue(any("minors" in p.lower() for p in problems))

    def test_minors_path_must_end_with_a_call(self):
        minors = {"title": "If you were under 18", "sentences": [sentence("Only fact.", True, ("X-2",))]}
        _, problems = bs.make_model(good_guide(minors=minors), good_claims())
        self.assertTrue(any("minors" in p.lower() for p in problems))

    def test_minors_path_is_included_in_the_model(self):
        m, problems = model()
        self.assertEqual(problems, [])
        self.assertEqual(m["minors"]["title"], "If you were under 18")
        self.assertEqual(m["minors"]["lines"][0]["text"], "Minor fact.")

    def test_banned_phrase_in_visible_text_reports_problem(self):
        guide = good_guide(good_steps([sentence(FIXED + " The best choice.", False, ())]))
        _, problems = bs.make_model(guide, good_claims())
        self.assertTrue(any("best" in p for p in problems))

    def test_banned_phrase_in_a_pending_sentence_is_reported(self):
        guide = good_guide(good_steps([sentence("Best lawyer.", True, ("C-1",))]))
        claims = good_claims({"C-1": claim("Confirm", "C-1")})
        _, problems = bs.make_model(guide, claims)
        self.assertTrue(any("banned phrase" in p for p in problems))

    def test_banned_phrase_inside_a_do_not_use_sentence_is_not_reported(self):
        guide = good_guide(good_steps([sentence("Best lawyer.", True, ("C-1",))]))
        claims = good_claims({"C-1": claim("Do not use", "C-1")})
        _, problems = bs.make_model(guide, claims)
        self.assertEqual(problems, [])

    def test_word_boundary_avoids_false_banned_match(self):
        guide = good_guide(good_steps([sentence("Stop and rest.", False, ())]))
        _, problems = bs.make_model(guide, good_claims())
        self.assertEqual(problems, [])


class ClaimsMapTests(unittest.TestCase):
    def test_claims_map_lists_only_claims_that_are_shown(self):
        claims = good_claims({"UNUSED-1": claim("Verified", "UNUSED-1")})
        m, _ = bs.make_model(good_guide(), claims)
        self.assertIn("X-1", m["claims"])
        self.assertIn("HOTLINE-RAINN-001", m["claims"])
        self.assertNotIn("UNUSED-1", m["claims"])

    def test_claims_map_carries_host_and_date_not_full_url(self):
        m, _ = model()
        self.assertEqual(m["claims"]["X-1"], {"host": "example.gov", "date_checked": "2026-11-02"})
        self.assertNotIn("https://", bs.steps_js_text(m))

    def test_source_host_keeps_subdomain_and_drops_path_and_query(self):
        claims = good_claims({"X-1": {
            "id": "X-1", "status": "Verified",
            "source_url": "https://hotlines.rainn.org/path?messaging_service_key=abc",
            "date_checked": "2026-11-02",
        }})
        m, problems = bs.make_model(good_guide(), claims)
        self.assertEqual(problems, [])
        self.assertEqual(m["claims"]["X-1"]["host"], "hotlines.rainn.org")

    def test_non_https_source_reports_problem(self):
        for url in ("http://example.gov/x", "javascript:alert(1)", "example.gov", "https://", 123):
            claims = good_claims({"X-1": {"id": "X-1", "status": "Verified", "source_url": url,
                                          "date_checked": "2026-11-02"}})
            _, problems = bs.make_model(good_guide(), claims)
            self.assertTrue(any("https" in p for p in problems), repr(url))

    def test_claims_for_dropped_sentences_are_not_listed(self):
        guide = good_guide(good_steps([sentence("Unverified.", True, ("C-1",))]))
        claims = good_claims({"C-1": claim("Confirm", "C-1")})
        m, _ = bs.make_model(guide, claims)
        self.assertNotIn("C-1", m["claims"])


class JsOutputTests(unittest.TestCase):
    def test_js_file_declares_the_api_and_is_ascii(self):
        m, _ = model()
        text = bs.steps_js_text(m)
        self.assertIn("FHCSteps", text)
        self.assertTrue(text.isascii())

    def test_embedded_json_round_trips(self):
        m, _ = model()
        text = bs.steps_js_text(m)
        start = text.index("var FHC_STEPS = ") + len("var FHC_STEPS = ")
        end = text.index(";\n", start)
        self.assertEqual(json.loads(text[start:end]), m)

    def test_no_script_close_tag_can_appear_in_the_js(self):
        guide = good_guide(good_steps([sentence("Tricky </script> text.", False, ())]))
        m, _ = bs.make_model(guide, good_claims())
        self.assertNotIn("</script", bs.steps_js_text(m).lower())

    def test_non_ascii_text_is_escaped(self):
        guide = good_guide(good_steps([sentence("Dash — and   sep.", False, ())]))
        m, _ = bs.make_model(guide, good_claims())
        text = bs.steps_js_text(m)
        self.assertTrue(text.isascii())
        self.assertNotIn(" ", text)


class BuildFileTests(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="fhc_steps_")
        os.makedirs(os.path.join(self.root, "content"))
        os.makedirs(os.path.join(self.root, "web"))

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def write_json(self, rel, data):
        with open(os.path.join(self.root, rel), "w", encoding="utf-8") as f:
            json.dump(data, f)

    def out_path(self):
        return os.path.join(self.root, "web", "data", "steps.js")

    def test_success_writes_the_js_file(self):
        self.write_json("content/guide_draft.json", good_guide())
        self.write_json("content/claims.json", list(good_claims().values()))
        result = bs.build_steps(self.root)
        self.assertTrue(result["ok"], result["problems"])
        self.assertTrue(os.path.exists(self.out_path()))

    def test_problem_writes_nothing(self):
        bad = good_guide(good_steps()[:5])
        self.write_json("content/guide_draft.json", bad)
        self.write_json("content/claims.json", list(good_claims().values()))
        result = bs.build_steps(self.root)
        self.assertFalse(result["ok"])
        self.assertFalse(os.path.exists(self.out_path()))

    def test_missing_guide_is_a_problem(self):
        self.write_json("content/claims.json", list(good_claims().values()))
        result = bs.build_steps(self.root)
        self.assertFalse(result["ok"])
        self.assertTrue(result["problems"])

    def test_invalid_json_is_a_problem(self):
        with open(os.path.join(self.root, "content", "guide_draft.json"), "w", encoding="utf-8") as f:
            f.write("{not json")
        self.write_json("content/claims.json", list(good_claims().values()))
        result = bs.build_steps(self.root)
        self.assertFalse(result["ok"])

    def test_missing_claims_register_is_a_problem(self):
        self.write_json("content/guide_draft.json", good_guide())
        result = bs.build_steps(self.root)
        self.assertFalse(result["ok"])

    def test_claims_register_must_be_a_list(self):
        self.write_json("content/guide_draft.json", good_guide())
        self.write_json("content/claims.json", {"not": "a list"})
        result = bs.build_steps(self.root)
        self.assertFalse(result["ok"])

    def test_claims_entries_without_id_are_ignored_not_crashing(self):
        self.write_json("content/guide_draft.json", good_guide())
        self.write_json("content/claims.json", [{"status": "Verified"}, "junk"] + list(good_claims().values()))
        result = bs.build_steps(self.root)
        self.assertTrue(result["ok"], result["problems"])


class RealContentTests(unittest.TestCase):
    """Runs against the project's real guide draft and claims register."""

    def test_real_guide_builds_with_no_problems(self):
        with open(os.path.join(ROOT, "content", "guide_draft.json"), encoding="utf-8") as f:
            guide = json.load(f)
        with open(os.path.join(ROOT, "content", "claims.json"), encoding="utf-8") as f:
            claims = {c["id"]: c for c in json.load(f)}
        m, problems = bs.make_model(guide, claims)
        self.assertEqual(problems, [])
        self.assertEqual(len(m["steps"]), 6)

    def test_real_output_contains_only_verified_claims(self):
        with open(os.path.join(ROOT, "content", "guide_draft.json"), encoding="utf-8") as f:
            guide = json.load(f)
        with open(os.path.join(ROOT, "content", "claims.json"), encoding="utf-8") as f:
            claims = {c["id"]: c for c in json.load(f)}
        m, _ = bs.make_model(guide, claims)
        for cid in m["claims"]:
            self.assertEqual(claims[cid]["status"], "Verified", cid)


if __name__ == "__main__":
    unittest.main()
