"""End-to-end API tests: Auth, CSRF, RBAC 403, AES-GCM DB privacy, ML flow, and Faculty override."""

import os
import tempfile
from pathlib import Path

# Configure isolated temporary database before importing application modules
_TMP_DIR = tempfile.mkdtemp(prefix="medcbme_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TMP_DIR) / 'test_medcbme.db'}"
os.environ["COOKIE_SECURE"] = "false"
os.environ["AUTO_SEED"] = "true"

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select

from app.config import get_settings

get_settings.cache_clear()

from app.db.models import AuditLog, DiagnosisSubmission
from app.db.session import SessionLocal
from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def _login(client: TestClient, email: str, password: str = "MedCBME@2026") -> dict[str, str]:
    client.cookies.clear()
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    xsrf = resp.cookies.get("XSRF-TOKEN")
    assert xsrf
    return {"X-XSRF-TOKEN": xsrf}


def test_auth_cookies_csrf_and_rbac(client: TestClient):
    # Unauthenticated blocked
    assert client.get("/api/v1/branches").status_code == 401
    assert client.get("/api/v1/admin/dashboard").status_code == 401

    # Login as student Aarav
    headers = _login(client, "aarav.patel@medcbme.edu")
    me_resp = client.get("/api/v1/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["role"] == "STUDENT"

    # Student cannot access faculty/admin routes (403)
    assert client.get("/api/v1/admin/dashboard").status_code == 403
    assert client.get("/api/v1/admin/students").status_code == 403
    assert client.post("/api/v1/admin/ml/retrain", headers=headers).status_code == 403

    # Mutating route without CSRF header rejected (403)
    no_csrf = client.post(
        "/api/v1/submissions",
        json={
            "case_id": 1,
            "primary_diagnosis": "Test",
            "history_findings": "Test history findings",
            "exam_findings": "Test exam findings",
            "management_plan": "Test management plan",
        },
    )
    assert no_csrf.status_code == 403

    # Cannot self-register as FACULTY_ADMIN
    esc_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "rogue@medcbme.edu",
            "password": "Password@123",
            "full_name": "Rogue User",
            "role": "FACULTY_ADMIN",
        },
    )
    assert esc_resp.status_code == 403


def test_case_detail_never_leaks_gold_answers(client: TestClient):
    _login(client, "diya.nair@medcbme.edu")
    cases_resp = client.get("/api/v1/cases?branch_code=neurosurgery")
    assert cases_resp.status_code == 200
    cases = cases_resp.json()
    assert len(cases) >= 2

    detail_resp = client.get(f"/api/v1/cases/{cases[0]['id']}")
    assert detail_resp.status_code == 200
    body = detail_resp.json()
    assert "patient_vignette" in body
    assert "vitals" in body
    assert "criteria_checklist" in body
    assert "expected_primary" not in body
    assert "gold_reasoning" not in body
    assert "rubric_json" not in body


def test_student_submission_ml_encryption_and_faculty_override_flow(client: TestClient):
    # 1. Student logs in and submits a Neurosurgery diagnosis
    stu_headers = _login(client, "ananya.iyer@medcbme.edu")
    cases = client.get("/api/v1/cases?branch_code=neurosurgery").json()
    neu_case = next(c for c in cases if c["case_code"] == "NEU-001")

    secret_phrase = "CONFIDENTIAL_NEURO_PLAN_UNIQUE_9912"
    sub_resp = client.post(
        "/api/v1/submissions",
        headers=stu_headers,
        json={
            "case_id": neu_case["id"],
            "primary_diagnosis": "Acute Left Epidural Hematoma with Uncal Herniation",
            "differentials": ["Acute subdural hematoma", "Cerebral contusion"],
            "history_findings": "Temporal impact head trauma with lucid interval and vomiting followed by GCS drop to 8.",
            "exam_findings": "Left dilated non-reactive pupil, right hemiparesis, Cushing triad bradycardia and hypertension.",
            "investigations": ["Urgent non-contrast CT head", "Cervical spine CT", "Blood crossmatch"],
            "management_plan": f"{secret_phrase}: Endotracheal intubation, C-spine immobilization, IV mannitol, emergent craniotomy evacuation.",
            "red_flags_identified": ["Uncal herniation", "Cushing reflex raised ICP", "Airway compromise GCS 8"],
            "aetcom_notes": "Obtained urgent neurosurgical consent and briefed family clearly.",
        },
    )
    assert sub_resp.status_code == 201, sub_resp.text
    sub_data = sub_resp.json()
    sub_id = sub_data["id"]
    assert sub_data["encryption_alg"] == "AES-256-GCM"
    assert sub_data["evaluation"]["ml_score"] >= 65.0
    assert sub_data["evaluation"]["verdict"] in {"COMPETENT", "NEEDS_REMEDIATION"}
    assert secret_phrase in sub_data["payload"]["management_plan"]

    # Verify DB stores ciphertext, NOT plaintext!
    db = SessionLocal()
    try:
        raw_sub = db.get(DiagnosisSubmission, sub_id)
        assert raw_sub is not None
        assert secret_phrase not in raw_sub.encrypted_payload
    finally:
        db.close()

    # Another student cannot view Ananya's submission
    _login(client, "rohan.verma@medcbme.edu")
    assert client.get(f"/api/v1/submissions/{sub_id}").status_code == 403

    # 2. Faculty Admin logs in, reviews dashboard, overrides submission, updates marks/attendance
    fac_headers = _login(client, "dr.mehta@medcbme.edu")
    dash = client.get("/api/v1/admin/dashboard")
    assert dash.status_code == 200
    dash_json = dash.json()
    assert dash_json["kpis"]["total_students"] >= 4
    assert dash_json["kpis"]["detained_count"] >= 1
    assert dash_json["ml_status"]["trained"] is True

    override_note = "Excellent airway and herniation recognition; approved for CRMI sign-off."
    ov_resp = client.post(
        f"/api/v1/admin/submissions/{sub_id}/override",
        headers=fac_headers,
        json={
            "faculty_verdict": "COMPETENT",
            "faculty_score": 94.5,
            "faculty_notes": override_note,
        },
    )
    assert ov_resp.status_code == 200, ov_resp.text
    ov_json = ov_resp.json()
    assert ov_json["status"] == "FACULTY_REVIEWED"
    assert ov_json["evaluation"]["effective_score"] == 94.5
    assert ov_json["evaluation"]["effective_verdict"] == "COMPETENT"
    assert ov_json["evaluation"]["faculty_notes"] == override_note

    # Verify AuditLog recorded SUBMISSION_CREATED and FACULTY_OVERRIDE
    audit_resp = client.get("/api/v1/admin/audit?limit=25")
    assert audit_resp.status_code == 200
    actions = [entry["action"] for entry in audit_resp.json()]
    assert "SUBMISSION_CREATED" in actions
    assert "FACULTY_OVERRIDE" in actions

    # 3. Student checks academic portal & sees faculty-reviewed submission
    _login(client, "ananya.iyer@medcbme.edu")
    academic = client.get("/api/v1/student/academic")
    assert academic.status_code == 200
    acad_json = academic.json()
    assert acad_json["eligibility_summary"]["overall_eligible"] is True
    assert acad_json["next_readiness"]["score"] >= 70.0

    my_sub = client.get(f"/api/v1/submissions/{sub_id}")
    assert my_sub.status_code == 200
    assert my_sub.json()["evaluation"]["faculty_score"] == 94.5
    assert my_sub.json()["evaluation"]["faculty_notes"] == override_note


