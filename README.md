# MedCBME — NMC CBME Clinical Diagnostics & Competency Portal

An encrypted, ML-evaluated medical student clinical diagnostic portal and faculty/admin analytics platform aligned with **NMC CBME (2024–2026)** and **NExT Step 1 / Step 2** guidelines.

Built using the **`labour`** (*Architect high, execute low*) delegation workflow and **`Obsidian`**-inspired security architecture.

## Key Capabilities

- **Branch-Specific Clinical Evaluation (7 NMC Disciplines):**
  - Obstetrics & Gynaecology (`obgyn`), Neurosurgery (`neurosurgery`), Medicine & Allied (`medicine`), Paediatrics (`paediatrics`), ENT (`ent`), Ophthalmology (`ophthalmology`), and Orthopaedics & PMR (`orthopaedics`).
  - Each branch has distinct clinical cases, weighted OSCE rubrics, and critical red-flag safety guards.
- **Hybrid ML Diagnostic Judge (< 1 second inference):**
  - Combines a branch-specific NMC rubric feature extractor + TF-IDF clinical reasoning similarity with a trained `GradientBoostingRegressor` (0–100 score) and `RandomForestClassifier` (`COMPETENT` / `NEEDS_REMEDIATION` / `NOT_COMPETENT`).
  - Reports NExT Step 1 cognitive domain alignment (60–70% problem-solving, 20–30% comprehension, 5–15% recall), missed red flags, and actionable feedback.
- **Faculty / Admin Portal:**
  - Cohort KPIs, top performers, at-risk/remediation students, and detention alerts.
  - Exam Marks manager with automatic NMC **50% combined / 40% separate** theory & practical passing checks.
  - Attendance & Detention Gate tracker (**75% theory**, **80% clinical/FAP**, **75% AETCOM strict gatekeeper**, **60–74% remedial**, **< 60% detained**).
  - Encrypted faculty override / sign-off on student diagnoses, branch case & rubric builder, live ML model retraining, and append-only security audit log.
- **Obsidian-Inspired Security & Encryption:**
  - **Argon2id** password hashing (`19 MiB, 2 iterations, 16B salt, 32B hash`).
  - **AES-256-GCM** envelope encryption (`APP_ENC_KEY`, random 12-byte nonce, AAD-bound per submission) for clinical diagnostic payloads and faculty remarks at rest.
  - **HttpOnly / SameSite=Lax** DB-backed sessions + double-submit `XSRF-TOKEN` / `X-XSRF-TOKEN` CSRF protection + strict RBAC (`STUDENT` vs `FACULTY_ADMIN`).

## Quick Start

### 1. Backend (FastAPI + ML Engine)
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Train the 7-branch ML diagnostic evaluator
.venv/bin/python -m app.ml.train

# Run the backend test suite
.venv/bin/pytest -v

# Start FastAPI on :8000 (auto-seeds 7 branches, 12 cases, demo users & marks)
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (Next.js 15)
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:3000** (Next.js proxies `/api/*` to FastAPI on `:8000`).

### One-Command Dev Runner
```bash
./scripts/dev.sh
```

### Demo Accounts (Password: `MedCBME@2026`)
| Email | Role | Profile |
| --- | --- | --- |
| `dr.mehta@medcbme.edu` | Faculty Admin | Dean / Senior Examiner (full admin portal, marks, overrides, audit log) |
| `dr.sharma@medcbme.edu` | Faculty Admin | OBGYN HOD |
| `aarav.patel@medcbme.edu` | Student | Phase III Part 2 — High performer |
| `diya.nair@medcbme.edu` | Student | Phase III Part 2 — Strong OBGYN, needs Neurosurgery remediation |
| `rohan.verma@medcbme.edu` | Student | Phase III Part 1 — AETCOM detention risk & practical < 40% |
| `ananya.iyer@medcbme.edu` | Student | CRMI Intern — NExT Step 2 ready |

### PostgreSQL (Production / Docker)
```bash
docker compose up -d
cp .env.example .env
# Set DATABASE_URL=postgresql+psycopg://medcbme:medcbme_pass@localhost:5432/medcbme
```
