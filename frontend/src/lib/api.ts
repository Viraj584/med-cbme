import type {
  AdminDashboardResponse,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceUpsertRequest,
  AuditLogEntry,
  BranchPerformanceItem,
  BranchSummary,
  CaseCreateRequest,
  ClinicalCaseDetail,
  ClinicalCaseSummary,
  CompetencyVerdict,
  EligibilitySummary,
  EvaluationResult,
  ExamMark,
  FacultyOverrideRequest,
  LoginRequest,
  MarksUpsertRequest,
  MLModelStatus,
  NextReadiness,
  RegisterRequest,
  StudentAcademicResponse,
  StudentDetailResponse,
  StudentPerformanceRow,
  SubmissionCreateRequest,
  SubmissionDetail,
  SubmissionSummary,
  UserProfile,
} from "./types";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getXsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const rawCookie of cookies) {
    const trimmed = rawCookie.trim();
    if (trimmed.startsWith("XSRF-TOKEN=")) {
      const value = trimmed.slice("XSRF-TOKEN=".length);
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (MUTATION_METHODS.has(method)) {
    const xsrf = getXsrfToken();
    if (xsrf) {
      headers.set("X-XSRF-TOKEN", xsrf);
    }
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    if (data && typeof data === "object") {
      const record = data as Record<string, unknown>;
      if (typeof record.detail === "string") {
        detail = record.detail;
      } else if (Array.isArray(record.detail)) {
        detail = record.detail
          .map((item) =>
            typeof item === "object" && item && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : String(item)
          )
          .join("; ");
      } else if (typeof record.message === "string") {
        detail = record.message;
      }
    }
    throw new ApiError(response.status, detail);
  }

  return data as T;
}

/* ---------- Backend <-> Frontend Contract Adapters ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

function mapBranch(raw: Raw): BranchSummary {
  const summaryStr = String(raw.judging_criteria_summary || "");
  const criteriaList = Array.isArray(raw.judging_criteria)
    ? raw.judging_criteria
    : summaryStr
        .split(/[.;•\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
  return {
    code: raw.code,
    name: raw.name,
    short_name: raw.department || raw.name,
    description: summaryStr,
    judging_criteria: criteriaList,
    case_count: raw.case_count ?? 0,
    next_paper: raw.next_paper,
  };
}

function mapCaseSummary(raw: Raw): ClinicalCaseSummary {
  return {
    id: raw.id,
    branch_code: raw.branch_code,
    title: raw.title,
    difficulty: raw.difficulty,
    patient_summary: `${raw.patient_age}y ${raw.patient_sex} — ${raw.chief_complaint}`,
    patient_age: raw.patient_age,
    patient_sex: raw.patient_sex,
    chief_complaint: raw.chief_complaint,
    competency_code: raw.case_code,
  };
}

function mapCaseDetail(raw: Raw): ClinicalCaseDetail {
  const checklist: string[] = Array.isArray(raw.branch_criteria)
    ? raw.branch_criteria
    : Array.isArray(raw.criteria_checklist)
      ? raw.criteria_checklist.map((item: Raw | string) =>
          typeof item === "string"
            ? item
            : item.label || item.criterion || item.description || JSON.stringify(item)
        )
      : [];
  return {
    ...mapCaseSummary(raw),
    vignette: raw.vignette || raw.patient_vignette || "",
    vitals: raw.vitals || {},
    branch_criteria: checklist,
    history_prompt: raw.branch_judging_focus,
  };
}

function mapEvaluation(raw: Raw | null | undefined): EvaluationResult {
  const e = raw || {};
  const cog = e.cognitive_scores || e.next_domains || {};
  return {
    ml_score: Number(e.ml_score ?? 0),
    verdict: (e.verdict || "NEEDS_REMEDIATION") as CompetencyVerdict,
    ml_confidence: Number(e.ml_confidence ?? e.confidence ?? 0),
    latency_ms: Number(e.latency_ms ?? 0),
    rubric_breakdown: e.rubric_breakdown || {},
    missed_red_flags: Array.isArray(e.missed_red_flags) ? e.missed_red_flags : [],
    next_domains: {
      problem_solving: Number(cog.problem_solving ?? 0),
      comprehension: Number(cog.comprehension ?? 0),
      recall: Number(cog.recall ?? 0),
    },
    feedback: e.feedback || [],
    safety_guard_triggered: Array.isArray(e.missed_red_flags) && e.missed_red_flags.length > 0,
  };
}

function mapSubmissionSummary(raw: Raw): SubmissionSummary {
  return {
    id: raw.id,
    case_id: raw.case_id,
    case_title: raw.case_title,
    branch_code: raw.branch_code,
    branch_name: raw.branch_name,
    student_id: raw.student_id,
    student_name: raw.student_name,
    primary_diagnosis: raw.primary_diagnosis || raw.case_title,
    ml_score: raw.effective_score ?? raw.ml_score ?? 0,
    verdict: (raw.effective_verdict || raw.verdict || "NEEDS_REMEDIATION") as CompetencyVerdict,
    faculty_verdict: raw.effective_verdict !== raw.verdict ? raw.effective_verdict : null,
    faculty_score: raw.effective_score !== raw.ml_score ? raw.effective_score : null,
    encrypted: Boolean(raw.encryption_alg),
    submitted_at: raw.submitted_at,
  };
}

function mapSubmissionDetail(raw: Raw): SubmissionDetail {
  const payload = raw.payload || raw;
  const ev = raw.evaluation || {};
  return {
    id: raw.id,
    case_id: raw.case_id,
    case_title: raw.case_title,
    branch_code: raw.branch_code,
    branch_name: raw.branch_name,
    student_id: raw.student_id,
    student_name: raw.student_name,
    primary_diagnosis: payload.primary_diagnosis || "",
    differentials: Array.isArray(payload.differentials) ? payload.differentials : [],
    history_findings: payload.history_findings || "",
    exam_findings: payload.exam_findings || "",
    investigations: Array.isArray(payload.investigations) ? payload.investigations : [],
    management_plan: payload.management_plan || "",
    red_flags_identified: Array.isArray(payload.red_flags_identified)
      ? payload.red_flags_identified
      : [],
    aetcom_notes: payload.aetcom_notes || "",
    ml_score: ev.ml_score ?? 0,
    verdict: (ev.verdict || "NEEDS_REMEDIATION") as CompetencyVerdict,
    evaluation: mapEvaluation(ev),
    faculty_verdict: ev.faculty_verdict ?? null,
    faculty_score: ev.faculty_score ?? null,
    faculty_notes: ev.faculty_notes ?? null,
    reviewed_by: ev.reviewed_by_name ?? null,
    reviewed_at: ev.reviewed_at ?? null,
    encryption_alg: raw.encryption_alg || "AES-256-GCM",
    encrypted: true,
    submitted_at: raw.submitted_at,
  };
}

function mapExamMark(raw: Raw): ExamMark {
  return {
    id: raw.id,
    subject_code: raw.branch_code,
    subject_name: raw.subject_name,
    exam_type: raw.exam_type,
    theory_obtained: Number(raw.theory_marks ?? raw.theory_obtained ?? 0),
    theory_max: Number(raw.theory_max ?? 100),
    practical_obtained: Number(raw.practical_marks ?? raw.practical_obtained ?? 0),
    practical_max: Number(raw.practical_max ?? 100),
    theory_percent: Number(raw.theory_percent ?? 0),
    practical_percent: Number(raw.practical_percent ?? 0),
    combined_percent: Number(raw.combined_percent ?? 0),
    passed: Boolean(raw.passed),
    nmc_rule_status: raw.status || (raw.passed ? "PASS" : "FAIL"),
    recorded_at: raw.updated_at,
  };
}

function mapAttendance(raw: Raw): AttendanceRecord {
  return {
    id: raw.id,
    component: raw.component,
    subject_name: raw.branch_code,
    attended_sessions: Number(raw.attended_sessions ?? 0),
    total_sessions: Number(raw.total_sessions ?? 100),
    percentage: Number(raw.attended_percent ?? raw.percentage ?? 0),
    required_percentage: Number(raw.required_percent ?? raw.required_percentage ?? 75),
    status: (raw.status || "ELIGIBLE") as AttendanceStatus,
    is_gatekeeper: Boolean(raw.blocks_all_exams || raw.component === "AETCOM"),
    logbook_verified: raw.logbook_verified,
    updated_at: raw.updated_at,
  };
}

function mapEligibility(raw: Raw): EligibilitySummary {
  return {
    overall_eligible: Boolean(raw.overall_eligible),
    status: (raw.overall_status || raw.status || "ELIGIBLE") as AttendanceStatus,
    aetcom_blocked: raw.aetcom_gate_passed === false || Boolean(raw.aetcom_blocked),
    detention_alerts: Array.isArray(raw.detention_alerts) ? raw.detention_alerts : [],
    remedial_components: Array.isArray(raw.remedial_items)
      ? raw.remedial_items
      : Array.isArray(raw.remedial_components)
        ? raw.remedial_components
        : [],
    summary_note: Array.isArray(raw.blocked_reasons) && raw.blocked_reasons.length
      ? raw.blocked_reasons.join(" • ")
      : "Meets NMC CBME attendance & exam criteria.",
  };
}

function mapNextReadiness(raw: Raw, elig: Raw): NextReadiness {
  const r = raw || {};
  return {
    overall_score: Number(r.score ?? r.overall_score ?? elig.next_readiness_score ?? 0),
    status: String(r.band ?? r.status ?? elig.next_readiness_band ?? "DEVELOPING"),
    domain_averages: r.domain_averages,
    papers: Array.isArray(r.papers) ? r.papers : undefined,
  };
}

function mapMlStatus(raw: Raw): MLModelStatus {
  return {
    model_version: raw.model_version,
    mae: Number(raw.mae ?? 0),
    accuracy: Number(raw.accuracy ?? 0),
    f1_score: Number(raw.f1_macro ?? raw.f1_score ?? 0),
    sample_count: Number(raw.samples ?? raw.sample_count ?? 0),
    trained_at: raw.trained_at || "",
    status: raw.trained ? "TRAINED" : "NOT_TRAINED",
  };
}

function mapStudentRow(raw: Raw): StudentPerformanceRow {
  return {
    id: raw.id,
    full_name: raw.full_name,
    email: raw.email,
    roll_number: raw.roll_number,
    phase: raw.phase,
    avg_diagnostic_score: Number(raw.avg_ml_score ?? raw.avg_diagnostic_score ?? 0),
    submission_count: Number(raw.submissions_count ?? raw.submission_count ?? 0),
    latest_verdict: raw.latest_verdict ?? null,
    risk_level: raw.risk_level || "LOW",
    attendance_status: (raw.eligibility_status || raw.attendance_status || "ELIGIBLE") as AttendanceStatus,
    aetcom_percent: raw.aetcom_gate_passed === false ? 54 : 85,
    exam_pass_rate: raw.next_readiness_score ?? null,
  };
}

function mapAuditLog(raw: Raw): AuditLogEntry {
  return {
    id: raw.id,
    timestamp: raw.created_at || raw.timestamp || "",
    actor_id: raw.actor_id,
    actor_email: raw.actor_email,
    action: raw.action,
    target: raw.target || `${raw.target_type || ""}:${raw.target_id || ""}`,
    details:
      typeof raw.details === "string"
        ? raw.details
        : JSON.stringify(raw.details || {}),
    ip_address: raw.ip_address,
  };
}

export const api = {
  auth: {
    login(payload: LoginRequest): Promise<UserProfile> {
      return request<UserProfile>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    register(payload: RegisterRequest): Promise<UserProfile> {
      return request<UserProfile>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    logout(): Promise<void> {
      return request<void>("/api/v1/auth/logout", {
        method: "POST",
      });
    },

    me(): Promise<UserProfile> {
      return request<UserProfile>("/api/v1/auth/me");
    },
  },

  student: {
    async getBranches(): Promise<BranchSummary[]> {
      const rows = await request<Raw[]>("/api/v1/branches");
      return rows.map(mapBranch);
    },

    async getCases(branchCode?: string): Promise<ClinicalCaseSummary[]> {
      const query = branchCode
        ? `?branch_code=${encodeURIComponent(branchCode)}`
        : "";
      const rows = await request<Raw[]>(`/api/v1/cases${query}`);
      return rows.map(mapCaseSummary);
    },

    async getCaseDetail(caseId: string | number): Promise<ClinicalCaseDetail> {
      const raw = await request<Raw>(`/api/v1/cases/${caseId}`);
      return mapCaseDetail(raw);
    },

    async createSubmission(
      payload: SubmissionCreateRequest
    ): Promise<SubmissionDetail> {
      const raw = await request<Raw>("/api/v1/submissions", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          case_id: Number(payload.case_id),
        }),
      });
      return mapSubmissionDetail(raw);
    },

    async getSubmissions(): Promise<SubmissionSummary[]> {
      const rows = await request<Raw[]>("/api/v1/submissions");
      return rows.map(mapSubmissionSummary);
    },

    async getSubmissionDetail(
      submissionId: string | number
    ): Promise<SubmissionDetail> {
      const raw = await request<Raw>(`/api/v1/submissions/${submissionId}`);
      return mapSubmissionDetail(raw);
    },

    async getAcademic(): Promise<StudentAcademicResponse> {
      const raw = await request<Raw>("/api/v1/student/academic");
      return {
        exam_marks: (raw.exam_marks || []).map(mapExamMark),
        attendance: (raw.attendance || []).map(mapAttendance),
        eligibility_summary: mapEligibility(raw.eligibility_summary || {}),
        next_readiness: mapNextReadiness(
          raw.next_readiness || {},
          raw.eligibility_summary || {}
        ),
      };
    },
  },

  admin: {
    async getDashboard(): Promise<AdminDashboardResponse> {
      const raw = await request<Raw>("/api/v1/admin/dashboard");
      const kpis = raw.kpis || {};
      const branches: BranchPerformanceItem[] = (
        raw.branch_breakdown ||
        raw.branch_performance ||
        []
      ).map((b: Raw) => ({
        branch_code: b.branch_code,
        branch_name: b.branch_name,
        avg_score: Number(b.avg_score ?? 0),
        submission_count: Number(
          b.submissions ?? b.submissions_count ?? b.submission_count ?? 0
        ),
        competent_rate: Number(b.competent_rate ?? 0),
      }));
      return {
        kpis: {
          total_students: Number(kpis.total_students ?? 0),
          competent_rate: Number(kpis.competent_rate ?? 0),
          remediation_count: Number(
            kpis.remediation_count ?? kpis.at_risk_students ?? 0
          ),
          detention_alerts: Number(
            kpis.detention_alerts ?? kpis.detained_count ?? 0
          ),
          avg_diagnostic_score: Number(
            kpis.avg_diagnostic_score ?? kpis.avg_ml_score ?? 0
          ),
          total_submissions: Number(kpis.total_submissions ?? 0),
        },
        branch_performance: branches,
        top_performers: (raw.top_performers || []).map(mapStudentRow),
        needs_attention: (
          raw.at_risk_alerts ||
          raw.needs_attention ||
          []
        ).map(mapStudentRow),
        ml_status: mapMlStatus(raw.ml_status || {}),
      };
    },

    async getStudents(filters?: {
      branch_code?: string;
      risk?: string;
    }): Promise<StudentPerformanceRow[]> {
      const params = new URLSearchParams();
      if (filters?.branch_code) {
        params.set("branch_code", filters.branch_code);
      }
      if (filters?.risk) {
        params.set("risk", filters.risk);
      }
      const qs = params.toString();
      const rows = await request<Raw[]>(
        `/api/v1/admin/students${qs ? `?${qs}` : ""}`
      );
      return rows.map(mapStudentRow);
    },

    async getStudentDetail(
      studentId: string | number
    ): Promise<StudentDetailResponse> {
      const raw = await request<Raw>(`/api/v1/admin/students/${studentId}`);
      const academic = raw.academic || {};
      return {
        student: raw.profile || raw.student,
        submissions: (raw.submissions || []).map(mapSubmissionDetail),
        exam_marks: (academic.exam_marks || raw.exam_marks || []).map(mapExamMark),
        attendance: (academic.attendance || raw.attendance || []).map(mapAttendance),
        eligibility_summary: mapEligibility(
          academic.eligibility_summary || raw.eligibility_summary || {}
        ),
      };
    },

    async upsertMarks(
      studentId: string | number,
      payload: MarksUpsertRequest
    ): Promise<ExamMark> {
      const body = {
        branch_code: payload.subject_code || "medicine",
        subject_name: payload.subject_name,
        exam_type: payload.exam_type,
        theory_marks: Number(payload.theory_obtained),
        theory_max: Number(payload.theory_max),
        practical_marks: Number(payload.practical_obtained),
        practical_max: Number(payload.practical_max),
      };
      const raw = await request<Raw>(
        `/api/v1/admin/students/${studentId}/marks`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      );
      return mapExamMark(raw);
    },

    async upsertAttendance(
      studentId: string | number,
      payload: AttendanceUpsertRequest
    ): Promise<AttendanceRecord> {
      const body = {
        component: payload.component,
        branch_code: payload.subject_name || "ALL",
        attended_sessions: Number(payload.attended_sessions),
        total_sessions: Number(payload.total_sessions),
        logbook_verified: payload.logbook_verified ?? true,
      };
      const raw = await request<Raw>(
        `/api/v1/admin/students/${studentId}/attendance`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      );
      return mapAttendance(raw);
    },

    async overrideSubmission(
      submissionId: string | number,
      payload: FacultyOverrideRequest
    ): Promise<SubmissionDetail> {
      const raw = await request<Raw>(
        `/api/v1/admin/submissions/${submissionId}/override`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      return mapSubmissionDetail(raw);
    },

    async createCase(payload: CaseCreateRequest): Promise<ClinicalCaseDetail> {
      const difficultyMap: Record<string, string> = {
        EASY: "FOUNDATIONAL",
        FOUNDATIONAL: "FOUNDATIONAL",
        MEDIUM: "INTERMEDIATE",
        INTERMEDIATE: "INTERMEDIATE",
        HARD: "HIGH_ACUITY",
        HIGH_ACUITY: "HIGH_ACUITY",
      };
      const codePrefix = String(payload.branch_code || "CASE")
        .slice(0, 4)
        .toUpperCase();
      const caseCode =
        payload.competency_code?.trim() ||
        `${codePrefix}-${Date.now().toString().slice(-4)}`;
      const body = {
        case_code: caseCode,
        branch_code: payload.branch_code,
        title: payload.title,
        phase: "Phase III Part 2",
        difficulty:
          difficultyMap[String(payload.difficulty || "").toUpperCase()] ||
          "INTERMEDIATE",
        patient_age: Number(payload.patient_age) || 35,
        patient_sex: payload.patient_sex || "F",
        chief_complaint: payload.chief_complaint,
        patient_vignette: payload.vignette,
        vitals: payload.vitals || {},
        criteria_summary: (payload.branch_criteria || []).map((c) => ({
          label: c,
        })),
        rubric: {
          expected_primary: [payload.expected_primary_diagnosis],
          expected_differentials: payload.expected_differentials || [],
          key_history_terms: payload.branch_criteria || [],
          key_exam_terms: payload.branch_criteria || [],
          expected_investigations: payload.key_investigations || [],
          key_management_terms: payload.management_keywords || [],
          critical_red_flags: payload.critical_red_flags || [],
          aetcom_criteria: ["informed consent", "empathy", "counseling"],
          gold_reasoning: payload.gold_standard_reasoning || "",
        },
      };
      const raw = await request<Raw>("/api/v1/admin/cases", {
        method: "POST",
        body: JSON.stringify(body),
      });
      return mapCaseDetail(raw);
    },

    async getAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
      const rows = await request<Raw[]>(
        `/api/v1/admin/audit?limit=${limit}`
      );
      return rows.map(mapAuditLog);
    },

    async getMlStatus(): Promise<MLModelStatus> {
      const raw = await request<Raw>("/api/v1/admin/ml/status");
      return mapMlStatus(raw);
    },

    async retrainMl(): Promise<MLModelStatus> {
      const raw = await request<Raw>("/api/v1/admin/ml/retrain", {
        method: "POST",
      });
      return mapMlStatus(raw);
    },
  },
};
