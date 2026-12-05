-- MedCBME Shared PostgreSQL 16 Schema (Rust SQLx + Spring Boot + Python ML)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS colleges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    nmc_recognition_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id UUID REFERENCES colleges(id),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, -- Argon2id
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('STUDENT', 'FACULTY', 'HOD', 'DEAN_ADMIN', 'FACULTY_ADMIN')),
    roll_number VARCHAR(64),
    phase VARCHAR(64),
    primary_branch_code VARCHAR(32),
    ed25519_public_key TEXT, -- Faculty public key for cryptographic logbook sign-offs
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branches (
    code VARCHAR(32) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    department VARCHAR(255) NOT NULL,
    next_paper VARCHAR(64) NOT NULL,
    judging_criteria_summary TEXT NOT NULL,
    rubric_weights JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS clinical_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code VARCHAR(32) UNIQUE NOT NULL,
    branch_code VARCHAR(32) NOT NULL REFERENCES branches(code),
    title VARCHAR(255) NOT NULL,
    phase VARCHAR(64) NOT NULL DEFAULT 'Phase III Part 2',
    difficulty VARCHAR(32) NOT NULL DEFAULT 'INTERMEDIATE',
    patient_age INT NOT NULL,
    patient_sex VARCHAR(16) NOT NULL,
    chief_complaint VARCHAR(255) NOT NULL,
    patient_vignette TEXT NOT NULL,
    vitals JSONB NOT NULL DEFAULT '{}'::jsonb,
    criteria_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
    rubric JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS diagnosis_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id),
    case_id UUID NOT NULL REFERENCES clinical_cases(id),
    encrypted_payload TEXT NOT NULL, -- AES-256-GCM (nonce || ciphertext, AAD-bound)
    encryption_alg VARCHAR(32) NOT NULL DEFAULT 'AES-256-GCM',
    payload_sha256 VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'EVALUATED',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evaluation_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID UNIQUE NOT NULL REFERENCES diagnosis_submissions(id) ON DELETE CASCADE,
    ml_score DOUBLE PRECISION NOT NULL,
    verdict VARCHAR(32) NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    rubric_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    missed_red_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    cognitive_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    feedback JSONB NOT NULL DEFAULT '[]'::jsonb,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    model_version VARCHAR(64) NOT NULL DEFAULT 'medcbme-hybrid-v1.0',
    faculty_verdict VARCHAR(32),
    faculty_score DOUBLE PRECISION,
    faculty_notes_enc TEXT,
    faculty_ed25519_sig TEXT, -- Ed25519 signature over submission_id|payload_sha256|verdict|score
    reviewed_by_id UUID REFERENCES users(id),
    reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS exam_marks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id),
    branch_code VARCHAR(32) NOT NULL,
    subject_name VARCHAR(128) NOT NULL,
    exam_type VARCHAR(32) NOT NULL CHECK (exam_type IN ('INTERNAL', 'UNIVERSITY', 'NEXT_STEP1', 'NEXT_MOCK')),
    theory_marks DOUBLE PRECISION NOT NULL,
    theory_max DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    practical_marks DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    practical_max DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, branch_code, exam_type)
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id),
    component VARCHAR(32) NOT NULL CHECK (component IN ('THEORY', 'PRACTICAL', 'CLINICAL', 'FOUNDATION', 'AETCOM', 'FAP', 'ELECTIVES')),
    branch_code VARCHAR(32) NOT NULL DEFAULT 'ALL',
    attended_sessions INT NOT NULL,
    total_sessions INT NOT NULL CHECK (total_sessions > 0),
    attended_percent DOUBLE PRECISION NOT NULL,
    logbook_verified BOOLEAN NOT NULL DEFAULT TRUE,
    faculty_ed25519_sig TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, component, branch_code)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID REFERENCES users(id),
    actor_email VARCHAR(255),
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(64) NOT NULL,
    target_id VARCHAR(128) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_student ON diagnosis_submissions(student_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_marks_student ON exam_marks(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

INSERT INTO colleges (code, name, nmc_recognition_id)
VALUES ('MEDCBME-01', 'National Institute of Medical Sciences (Demo)', 'NMC-UG-2024-001')
ON CONFLICT (code) DO NOTHING;

INSERT INTO branches (code, name, department, next_paper, judging_criteria_summary, rubric_weights)
VALUES
  ('obgyn', 'Obstetrics & Gynaecology', 'Department of Obstetrics & Gynaecology', 'Paper 5', 'Maternal-fetal triage, obstetric red flags (eclampsia/ectopic/PPH), gestational assessment, urgent stabilization, AETCOM family counseling.', '{"red_flag_score":0.22,"primary_dx_match":0.20,"management_score":0.20}'),
  ('neurosurgery', 'Neurosurgery', 'Department of Neurosurgery (Surgery & Allied)', 'Paper 3', 'GCS trajectory, pupillary/herniation signs, ICP red flags, contraindicated LP guard, urgent NCCT & neurosurgical decompression.', '{"red_flag_score":0.24,"exam_completeness":0.16,"management_score":0.20}'),
  ('medicine', 'General Medicine', 'Department of Medicine & Allied Subjects', 'Paper 1', 'Differential breadth, haemodynamic & metabolic stabilization, targeted ECG/lab workup, chronic risk modification.', '{"primary_dx_match":0.22,"differential_coverage":0.16,"management_score":0.20}'),
  ('paediatrics', 'Paediatrics', 'Department of Paediatrics', 'Paper 2', 'Weight-based dosing, dehydration/meningitis red flags, immunization & growth history, parent counseling.', '{"red_flag_score":0.22,"management_score":0.20,"aetcom_score":0.12}'),
  ('ent', 'Otorhinolaryngology (ENT)', 'Department of Otorhinolaryngology', 'Paper 4', 'Airway safety, cranial nerve & mastoid red flags, otoscopic/throat exam findings, urgent surgical drainage criteria.', '{"exam_completeness":0.18,"red_flag_score":0.20,"management_score":0.18}'),
  ('ophthalmology', 'Ophthalmology', 'Department of Ophthalmology', 'Paper 6', 'Vision-threatening emergencies (AACG, CRAO), IOP/fundus findings, immediate sight-saving therapy.', '{"red_flag_score":0.24,"exam_completeness":0.18,"management_score":0.20}'),
  ('orthopaedics', 'Orthopaedics & PMR', 'Department of Orthopaedics & Physical Medicine', 'NExT Step 2 OSCE', 'Neurovascular status, compartment syndrome red flags, open fracture antibiotics/tetanus & immobilization.', '{"red_flag_score":0.24,"exam_completeness":0.18,"management_score":0.20}')
ON CONFLICT (code) DO NOTHING;