def test_admin_marks_attendance_upsert_and_case_creation(client: TestClient):
    fac_headers = _login(client, "dr.mehta@medcbme.edu")
    students = client.get("/api/v1/admin/students").json()
    rohan = next(s for s in students if s["email"] == "rohan.verma@medcbme.edu")
    assert rohan["risk_level"] == "HIGH"
    assert rohan["aetcom_gate_passed"] is False

    # Update Rohan's AETCOM attendance to 78% -> should clear AETCOM gatekeeper
    att_resp = client.post(
        f"/api/v1/admin/students/{rohan['id']}/attendance",
        headers=fac_headers,
        json={
            "component": "AETCOM",
            "branch_code": "ALL",
            "attended_sessions": 16,
            "total_sessions": 20,
            "attended_percent": 80.0,
            "logbook_verified": True,
        },
    )
    assert att_resp.status_code == 200
    assert att_resp.json()["status"] == "ELIGIBLE"
    assert att_resp.json()["blocks_all_exams"] is False

    # Create a new clinical case as faculty
    case_resp = client.post(
        "/api/v1/admin/cases",
        headers=fac_headers,
        json={
            "case_code": "OBG-099",
            "branch_code": "obgyn",
            "title": "Primary Postpartum Hemorrhage Following Prolonged Labour",
            "phase": "Phase III Part 2",
            "difficulty": "HIGH_ACUITY",
            "patient_age": 26,
            "patient_sex": "Female",
            "chief_complaint": "Profuse vaginal bleeding and hypotension 20 minutes after vaginal delivery",
            "patient_vignette": "A 26-year-old G3P3 woman develops 900 mL brisk vaginal bleeding 20 minutes post-delivery with a soft boggy uterus above the umbilicus.",
            "vitals": {"bp": "80/50 mmHg", "hr": "128 bpm", "rr": "24/min", "spo2": "95%"},
            "criteria_summary": [
                {"dimension": "primary_dx_match", "label": "Primary Diagnosis", "prompt": "Identify PPH cause"},
            ],
            "rubric": {
                "expected_primary": "Atonic Postpartum Hemorrhage",
                "primary_aliases": ["atonic pph", "postpartum hemorrhage"],
                "expected_differentials": ["Genital tract laceration", "Retained placenta"],
                "key_history_findings": ["prolonged labour", "multiparity", "profuse bleeding"],
                "key_exam_findings": ["boggy uterus", "hypotension tachycardia"],
                "expected_investigations": ["cbc", "crossmatch", "coagulation profile"],
                "expected_management": ["uterine massage", "oxytocin infusion", "tranexamic acid", "crystalloid blood"],
                "critical_red_flags": ["hypovolemic shock", "dic"],
                "aetcom_expectations": ["urgent communication with family"],
                "gold_reasoning": "Boggy uterus after delivery is atonic PPH requiring immediate uterine massage, uterotonics, tranexamic acid, and volume/blood resuscitation.",
            },
        },
    )
    assert case_resp.status_code == 201
    assert case_resp.json()["case_code"] == "OBG-099"
