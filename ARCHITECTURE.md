# MedCBME Polyglot Architecture & Shared Contract

## 1. System Topology
MedCBME combines five focused layers aligned with **NMC CBME (2024–2026)** and **NExT Step 1 / Step 2**:

| Service | Directory | Tech Stack | Port | Responsibility |
| --- | --- | --- | --- | --- |
| **Web Admin Panel** | `web-admin/` | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, Lucide, TanStack Router, TanStack Query, TanStack Table, React Hook Form + Zod, Recharts, `@react-pdf/renderer` | `:5173` | Institutional Dean/HOD/Faculty portal, high-density student tables, AETCOM/FAP compliance charts, official NMC audit & pre-detention PDF exports, branch case builder, ML review |
| **Student Android App** | `mobile-android/` | Kotlin, Jetpack Compose, Material 3, Navigation Compose, ViewModel + StateFlow, Hilt, Retrofit + OkHttp + `kotlinx.serialization`, Room SQLite, WorkManager, Android Keystore + DataStore | Android | Offline-first bedside/FAP competency logbook, 75%/80% CBME attendance progress rings, NExT mock readiness, local Ed25519 faculty sign-off signature verification |
| **Rust Clinical Core & Crypto Gateway** | `backend-rust/` | Rust 2021, `tokio`, `axum` 0.8, `serde`, `uuid`, `sqlx` (PostgreSQL `PgPool`), `redis`, `jsonwebtoken`, `argon2` (Argon2id), `tower-http`, `validator`, `secrecy`, `ed25519-dalek`, `aes-gcm` | `:8081` | High-concurrency clinical diagnosis ingestion, AES-256-GCM encryption at rest, Ed25519 cryptographic signing for faculty sign-offs, Redis dashboard aggregate caching & distributed rate limiting, JWT issuance/verification, ML dispatch |
| **Spring Boot Institutional Control Plane** | `backend-spring/` | Java 21, Spring Boot 3.5, Spring Security (JWT + Argon2id), Spring Data JDBC/PostgreSQL, Spring Data Redis | `:8080` | Institutional admin & RBAC (`DEAN_ADMIN`, `HOD`, `FACULTY`, `STUDENT`), NMC 50%/40% exam passing evaluator, 75%/80% AETCOM/FAP attendance gate evaluator, Redis-cached cohort summaries, append-only audit logs |
| **Python Hybrid ML Service** | `backend/` | FastAPI, scikit-learn (`GradientBoostingRegressor` + `RandomForestClassifier` + TF-IDF), SQLAlchemy | `:8000` | 7-branch NMC clinical rubric & ML scoring engine (<150ms inference), live model retraining; also serves standalone local dev mode when Docker/Rust/Java are not running |
| **Data & Cache** | `db/init.sql` + `docker-compose.yml` | PostgreSQL 16 + Redis 7 | `:5432`, `:6379` | Shared relational source of truth + Redis cache (`medcbme:dashboard:*`, `medcbme:ratelimit:*`, `medcbme:cohort:*`) |

---

## 2. Shared Security & Cryptography Contract
- **Passwords:** Argon2id (`m=19456 KiB, t=2, p=1, salt=16B, hash=32B`) identical across Rust (`argon2`), Spring Security (`Argon2PasswordEncoder`), and Python (`argon2-cffi`).
- **Authentication:**
  - Stateless **JWT Bearer tokens** (`Authorization: Bearer <jwt>`) carrying `sub`, `email`, `role` (`DEAN_ADMIN` | `HOD` | `FACULTY` | `STUDENT`), `exp`, `iat` — accepted by Rust, Spring Boot, and Web/Android clients.
  - Web dev fallback also supports existing `HttpOnly` cookie + `X-XSRF-TOKEN` session endpoints when talking directly to `backend/` (`:8000`).
- **Clinical Payload Encryption at Rest:** AES-256-GCM with random 12-byte nonce + AAD (`submission:{student_id}:{case_id}`), key from `APP_ENC_KEY` wrapped in `secrecy::SecretString` in Rust so it never leaks to logs.
- **Faculty Sign-Off Integrity (`ed25519-dalek`):**
  - When faculty approves/overrides a clinical logbook or diagnostic submission, Rust signs the canonical UTF-8 payload:
    `medcbme-signoff-v1|{submission_id}|{payload_sha256}|{verdict}|{score:.1}|{reviewed_at_iso}`
  - Android verifies the hex/base64 Ed25519 signature offline using the college/faculty Ed25519 public key stored in DataStore/Keystore.

---

## 3. Redis Cache & Rate-Limit Keys
| Key Pattern | Owner | TTL | Purpose |
| --- | --- | --- | --- |
| `medcbme:student:dashboard:{student_id}` | Rust (`backend-rust`) | `120s` | Cached student attendance rings, NExT readiness & recent diagnostic aggregates |
| `medcbme:ratelimit:{ip_or_user}:{route}` | Rust (`backend-rust`) | `60s` | Sliding/fixed-window distributed rate limiting (`INCR` + `EXPIRE`) |
| `medcbme:admin:cohort:{phase}` | Spring Boot (`backend-spring`) | `60s` | Cached cohort KPIs, AETCOM/FAP compliance breakdown, detention alerts (evicted on marks/attendance write) |
| `medcbme:faculty:pubkey:{faculty_id}` | Rust + Spring | `3600s` | Cached Ed25519 public keys for sign-off verification |

---

## 4. Shared NMC CBME Rules (Enforced identically in Rust, Spring Boot & Python)
- **Exam Passing (Internal & University):** `combined_percent >= 50.0` AND `theory_percent >= 40.0` AND `practical_percent >= 40.0`.
- **NExT Step 1:** `>= 50.0%` independently per paper.
- **Attendance Gates:**
  - `THEORY` ≥ 75%, `PRACTICAL`/`CLINICAL` ≥ 80%, `FOUNDATION` ≥ 75%, `AETCOM` ≥ 75% (**strict gatekeeper: blocks ALL phase exams**), `FAP` ≥ 80%, `ELECTIVES` ≥ 75% + verified logbook.
  - `60%–74.9%` → `REMEDIAL_REQUIRED`; `< 60%` → `DETAINED` (`parent_notice_required = true`).
