"""Tests for branch-specific ML evaluation engine contract (app.ml.predictor)."""

from app.db.seed import CASE_SEEDS
from app.ml.predictor import get_evaluator


def _case_rubric(case_code: str) -> dict:
    for case in CASE_SEEDS:
        if case["case_code"] == case_code:
            return case["rubric_json"]
    raise AssertionError(f"Missing seed case {case_code}")


def test_ml_status_covers_all_seven_branches():
    evaluator = get_evaluator()
    status = evaluator.status()

    assert bool(status.get("trained", status.get("model_loaded"))) is True
    assert status["samples"] > 0
    assert status["mae"] >= 0.0
    assert 0.0 <= status["accuracy"] <= 1.0
    assert 0.0 <= status["f1_macro"] <= 1.0
    assert set(status["branches_covered"]) >= {
        "obgyn",
        "neurosurgery",
        "medicine",
        "paediatrics",
        "ent",
        "ophthalmology",
        "orthopaedics",
    }


def test_ml_evaluate_latency_and_competent_vs_remediation():
    evaluator = get_evaluator()
    obgyn_rubric = _case_rubric("OBG-001")

    strong_submission = {
        "primary_diagnosis": "Severe Pre-eclampsia with HELLP Syndrome",
        "differentials": ["Eclampsia", "Acute fatty liver of pregnancy", "Placental abruption"],
        "history_findings": "34 weeks gestation, frontal headache, blurred vision, scotomata, right upper quadrant pain, dark urine.",
        "exam_findings": "BP 172/114 mmHg, brisk deep tendon reflexes, ankle clonus, RUQ tenderness, pedal edema.",
        "investigations": ["CBC platelet count", "Liver function tests AST ALT LDH", "Coagulation profile PT INR", "Renal function", "Cardiotocography fetal ultrasound"],
        "management_plan": "Start magnesium sulfate loading and maintenance, IV labetalol antihypertensive, blood product crossmatch, and urgent delivery after stabilization.",
        "red_flags_identified": ["Imminent eclampsia", "Hepatic subcapsular hematoma rupture", "Disseminated intravascular coagulation", "Placental abruption"],
        "aetcom_notes": "Explained maternal fetal urgency empathetically and obtained informed consent for urgent delivery.",
    }
    strong_res = evaluator.evaluate(strong_submission, obgyn_rubric, "obgyn")

    assert strong_res["latency_ms"] < 1000.0
    assert strong_res["ml_score"] >= 70.0
    assert strong_res["verdict"] == "COMPETENT"
    assert 0.0 <= strong_res["confidence"] <= 1.0
    assert set(strong_res["cognitive_scores"].keys()) == {
        "problem_solving",
        "comprehension",
        "recall",
    }
    assert isinstance(strong_res["feedback"], list) and len(strong_res["feedback"]) >= 1

    neuro_rubric = _case_rubric("NEU-001")
    weak_submission = {
        "primary_diagnosis": "Tension Headache",
        "differentials": ["Migraine"],
        "history_findings": "Headache after minor bump.",
        "exam_findings": "Drowsy patient.",
        "investigations": ["Lumbar puncture"],
        "management_plan": "Paracetamol and discharge home.",
        "red_flags_identified": [],
        "aetcom_notes": "",
    }
    weak_res = evaluator.evaluate(weak_submission, neuro_rubric, "neurosurgery")

    assert weak_res["latency_ms"] < 1000.0
    assert weak_res["ml_score"] < strong_res["ml_score"]
    assert weak_res["verdict"] in {"NEEDS_REMEDIATION", "NOT_COMPETENT"}
    assert len(weak_res["missed_red_flags"]) >= 1


def test_ml_retrain_returns_updated_status():
    evaluator = get_evaluator()
    status = evaluator.retrain()
    assert bool(status.get("trained", status.get("status") == "retrained")) is True
    assert status["samples"] > 0
