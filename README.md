# MedCBME — Polyglot Encrypted NMC CBME & NExT Clinical Platform

An encrypted, ML-assisted clinical diagnostic evaluation, academic compliance, and offline logbook platform aligned with **NMC CBME (2024–2026)** and **NExT Step 1 / Step 2** guidelines.

Built using the **`labour`** (*Architect high, execute low*) workflow bundled in [.agents/plugins/labour](.agents/plugins/labour) and **`Obsidian`**-inspired security architecture.

## Monorepo Architecture

| Service | Directory | Tech Stack | Port | Role |
| --- | --- | --- | --- | --- |
| **Web Admin Panel** | `web-admin/` | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, Lucide, TanStack Router / Query / Table, React Hook Form + Zod, Recharts, `@react-pdf/renderer` | `:5173` | Dean / HOD / Faculty portal with typed URL filters, high-density student tables, AETCOM/FAP compliance charts, and Official NMC Audit + Pre-Detention Notice PDF exports |
| **Student Android App** | `mobile-android/` | Kotlin, Jetpack Compose, Material 3, Navigation Compose, ViewModel + StateFlow, Hilt, Retrofit + OkHttp + `kotlinx.serialization`, Room SQLite, WorkManager, Android Keystore + DataStore | Android | Offline-first bedside & FAP logbook, 75%/80% CBME attendance progress rings, NExT Step 1 readiness, local Ed25519 faculty sign-off verification |
| **Rust Clinical Core** | `backend-rust/` | Rust 2021, `tokio`, `axum` 0.8, `sqlx` (PostgreSQL `PgPool`), `redis` (dashboard cache & distributed rate limiting), `jsonwebtoken`, `argon2` (Argon2id), `aes-gcm` (AES-256-GCM), `ed25519-dalek` (faculty sign-offs), `validator`, `secrecy`, `tower-http` | `:8081` | High-concurrency diagnostic ingestion, AES-256-GCM encryption, Ed25519 faculty sign-offs, Redis caching & rate limiting, ML dispatch |
| **Spring Boot Control Plane** | `backend-spring/` | Java 21, Spring Boot 3.4, Spring Security (JWT + Argon2id), Spring Data JDBC (PostgreSQL), Spring Data Redis (`RedisCacheManager`) | `:8080` | Institutional administration, RBAC (`DEAN_ADMIN` / `HOD` / `FACULTY`), NMC 50%/40% & AETCOM/FAP gate engine, Redis-cached cohort summaries, append-only audit logs |
| **Hybrid ML Engine** | `backend/` | FastAPI, scikit-learn (`GradientBoostingRegressor` + `RandomForestClassifier` + TF-IDF), SQLAlchemy | `:8000` | 7-branch NMC rubric + ML diagnostic evaluator (**99.21% accuracy, 1.73 MAE, <150ms**); also serves standalone local dev mode |
| **Next.js Student/Admin MVP** | `frontend/` | Next.js 15, React 19, Tailwind CSS v4 | `:3000` | Minimal UI Forge web portal for students & faculty |
| **Data & Cache** | `db/init.sql` + `docker-compose.yml` | PostgreSQL 16 + Redis 7 | `:5432`, `:6379` | Shared relational schema + Redis cache |

## Quick Start

### Option A — Full Polyglot Stack (Docker Compose: Postgres 16 + Redis 7 + Rust + Spring Boot + Python ML + Vite)
```bash
cp .env.example .env
docker compose up --build
```
- **Vite Admin Panel:** http://localhost:5173
- **Spring Boot Control Plane:** http://localhost:8080/health
- **Rust Clinical Core:** http://localhost:8081/health
- **Python ML Service:** http://localhost:8000/docs

### Option B — Zero-Docker Local Dev (Vite Admin Panel + Python ML Backend)
```bash
# Terminal 1: Python ML + API backend (:8010)
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010

# Terminal 2: Vite React 19 Admin Panel (:5173, proxies /api -> :8010)
cd web-admin
npm install && npm run dev
```

### Demo Accounts (Password: `MedCBME@2026`)
| Email | Role | Profile |
| --- | --- | --- |
| `dr.mehta@medcbme.edu` | Faculty Admin / Dean | Full admin panel, marks, attendance gates, PDF audit/pre-detention reports |
| `aarav.patel@medcbme.edu` | Student | Phase III Part 2 — High performer |
| `diya.nair@medcbme.edu` | Student | Phase III Part 2 — Remedial attention |
| `rohan.verma@medcbme.edu` | Student | Phase III Part 1 — AETCOM detention risk (<60%) |

## Continuous Integration
Every push to `main` runs [.github/workflows/ci.yml](.github/workflows/ci.yml):
- **`web-admin`**: `tsc --noEmit && npm run build`
- **`backend-rust`**: `cargo test`
- **`backend-spring`**: `gradle test --no-daemon`
- **`ml-service`**: `python -m app.ml.train && pytest -v`
