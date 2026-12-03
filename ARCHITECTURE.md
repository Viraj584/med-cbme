# MedCBME Architecture & API Contract

## 1. Overview
**MedCBME** is an encrypted, ML-assisted clinical diagnostic evaluation and academic tracking platform aligned with **NMC CBME (2024–2026)** and **NExT Step 1 / Step 2** guidelines.

- **Backend**: FastAPI (Python 3.14+), SQLAlchemy 2.0 (PostgreSQL 16 + SQLite dev fallback), scikit-learn hybrid ML engine.
- **Frontend**: Next.js 15 (App Router, TypeScript, Tailwind CSS) proxying `/api/*` to FastAPI (`http://localhost:8000`).
- **Security (Obsidian-inspired)**:
  - Passwords hashed with **Argon2id** (`time_cost=2, memory_cost=19456, parallelism=1, hash_len=32, salt_len=16`).
  - Sensitive clinical diagnostic submissions and faculty remarks encrypted at rest using **AES-256-GCM** (`APP_ENC_KEY`, random 12-byte nonce per record, authenticated with AAD = `submission:{student_id}:{case_id}`).
  - Session authentication via `HttpOnly`, `SameSite=Lax` cookie (`medcbme_session`, or `__Host-session` when `COOKIE_SECURE=true`) + double-submit `XSRF-TOKEN` / `X-XSRF-TOKEN` CSRF protection on mutations.
  - Strict RBAC: `STUDENT` vs `FACULTY_ADMIN` (faculty endpoints return `403` for students).
  - Append-only `audit_logs` table recording logins, diagnosis submissions, ML evaluations, faculty overrides, exam mark updates, and case creations.

## 2. NMC CBME Domain Rules (`backend/app/rules/nmc_cbme.py`)
- **Passing Criteria (Internal & University)**:
  - `combined_percent >= 50.0` AND `theory_percent >= 40.0` AND `practical_percent >= 40.0`.
- **NExT Step 1**: `>= 50.0%` independently in each of the 6 subject papers.
- **Attendance Gates**:
  - Theory: `>= 75%`
  - Practical / Clinical: `>= 80%`
  - Foundation Course: `>= 75%`
  - AETCOM: `>= 75%` (**strict gatekeeper**: failure blocks ALL university exams in that phase)
  - Family Adoption Programme (FAP): `>= 80%`
  - Electives: `>= 75%` + verified logbook
  - **60%–74%** → `REMEDIAL_REQUIRED` (supplementary eligible)
  - **< 60%** → `DETAINED` (barred from academic cycle; parent/student notice required)

## 3. Branch-Specific ML Evaluation Engine (`backend/app/ml/`)
- Covers 7 clinical branches:
  1. `obgyn` — Obstetrics & Gynaecology
  2. `neurosurgery` — Neurosurgery (Surgery & Allied)
  3. `medicine` — Medicine & Allied Subjects
  4. `paediatrics` — Paediatrics
  5. `ent` — Otorhinolaryngology (ENT)
  6. `ophthalmology` — Ophthalmology
  7. `orthopaedics` — Orthopaedics & PMR
- **Hybrid Evaluation Pipeline** (runs in < 1 second upon submission):
  1. **Branch Rubric Feature Extractor** computes 8 clinical competency signals against the case's branch-specific rubric:
     - `primary_dx_match` (0–1)
     - `differential_coverage` (0–1)
     - `history_and_exam_completeness` (0–1)
     - `investigations_appropriateness` (0–1)
     - `management_plan_alignment` (0–1)
     - `red_flag_recognition` (0–1)
     - `aetcom_communication` (0–1)
     - `clinical_text_similarity` (TF-IDF cosine similarity vs gold-standard clinical reasoning)
  2. **Trained ML Models** (`artifacts/medcbme_model.joblib`):
     - `GradientBoostingRegressor` trained on multi-branch diagnostic corpus predicts `ml_score` (0–100).
     - `RandomForestClassifier` predicts competency class (`COMPETENT`, `NEEDS_REMEDIATION`, `NOT_COMPETENT`) + class probabilities (`ml_confidence`).
  3. **Explainable Output**: blends ML score + rubric safety guard (critical missed red flags cap verdict at `NEEDS_REMEDIATION` or `NOT_COMPETENT`), returns per-criterion breakdown, missed red flags, NExT cognitive domain split (problem-solving / comprehension / recall), and targeted feedback.

## 4. REST API Contract (`/api/v1`)
### Auth
- `POST /api/v1/auth/login` → `{ email, password }` → sets session + `XSRF-TOKEN` cookies, returns `UserProfile`
- `POST /api/v1/auth/register` → `{ email, password, full_name, roll_number?, phase?, role? }` → `201 UserProfile`
- `POST /api/v1/auth/logout` → `204`
- `GET /api/v1/auth/me` → `UserProfile`

### Student Portal (Authenticated)
- `GET /api/v1/branches` → `BranchSummary[]`
- `GET /api/v1/cases?branch_code=` → `ClinicalCaseSummary[]`
- `GET /api/v1/cases/{case_id}` → `ClinicalCaseDetail` (patient vignette, vitals, branch criteria checklist—without leaking gold-standard answers!)
- `POST /api/v1/submissions` → `{ case_id, primary_diagnosis, differentials[], history_findings, exam_findings, investigations[], management_plan, red_flags_identified[], aetcom_notes }` → encrypts payload with AES-256-GCM, runs ML evaluator immediately, returns `SubmissionDetail` (with `evaluation`)
- `GET /api/v1/submissions` → `SubmissionSummary[]` (student's own submissions)
- `GET /api/v1/submissions/{id}` → `SubmissionDetail` (decrypted for owner or faculty)
- `GET /api/v1/student/academic` → `{ exam_marks[], attendance[], eligibility_summary, next_readiness }`

### Faculty / Admin Portal (`FACULTY_ADMIN` only, `403` for students)
- `GET /api/v1/admin/dashboard` → cohort KPIs, branch performance breakdown, top performers, at-risk/detention alerts, ML model status
- `GET /api/v1/admin/students?branch_code=&risk=` → `StudentPerformanceRow[]`
- `GET /api/v1/admin/students/{student_id}` → full student profile, decrypted diagnostic submissions, exam marks (with NMC 50%/40% pass status), attendance records (with 75%/80% AETCOM gate status)
- `POST /api/v1/admin/students/{student_id}/marks` → upsert exam marks + audit log
- `POST /api/v1/admin/students/{student_id}/attendance` → upsert attendance record + audit log
- `POST /api/v1/admin/submissions/{submission_id}/override` → `{ faculty_verdict, faculty_score, faculty_notes }` (encrypted) + audit log
- `POST /api/v1/admin/cases` → create new branch-specific patient case + rubric
- `GET /api/v1/admin/audit?limit=100` → `AuditLogEntry[]`
- `GET /api/v1/admin/ml/status` → model metrics (MAE, accuracy, F1, sample count, trained_at)
- `POST /api/v1/admin/ml/retrain` → retrains ML model & reloads predictor
