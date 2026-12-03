"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Cpu,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  AdminDashboardResponse,
  AttendanceStatus,
  AuditLogEntry,
  BranchSummary,
  ClinicalCaseDetail,
  ClinicalCaseSummary,
  CompetencyVerdict,
  MLModelStatus,
  NMC_ATTENDANCE_GATES,
  StudentDetailResponse,
  StudentPerformanceRow,
  SubmissionDetail,
  UserProfile,
} from "@/lib/types";
import {
  AlertBanner,
  Button,
  EncryptionBadge,
  FieldLabel,
  getAttendanceTone,
  getRiskTone,
  getVerdictTone,
  Input,
  ProgressBar,
  SegmentedTabs,
  Select,
  StatusBadge,
  Surface,
  Textarea,
} from "@/components/ui";

type AdminTab = "overview" | "students" | "cases" | "audit";

function normalizePercent(value: number | undefined | null): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  const scaled = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled * 10) / 10));
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function AdminPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Dashboard + ML
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(
    null
  );
  const [mlStatus, setMlStatus] = useState<MLModelStatus | null>(null);
  const [retraining, setRetraining] = useState(false);

  // Students & Filters
  const [students, setStudents] = useState<StudentPerformanceRow[]>([]);
  const [phaseFilter, setPhaseFilter] = useState<string>("ALL");
  const [riskFilter, setRiskFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null
  );
  const [studentDetail, setStudentDetail] =
    useState<StudentDetailResponse | null>(null);
  const [loadingStudentDetail, setLoadingStudentDetail] = useState(false);

  // Faculty Override Form (keyed per submission selection)
  const [overrideSubId, setOverrideSubId] = useState<string | number | null>(
    null
  );
  const [overrideVerdict, setOverrideVerdict] =
    useState<CompetencyVerdict>("COMPETENT");
  const [overrideScore, setOverrideScore] = useState<string>("75");
  const [overrideNotes, setOverrideNotes] = useState<string>("");
  const [savingOverride, setSavingOverride] = useState(false);

  // Inline Exam Marks Form
  const [markSubject, setMarkSubject] = useState("General Medicine");
  const [markExamType, setMarkExamType] = useState("Internal Assessment");
  const [theoryObtained, setTheoryObtained] = useState("55");
  const [theoryMax, setTheoryMax] = useState("100");
  const [practicalObtained, setPracticalObtained] = useState("58");
  const [practicalMax, setPracticalMax] = useState("100");
  const [savingMarks, setSavingMarks] = useState(false);

  // Inline Attendance Form
  const [attComponent, setAttComponent] = useState("AETCOM");
  const [attSubject, setAttSubject] = useState("");
  const [attSessions, setAttSessions] = useState("18");
  const [attTotal, setAttTotal] = useState("24");
  const [attLogbookVerified, setAttLogbookVerified] = useState(true);
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Branch Cases & Rubrics
  const [branches, setBranches] = useState<BranchSummary[]>([]);
  const [caseBranch, setCaseBranch] = useState("obgyn");
  const [branchCases, setBranchCases] = useState<ClinicalCaseSummary[]>([]);
  const [previewCase, setPreviewCase] = useState<ClinicalCaseDetail | null>(
    null
  );
  const [creatingCase, setCreatingCase] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState("");
  const [newCaseDifficulty, setNewCaseDifficulty] = useState("Intermediate");
  const [newCaseAge, setNewCaseAge] = useState("28");
  const [newCaseSex, setNewCaseSex] = useState("Female");
  const [newCaseComplaint, setNewCaseComplaint] = useState("");
  const [newCaseCompetency, setNewCaseCompetency] = useState("OG15.1");
  const [newCaseVignette, setNewCaseVignette] = useState("");
  const [newCaseBp, setNewCaseBp] = useState("90/60 mmHg");
  const [newCaseHr, setNewCaseHr] = useState("114 bpm");
  const [newCaseTemp, setNewCaseTemp] = useState("37.1 C");
  const [newCaseSpo2, setNewCaseSpo2] = useState("97%");
  const [newCasePrimaryDx, setNewCasePrimaryDx] = useState("");
  const [newCaseDifferentials, setNewCaseDifferentials] = useState("");
  const [newCaseInvestigations, setNewCaseInvestigations] = useState("");
  const [newCaseManagement, setNewCaseManagement] = useState("");
  const [newCaseRedFlags, setNewCaseRedFlags] = useState("");
  const [newCaseReasoning, setNewCaseReasoning] = useState("");
  const [newCaseCriteria, setNewCaseCriteria] = useState("");

  // Audit Log
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadAdminOverview = useCallback(async () => {
    try {
      const [dash, status, studentRows, branchList] = await Promise.all([
        api.admin.getDashboard(),
        api.admin.getMlStatus().catch(() => null),
        api.admin.getStudents(),
        api.student.getBranches().catch(() => [] as BranchSummary[]),
      ]);
      setDashboard(dash);
      setMlStatus(status || dash.ml_status);
      setStudents(studentRows);
      setBranches(branchList);
      if (branchList.length > 0) {
        setCaseBranch((prev) => prev || branchList[0].code);
      }
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.detail
          : "Failed to load faculty dashboard."
      );
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    api.auth
      .me()
      .then((profile) => {
        if (!mounted) return;
        setUser(profile);
        setAuthLoading(false);
        if (profile.role !== "FACULTY_ADMIN") {
          setForbidden(true);
          return;
        }
        void loadAdminOverview();
      })
      .catch(() => {
        if (!mounted) return;
        router.replace("/login");
      });
    return () => {
      mounted = false;
    };
  }, [router, loadAdminOverview]);

  const loadBranchCases = useCallback(async (branchCode: string) => {
    if (!branchCode) return;
    try {
      const list = await api.student.getCases(branchCode);
      setBranchCases(list);
      if (list.length > 0) {
        const firstDetail = await api.student
          .getCaseDetail(list[0].id)
          .catch(() => null);
        setPreviewCase(firstDetail);
      } else {
        setPreviewCase(null);
      }
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "Failed to load branch cases."
      );
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const logs = await api.admin.getAuditLogs(100);
      setAuditLogs(logs);
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "Failed to load audit log."
      );
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    if (!user || forbidden) return;
    if (activeTab === "cases") {
      void loadBranchCases(caseBranch);
    } else if (activeTab === "audit") {
      void loadAudit();
    }
  }, [activeTab, caseBranch, user, forbidden, loadBranchCases, loadAudit]);

  const openStudentDetail = useCallback(async (studentId: string | number) => {
    setSelectedStudentId(String(studentId));
    setLoadingStudentDetail(true);
    setOverrideSubId(null);
    try {
      const detail = await api.admin.getStudentDetail(studentId);
      setStudentDetail(detail);
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.detail
          : "Unable to load student decrypted profile."
      );
    } finally {
      setLoadingStudentDetail(false);
    }
  }, []);

  async function handleRetrainMl() {
    setBannerError(null);
    setBannerSuccess(null);
    setRetraining(true);
    try {
      const nextStatus = await api.admin.retrainMl();
      setMlStatus(nextStatus);
      setBannerSuccess(
        `ML models retrained on ${nextStatus.sample_count} samples (${normalizePercent(
          nextStatus.accuracy
        ).toFixed(1)}% Acc · ${nextStatus.mae.toFixed(2)} MAE).`
      );
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "ML model retraining failed."
      );
    } finally {
      setRetraining(false);
    }
  }

  function startOverride(sub: SubmissionDetail) {
    setOverrideSubId(sub.id);
    setOverrideVerdict(
      sub.faculty_verdict || sub.evaluation?.verdict || "COMPETENT"
    );
    const initialScore =
      sub.faculty_score ?? sub.evaluation?.ml_score ?? sub.ml_score ?? 75;
    setOverrideScore(String(Math.round(initialScore * 10) / 10));
    setOverrideNotes(sub.faculty_notes || "");
  }

  async function handleOverrideSubmit(e: FormEvent) {
    e.preventDefault();
    if (!overrideSubId || !selectedStudentId) return;
    setSavingOverride(true);
    setBannerError(null);
    try {
      await api.admin.overrideSubmission(overrideSubId, {
        faculty_verdict: overrideVerdict,
        faculty_score: Number(overrideScore),
        faculty_notes: overrideNotes.trim(),
      });
      setBannerSuccess("Faculty override encrypted and saved to audit log.");
      setOverrideSubId(null);
      await openStudentDetail(selectedStudentId);
      void loadAdminOverview();
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "Failed to save faculty override."
      );
    } finally {
      setSavingOverride(false);
    }
  }

  // Live NMC 50%/40% pass preview
  const liveMarksPreview = useMemo(() => {
    const tObt = Number(theoryObtained) || 0;
    const tMax = Number(theoryMax) || 0;
    const pObt = Number(practicalObtained) || 0;
    const pMax = Number(practicalMax) || 0;
    const tPct = tMax > 0 ? (tObt / tMax) * 100 : 0;
    const pPct = pMax > 0 ? (pObt / pMax) * 100 : 0;
    const cPct = tMax + pMax > 0 ? ((tObt + pObt) / (tMax + pMax)) * 100 : 0;
    const passed = cPct >= 50 && tPct >= 40 && pPct >= 40;
    return { tPct, pPct, cPct, passed };
  }, [theoryObtained, theoryMax, practicalObtained, practicalMax]);

  async function handleUpsertMarks(e: FormEvent) {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSavingMarks(true);
    setBannerError(null);
    try {
      await api.admin.upsertMarks(selectedStudentId, {
        subject_name: markSubject.trim(),
        exam_type: markExamType.trim(),
        theory_obtained: Number(theoryObtained),
        theory_max: Number(theoryMax),
        practical_obtained: Number(practicalObtained),
        practical_max: Number(practicalMax),
      });
      setBannerSuccess(`Exam marks updated for ${markSubject}.`);
      await openStudentDetail(selectedStudentId);
      void loadAdminOverview();
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "Failed to save exam marks."
      );
    } finally {
      setSavingMarks(false);
    }
  }

  // Live 75%/80% AETCOM attendance preview
  const liveAttendancePreview = useMemo(() => {
    const attended = Number(attSessions) || 0;
    const total = Number(attTotal) || 0;
    const pct = total > 0 ? (attended / total) * 100 : 0;
    const gate = NMC_ATTENDANCE_GATES.find(
      (g) => g.component === attComponent.toUpperCase()
    );
    const required = gate?.required ?? 75;
    let status: AttendanceStatus = "ELIGIBLE";
    if (pct < 60) status = "DETAINED";
    else if (pct < required) status = "REMEDIAL_REQUIRED";
    return {
      pct,
      required,
      status,
      isGatekeeper: Boolean(gate?.gatekeeper),
      aetcomBlocked: Boolean(gate?.gatekeeper) && pct < required,
    };
  }, [attComponent, attSessions, attTotal]);

  async function handleUpsertAttendance(e: FormEvent) {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSavingAttendance(true);
    setBannerError(null);
    try {
      await api.admin.upsertAttendance(selectedStudentId, {
        component: attComponent,
        subject_name: attSubject.trim() || undefined,
        attended_sessions: Number(attSessions),
        total_sessions: Number(attTotal),
        logbook_verified: attLogbookVerified,
      });
      setBannerSuccess(`Attendance gate updated (${attComponent}).`);
      await openStudentDetail(selectedStudentId);
      void loadAdminOverview();
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.detail
          : "Failed to update attendance record."
      );
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleCreateCase(e: FormEvent) {
    e.preventDefault();
    setCreatingCase(true);
    setBannerError(null);
    try {
      const created = await api.admin.createCase({
        branch_code: caseBranch,
        title: newCaseTitle.trim(),
        difficulty: newCaseDifficulty,
        patient_age: Number(newCaseAge) || newCaseAge,
        patient_sex: newCaseSex,
        chief_complaint: newCaseComplaint.trim(),
        competency_code: newCaseCompetency.trim() || undefined,
        vignette: newCaseVignette.trim(),
        vitals: {
          BP: newCaseBp.trim(),
          HR: newCaseHr.trim(),
          Temp: newCaseTemp.trim(),
          SpO2: newCaseSpo2.trim(),
        },
        expected_primary_diagnosis: newCasePrimaryDx.trim(),
        expected_differentials: splitCsv(newCaseDifferentials),
        key_investigations: splitCsv(newCaseInvestigations),
        management_keywords: splitCsv(newCaseManagement),
        critical_red_flags: splitCsv(newCaseRedFlags),
        gold_standard_reasoning: newCaseReasoning.trim(),
        branch_criteria: splitCsv(newCaseCriteria),
      });
      setBannerSuccess(`Created clinical case "${created.title}".`);
      setNewCaseTitle("");
      setNewCaseComplaint("");
      setNewCaseVignette("");
      setNewCasePrimaryDx("");
      setNewCaseDifferentials("");
      setNewCaseInvestigations("");
      setNewCaseManagement("");
      setNewCaseRedFlags("");
      setNewCaseReasoning("");
      setNewCaseCriteria("");
      await loadBranchCases(caseBranch);
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.detail : "Failed to create clinical case."
      );
    } finally {
      setCreatingCase(false);
    }
  }

  const phasesAvailable = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.phase) set.add(s.phase);
    }
    return Array.from(set).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (phaseFilter !== "ALL" && (s.phase || "") !== phaseFilter) {
        return false;
      }
      if (
        riskFilter !== "ALL" &&
        (s.risk_level || "").toUpperCase() !== riskFilter &&
        s.attendance_status !== riskFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${s.full_name} ${s.email} ${s.roll_number || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, phaseFilter, riskFilter, searchQuery]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((entry) =>
      `${entry.action} ${entry.actor_email || ""} ${entry.target} ${entry.details}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, auditSearch]);

  async function handleLogout() {
    try {
      await api.auth.logout();
    } catch {
      // Ignore logout network error and still redirect
    } finally {
      router.replace("/login");
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] text-zinc-900 antialiased">
        <Surface className="flex items-center gap-2.5 px-4 py-3 text-xs font-medium text-zinc-600">
          <Stethoscope className="h-4 w-4 animate-pulse text-zinc-500" />
          Verifying Faculty Admin privileges…
        </Surface>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4 text-zinc-900 antialiased">
        <Surface className="max-w-md p-7 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-zinc-900">
            403 — Faculty Access Only
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-600">
            Signed in as{" "}
            <span className="font-medium text-zinc-900">
              {user?.full_name} ({user?.role})
            </span>
            . Cohort analytics and overrides require a{" "}
            <span className="font-mono-clinical">FACULTY_ADMIN</span> session.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <Button onClick={() => router.push("/student")}>
              Student Portal
            </Button>
            <Button variant="secondary" onClick={handleLogout}>
              Switch Account
            </Button>
          </div>
        </Surface>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 antialiased">
      {/* Slim Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white">
              <Stethoscope className="h-4 w-4" />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-zinc-900">
                MedCBME
              </span>
              <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-600">
                Faculty
              </span>
              <span className="hidden truncate text-xs text-zinc-500 md:inline">
                {user.full_name}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {mlStatus && (
              <div className="hidden items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600 sm:inline-flex">
                <Cpu className="h-3 w-3 text-zinc-500" />
                <span className="tabular-nums">
                  {normalizePercent(mlStatus.accuracy).toFixed(1)}% Acc ·{" "}
                  {mlStatus.mae.toFixed(2)} MAE
                </span>
              </div>
            )}

            <Button
              variant="secondary"
              size="sm"
              disabled={retraining}
              onClick={handleRetrainMl}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-zinc-500 ${
                  retraining ? "animate-spin" : ""
                }`}
              />
              <span>{retraining ? "Retraining…" : "Retrain"}</span>
            </Button>

            <Button variant="secondary" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Segmented Tabs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <SegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "students", label: "Students", badge: students.length },
              { id: "cases", label: "Cases" },
              { id: "audit", label: "Audit" },
            ]}
          />
          <EncryptionBadge label="AES-256-GCM" className="hidden sm:inline-flex" />
        </div>

        {bannerError && (
          <div className="mb-5">
            <AlertBanner
              tone="danger"
              message={bannerError}
              onDismiss={() => setBannerError(null)}
            />
          </div>
        )}

        {bannerSuccess && (
          <div className="mb-5">
            <AlertBanner
              tone="success"
              message={bannerSuccess}
              onDismiss={() => setBannerSuccess(null)}
            />
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && dashboard && (
          <div className="space-y-6">
            {/* 5 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  label: "Total Students",
                  value: String(dashboard.kpis.total_students),
                  sub: `${dashboard.kpis.total_submissions ?? 0} submissions`,
                  valueTone: "text-zinc-900",
                },
                {
                  label: "Competent Rate",
                  value: `${normalizePercent(dashboard.kpis.competent_rate).toFixed(1)}%`,
                  sub: "ML + Faculty verified",
                  valueTone: "text-emerald-700",
                },
                {
                  label: "At-Risk / Remediation",
                  value: String(dashboard.kpis.remediation_count),
                  sub: "Needs targeted review",
                  valueTone: "text-amber-700",
                },
                {
                  label: "Detention Alerts",
                  value: String(dashboard.kpis.detention_alerts),
                  sub: "<60% or AETCOM gate",
                  valueTone: "text-rose-700",
                },
                {
                  label: "Avg Score",
                  value: dashboard.kpis.avg_diagnostic_score.toFixed(1),
                  sub: "Out of 100.0",
                  valueTone: "text-zinc-900",
                },
              ].map((kpi) => (
                <Surface key={kpi.label} className="p-4">
                  <div className="text-xs font-medium text-zinc-500">
                    {kpi.label}
                  </div>
                  <div
                    className={`tabular-nums mt-1.5 text-2xl font-semibold ${kpi.valueTone}`}
                  >
                    {kpi.value}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400">{kpi.sub}</div>
                </Surface>
              ))}
            </div>

            {/* Branch Breakdown */}
            <Surface className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Branch Breakdown
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Diagnostic score and competency rate across all 7 branches.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {dashboard.branch_performance.map((bp) => {
                  const compPct = normalizePercent(bp.competent_rate);
                  const scorePct = Math.min(100, Math.max(0, bp.avg_score));
                  return (
                    <div
                      key={bp.branch_code}
                      className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-900">
                          {bp.branch_name}
                        </span>
                        <span className="tabular-nums text-xs text-zinc-500">
                          {bp.submission_count} submissions
                        </span>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-zinc-600">Avg Score</span>
                            <span className="tabular-nums font-medium text-zinc-900">
                              {bp.avg_score.toFixed(1)}/100
                            </span>
                          </div>
                          <ProgressBar value={scorePct} tone="neutral" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-zinc-600">
                              Competent Rate
                            </span>
                            <span className="tabular-nums font-medium text-emerald-700">
                              {compPct.toFixed(0)}%
                            </span>
                          </div>
                          <ProgressBar value={compPct} tone="success" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Surface>

            {/* Top Performers vs Needs Attention */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Surface className="overflow-hidden">
                <div className="border-b border-zinc-100 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Top Performers
                  </h3>
                </div>
                {dashboard.top_performers.length === 0 ? (
                  <p className="p-5 text-xs text-zinc-500">
                    No cohort data available yet.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {dashboard.top_performers.map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => {
                          setActiveTab("students");
                          void openStudentDetail(stu.id);
                        }}
                        className="flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-zinc-50"
                      >
                        <div>
                          <div className="text-sm font-medium text-zinc-900">
                            {stu.full_name}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {stu.roll_number || stu.email} · {stu.phase || "—"}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="tabular-nums text-sm font-semibold text-zinc-900">
                            {stu.avg_diagnostic_score.toFixed(1)}
                          </div>
                          <StatusBadge
                            tone={getVerdictTone(stu.latest_verdict)}
                            className="mt-0.5"
                          >
                            {stu.latest_verdict || "COMPETENT"}
                          </StatusBadge>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </Surface>

              <Surface className="overflow-hidden">
                <div className="border-b border-zinc-100 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Needs Attention &amp; Detention Alerts
                  </h3>
                </div>
                {dashboard.needs_attention.length === 0 ? (
                  <p className="p-5 text-xs text-zinc-500">
                    No at-risk or detained students flagged.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {dashboard.needs_attention.map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => {
                          setActiveTab("students");
                          void openStudentDetail(stu.id);
                        }}
                        className="flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-zinc-50"
                      >
                        <div>
                          <div className="text-sm font-medium text-zinc-900">
                            {stu.full_name}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {stu.roll_number || stu.email} ·{" "}
                            {stu.attendance_status}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="tabular-nums text-sm font-semibold text-rose-700">
                            {stu.avg_diagnostic_score.toFixed(1)}
                          </div>
                          <StatusBadge
                            tone={getRiskTone(stu.risk_level)}
                            className="mt-0.5"
                          >
                            {stu.risk_level}
                          </StatusBadge>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </Surface>
            </div>
          </div>
        )}

        {/* TAB 2: STUDENTS */}
        {activeTab === "students" && (
          <div className="space-y-5">
            {/* Filters */}
            <Surface className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, roll number, or email…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={phaseFilter}
                  onChange={(e) => setPhaseFilter(e.target.value)}
                  className="w-auto"
                >
                  <option value="ALL">All Phases</option>
                  {phasesAvailable.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>

                <Select
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value)}
                  className="w-auto"
                >
                  <option value="ALL">All Risk Levels</option>
                  <option value="LOW">Low Risk</option>
                  <option value="MEDIUM">Medium / Remediation</option>
                  <option value="HIGH">High Risk</option>
                  <option value="DETAINED">Detained</option>
                </Select>
              </div>
            </Surface>

            {/* Student Performance Table */}
            <Surface className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">Phase</th>
                      <th className="px-4 py-3 text-right">Avg Score</th>
                      <th className="px-4 py-3 text-right">Cases</th>
                      <th className="px-4 py-3">Latest Verdict</th>
                      <th className="px-4 py-3">Attendance Gate</th>
                      <th className="px-5 py-3 text-right">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-5 py-8 text-center text-zinc-500"
                        >
                          No matching students found.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((stu) => {
                        const isSelected =
                          selectedStudentId === String(stu.id);
                        return (
                          <tr
                            key={stu.id}
                            onClick={() => void openStudentDetail(stu.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-zinc-100/70" : "hover:bg-zinc-50"
                            }`}
                          >
                            <td className="px-5 py-3">
                              <div className="font-medium text-zinc-900">
                                {stu.full_name}
                              </div>
                              <div className="font-mono-clinical text-[11px] text-zinc-500">
                                {stu.roll_number || stu.email}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-zinc-600">
                              {stu.phase || "—"}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                              {stu.avg_diagnostic_score.toFixed(1)}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-right text-zinc-700">
                              {stu.submission_count}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                tone={getVerdictTone(stu.latest_verdict)}
                              >
                                {stu.latest_verdict || "NO SUBMISSIONS"}
                              </StatusBadge>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                tone={getAttendanceTone(stu.attendance_status)}
                              >
                                {stu.attendance_status}
                              </StatusBadge>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <StatusBadge tone={getRiskTone(stu.risk_level)}>
                                {stu.risk_level}
                              </StatusBadge>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Surface>

            {/* Student Detail Panel */}
            {loadingStudentDetail ? (
              <Surface className="p-8 text-center text-xs text-zinc-500">
                Decrypting student diagnostic submissions &amp; NMC academic
                records…
              </Surface>
            ) : studentDetail ? (
              <Surface className="space-y-6 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-900">
                        {studentDetail.student.full_name}
                      </h3>
                      {studentDetail.student.roll_number && (
                        <span className="font-mono-clinical rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700">
                          {studentDetail.student.roll_number}
                        </span>
                      )}
                      {studentDetail.student.phase && (
                        <StatusBadge tone="neutral">
                          {studentDetail.student.phase}
                        </StatusBadge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {studentDetail.student.email}
                    </p>
                  </div>

                  {studentDetail.eligibility_summary && (
                    <StatusBadge
                      tone={getAttendanceTone(
                        studentDetail.eligibility_summary.status
                      )}
                      dot
                    >
                      {studentDetail.eligibility_summary.status}
                    </StatusBadge>
                  )}
                </div>

                {/* Decrypted Submissions + Faculty Override */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      <Lock className="h-3.5 w-3.5 text-zinc-400" />
                      Decrypted Submissions &amp; Faculty Sign-Off
                    </h4>
                  </div>

                  {studentDetail.submissions.length === 0 ? (
                    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-4 text-xs text-zinc-500">
                      No diagnostic submissions yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {studentDetail.submissions.map((sub) => {
                        const effectiveVerdict =
                          sub.faculty_verdict || sub.evaluation?.verdict;
                        const effectiveScore =
                          sub.faculty_score ?? sub.evaluation?.ml_score ?? 0;
                        const isOverriding = overrideSubId === sub.id;

                        return (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                                    {sub.branch_name || sub.branch_code}
                                  </span>
                                  <span className="text-sm font-semibold text-zinc-900">
                                    {sub.case_title || `Case #${sub.case_id}`}
                                  </span>
                                  <StatusBadge
                                    tone={getVerdictTone(effectiveVerdict)}
                                  >
                                    {effectiveVerdict}
                                  </StatusBadge>
                                </div>
                                <div className="mt-1 text-xs text-zinc-600">
                                  Primary Dx:{" "}
                                  <span className="font-medium text-zinc-900">
                                    {sub.primary_diagnosis}
                                  </span>{" "}
                                  · {formatDate(sub.submitted_at)}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <div className="tabular-nums text-sm font-semibold text-zinc-900">
                                    {effectiveScore.toFixed(1)}/100
                                  </div>
                                  <div className="text-[10px] text-zinc-500">
                                    {sub.faculty_verdict
                                      ? "Faculty Verified"
                                      : "ML Predicted"}
                                  </div>
                                </div>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    isOverriding
                                      ? setOverrideSubId(null)
                                      : startOverride(sub)
                                  }
                                >
                                  {isOverriding ? "Cancel" : "Override"}
                                </Button>
                              </div>
                            </div>

                            {sub.evaluation?.missed_red_flags?.length > 0 && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-medium text-rose-700">
                                  Missed Red Flags:
                                </span>
                                {sub.evaluation.missed_red_flags.map((rf) => (
                                  <StatusBadge key={rf} tone="danger">
                                    {rf}
                                  </StatusBadge>
                                ))}
                              </div>
                            )}

                            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-zinc-700 md:grid-cols-2">
                              <div className="rounded-lg border border-zinc-200/70 bg-white p-2.5">
                                <span className="font-medium text-zinc-500">
                                  Management Plan:{" "}
                                </span>
                                {sub.management_plan}
                              </div>
                              <div className="rounded-lg border border-zinc-200/70 bg-white p-2.5">
                                <span className="font-medium text-zinc-500">
                                  AETCOM Notes:{" "}
                                </span>
                                {sub.aetcom_notes}
                              </div>
                            </div>

                            {sub.faculty_notes && !isOverriding && (
                              <div className="mt-2.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700">
                                <span className="font-medium text-zinc-900">
                                  Faculty Note:{" "}
                                </span>
                                {sub.faculty_notes}
                              </div>
                            )}

                            {isOverriding && (
                              <form
                                onSubmit={handleOverrideSubmit}
                                className="mt-3 space-y-3 rounded-lg border border-zinc-200 bg-white p-4"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-zinc-900">
                                    Faculty Override &amp; Sign-Off
                                  </span>
                                  <EncryptionBadge label="AES-256-GCM" />
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <FieldLabel>Faculty Verdict</FieldLabel>
                                    <Select
                                      value={overrideVerdict}
                                      onChange={(e) =>
                                        setOverrideVerdict(
                                          e.target.value as CompetencyVerdict
                                        )
                                      }
                                      className="mt-1"
                                    >
                                      <option value="COMPETENT">
                                        COMPETENT
                                      </option>
                                      <option value="NEEDS_REMEDIATION">
                                        NEEDS_REMEDIATION
                                      </option>
                                      <option value="NOT_COMPETENT">
                                        NOT_COMPETENT
                                      </option>
                                    </Select>
                                  </div>
                                  <div>
                                    <FieldLabel>
                                      Override Score (0–100)
                                    </FieldLabel>
                                    <Input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step="0.5"
                                      required
                                      value={overrideScore}
                                      onChange={(e) =>
                                        setOverrideScore(e.target.value)
                                      }
                                      className="tabular-nums mt-1"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <FieldLabel>Encrypted Faculty Notes</FieldLabel>
                                  <Textarea
                                    rows={2}
                                    required
                                    value={overrideNotes}
                                    onChange={(e) =>
                                      setOverrideNotes(e.target.value)
                                    }
                                    placeholder="Clinical rationale, remediation directives, or sign-off remarks…"
                                    className="mt-1"
                                  />
                                </div>
                                <div className="flex justify-end">
                                  <Button
                                    type="submit"
                                    size="sm"
                                    disabled={savingOverride}
                                  >
                                    {savingOverride
                                      ? "Encrypting…"
                                      : "Save Override"}
                                  </Button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Exam Marks + Inline Upsert Form */}
                <div className="grid grid-cols-1 gap-6 border-t border-zinc-100 pt-5 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-7">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Exam Marks (NMC 50% / 40%)
                    </h4>
                    <div className="overflow-x-auto rounded-lg border border-zinc-200/90">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-medium uppercase text-zinc-500">
                          <tr>
                            <th className="px-3.5 py-2.5">Subject</th>
                            <th className="px-3 py-2.5 text-right">Theory</th>
                            <th className="px-3 py-2.5 text-right">
                              Practical
                            </th>
                            <th className="px-3 py-2.5 text-right">Combined</th>
                            <th className="px-3.5 py-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {studentDetail.exam_marks.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-5 text-center text-zinc-500"
                              >
                                No marks entered yet.
                              </td>
                            </tr>
                          ) : (
                            studentDetail.exam_marks.map((m, i) => (
                              <tr key={m.id ?? i}>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-medium text-zinc-900">
                                    {m.subject_name}
                                  </div>
                                  <div className="text-[10px] text-zinc-500">
                                    {m.exam_type}
                                  </div>
                                </td>
                                <td className="tabular-nums px-3 py-2.5 text-right text-zinc-700">
                                  {m.theory_obtained}/{m.theory_max} (
                                  {m.theory_percent.toFixed(0)}%)
                                </td>
                                <td className="tabular-nums px-3 py-2.5 text-right text-zinc-700">
                                  {m.practical_obtained}/{m.practical_max} (
                                  {m.practical_percent.toFixed(0)}%)
                                </td>
                                <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-zinc-900">
                                  {m.combined_percent.toFixed(1)}%
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  {m.passed ? (
                                    <StatusBadge tone="success">
                                      <CheckCircle2 className="h-3 w-3" />
                                      PASS
                                    </StatusBadge>
                                  ) : (
                                    <StatusBadge tone="danger">
                                      <XCircle className="h-3 w-3" />
                                      FAIL
                                    </StatusBadge>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <form
                    onSubmit={handleUpsertMarks}
                    className="space-y-3 rounded-xl border border-zinc-200/90 bg-zinc-50/60 p-4 lg:col-span-5"
                  >
                    <h5 className="text-xs font-semibold text-zinc-900">
                      Add / Update Exam Marks
                    </h5>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <FieldLabel>Subject</FieldLabel>
                        <Input
                          type="text"
                          required
                          value={markSubject}
                          onChange={(e) => setMarkSubject(e.target.value)}
                          className="mt-1 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <FieldLabel>Exam Type</FieldLabel>
                        <Select
                          value={markExamType}
                          onChange={(e) => setMarkExamType(e.target.value)}
                          className="mt-1 py-1.5 text-xs"
                        >
                          <option value="Internal Assessment">
                            Internal Assessment
                          </option>
                          <option value="Prelims">Prelims</option>
                          <option value="University Exam">
                            University Exam
                          </option>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <FieldLabel>Theory Obt / Max</FieldLabel>
                        <div className="mt-1 flex gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            required
                            value={theoryObtained}
                            onChange={(e) => setTheoryObtained(e.target.value)}
                            className="tabular-nums py-1.5 text-xs"
                          />
                          <Input
                            type="number"
                            min={1}
                            required
                            value={theoryMax}
                            onChange={(e) => setTheoryMax(e.target.value)}
                            className="tabular-nums w-20 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <FieldLabel>Practical Obt / Max</FieldLabel>
                        <div className="mt-1 flex gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            required
                            value={practicalObtained}
                            onChange={(e) =>
                              setPracticalObtained(e.target.value)
                            }
                            className="tabular-nums py-1.5 text-xs"
                          />
                          <Input
                            type="number"
                            min={1}
                            required
                            value={practicalMax}
                            onChange={(e) => setPracticalMax(e.target.value)}
                            className="tabular-nums w-20 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        liveMarksPreview.passed
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>NMC 50%/40% Check</span>
                        <span>
                          {liveMarksPreview.passed ? "PASS" : "FAIL"}
                        </span>
                      </div>
                      <div className="tabular-nums mt-0.5 text-[11px]">
                        Th {liveMarksPreview.tPct.toFixed(1)}% · Pr{" "}
                        {liveMarksPreview.pPct.toFixed(1)}% · Comb{" "}
                        {liveMarksPreview.cPct.toFixed(1)}%
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingMarks}
                      className="w-full"
                    >
                      {savingMarks ? "Saving Marks…" : "Save Exam Marks"}
                    </Button>
                  </form>
                </div>

                {/* Attendance Gates + Inline Update Form */}
                <div className="grid grid-cols-1 gap-6 border-t border-zinc-100 pt-5 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-7">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Attendance &amp; Detention Gates
                    </h4>
                    <div className="overflow-x-auto rounded-lg border border-zinc-200/90">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-medium uppercase text-zinc-500">
                          <tr>
                            <th className="px-3.5 py-2.5">Component</th>
                            <th className="px-3 py-2.5 text-right">Sessions</th>
                            <th className="px-3 py-2.5 text-right">%</th>
                            <th className="px-3.5 py-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {studentDetail.attendance.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-4 py-5 text-center text-zinc-500"
                              >
                                No attendance records yet.
                              </td>
                            </tr>
                          ) : (
                            studentDetail.attendance.map((att, i) => (
                              <tr key={att.id ?? i}>
                                <td className="px-3.5 py-2.5 font-medium text-zinc-900">
                                  {att.component}
                                  {att.subject_name
                                    ? ` (${att.subject_name})`
                                    : ""}
                                </td>
                                <td className="tabular-nums px-3 py-2.5 text-right text-zinc-700">
                                  {att.attended_sessions}/{att.total_sessions}
                                </td>
                                <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-zinc-900">
                                  {att.percentage.toFixed(1)}%
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  <StatusBadge
                                    tone={getAttendanceTone(att.status)}
                                  >
                                    {att.status}
                                  </StatusBadge>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <form
                    onSubmit={handleUpsertAttendance}
                    className="space-y-3 rounded-xl border border-zinc-200/90 bg-zinc-50/60 p-4 lg:col-span-5"
                  >
                    <h5 className="text-xs font-semibold text-zinc-900">
                      Update Attendance Gate
                    </h5>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <FieldLabel>Component</FieldLabel>
                        <Select
                          value={attComponent}
                          onChange={(e) => setAttComponent(e.target.value)}
                          className="mt-1 py-1.5 text-xs"
                        >
                          {NMC_ATTENDANCE_GATES.map((g) => (
                            <option key={g.component} value={g.component}>
                              {g.component} (&ge;{g.required}%
                              {g.gatekeeper ? " Gatekeeper" : ""})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <FieldLabel>Subject (optional)</FieldLabel>
                        <Input
                          type="text"
                          value={attSubject}
                          onChange={(e) => setAttSubject(e.target.value)}
                          placeholder="e.g., Phase III"
                          className="mt-1 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <FieldLabel>Attended</FieldLabel>
                        <Input
                          type="number"
                          min={0}
                          required
                          value={attSessions}
                          onChange={(e) => setAttSessions(e.target.value)}
                          className="tabular-nums mt-1 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <FieldLabel>Total</FieldLabel>
                        <Input
                          type="number"
                          min={1}
                          required
                          value={attTotal}
                          onChange={(e) => setAttTotal(e.target.value)}
                          className="tabular-nums mt-1 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-zinc-700">
                      <input
                        type="checkbox"
                        checked={attLogbookVerified}
                        onChange={(e) =>
                          setAttLogbookVerified(e.target.checked)
                        }
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      Logbook verified (Electives)
                    </label>

                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        liveAttendancePreview.status === "ELIGIBLE"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : liveAttendancePreview.status === "REMEDIAL_REQUIRED"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>
                          Gate (&ge;{liveAttendancePreview.required}%)
                        </span>
                        <span className="tabular-nums">
                          {liveAttendancePreview.pct.toFixed(1)}% ·{" "}
                          {liveAttendancePreview.status}
                        </span>
                      </div>
                      {liveAttendancePreview.aetcomBlocked && (
                        <p className="mt-1 text-[11px] font-medium">
                          Strict Gatekeeper: AETCOM &lt;75% blocks all exams.
                        </p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingAttendance}
                      className="w-full"
                    >
                      {savingAttendance
                        ? "Updating Attendance…"
                        : "Save Attendance"}
                    </Button>
                  </form>
                </div>
              </Surface>
            ) : null}
          </div>
        )}

        {/* TAB 3: CASES */}
        {activeTab === "cases" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Existing Cases List */}
            <div className="space-y-4 lg:col-span-5">
              <Surface className="p-5">
                <FieldLabel>Inspect Branch Cases</FieldLabel>
                <Select
                  value={caseBranch}
                  onChange={(e) => setCaseBranch(e.target.value)}
                  className="mt-1.5"
                >
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </Select>

                <div className="mt-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200/80">
                  {branchCases.length === 0 ? (
                    <p className="p-4 text-xs text-zinc-500">
                      No cases found for this branch.
                    </p>
                  ) : (
                    branchCases.map((c) => {
                      const active = previewCase?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            void api.student
                              .getCaseDetail(c.id)
                              .then(setPreviewCase)
                          }
                          className={`w-full px-3.5 py-3 text-left transition-colors ${
                            active ? "bg-zinc-50" : "hover:bg-zinc-50/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-zinc-900">
                              {c.title}
                            </span>
                            {c.difficulty && (
                              <StatusBadge tone="neutral">
                                {c.difficulty}
                              </StatusBadge>
                            )}
                          </div>
                          {c.chief_complaint && (
                            <p className="mt-1 text-xs text-zinc-500">
                              {c.chief_complaint}
                            </p>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {previewCase && (
                  <div className="mt-4 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs">
                    <div className="font-semibold text-zinc-900">
                      {previewCase.title}
                    </div>
                    <p className="mt-1.5 leading-relaxed text-zinc-600">
                      {previewCase.vignette}
                    </p>
                    {previewCase.branch_criteria?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {previewCase.branch_criteria.map((crit) => (
                          <span
                            key={crit}
                            className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600"
                          >
                            {crit}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Surface>
            </div>

            {/* Create New Case Form */}
            <Surface className="p-5 sm:p-6 lg:col-span-7">
              <form onSubmit={handleCreateCase} className="space-y-4">
                <div className="border-b border-zinc-100 pb-3.5">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Create Clinical Case &amp; Rubric
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Gold-standard answers &amp; red flags power the ML rubric
                    evaluator privately.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Case Title *</FieldLabel>
                    <Input
                      type="text"
                      required
                      value={newCaseTitle}
                      onChange={(e) => setNewCaseTitle(e.target.value)}
                      placeholder="Ruptured Ectopic Pregnancy with Shock"
                      className="mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <FieldLabel>Difficulty</FieldLabel>
                      <Select
                        value={newCaseDifficulty}
                        onChange={(e) => setNewCaseDifficulty(e.target.value)}
                        className="mt-1"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </Select>
                    </div>
                    <div>
                      <FieldLabel>CBME Code</FieldLabel>
                      <Input
                        type="text"
                        value={newCaseCompetency}
                        onChange={(e) => setNewCaseCompetency(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <FieldLabel>Age</FieldLabel>
                    <Input
                      type="number"
                      required
                      value={newCaseAge}
                      onChange={(e) => setNewCaseAge(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>Sex</FieldLabel>
                    <Select
                      value={newCaseSex}
                      onChange={(e) => setNewCaseSex(e.target.value)}
                      className="mt-1"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <FieldLabel>Chief Complaint *</FieldLabel>
                    <Input
                      type="text"
                      required
                      value={newCaseComplaint}
                      onChange={(e) => setNewCaseComplaint(e.target.value)}
                      placeholder="Acute lower abdominal pain & amenorrhea"
                      className="mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div>
                    <FieldLabel>BP</FieldLabel>
                    <Input
                      type="text"
                      value={newCaseBp}
                      onChange={(e) => setNewCaseBp(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>HR</FieldLabel>
                    <Input
                      type="text"
                      value={newCaseHr}
                      onChange={(e) => setNewCaseHr(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>Temp</FieldLabel>
                    <Input
                      type="text"
                      value={newCaseTemp}
                      onChange={(e) => setNewCaseTemp(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>SpO2</FieldLabel>
                    <Input
                      type="text"
                      value={newCaseSpo2}
                      onChange={(e) => setNewCaseSpo2(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel>Patient Clinical Vignette *</FieldLabel>
                  <Textarea
                    rows={3}
                    required
                    value={newCaseVignette}
                    onChange={(e) => setNewCaseVignette(e.target.value)}
                    placeholder="Detailed clinical scenario visible to students…"
                    className="mt-1"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Expected Primary Diagnosis *</FieldLabel>
                    <Input
                      type="text"
                      required
                      value={newCasePrimaryDx}
                      onChange={(e) => setNewCasePrimaryDx(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      Expected Differentials (comma-separated)
                    </FieldLabel>
                    <Input
                      type="text"
                      value={newCaseDifferentials}
                      onChange={(e) => setNewCaseDifferentials(e.target.value)}
                      placeholder="Corpus luteum rupture, Acute appendicitis"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      Key Investigations (comma-separated)
                    </FieldLabel>
                    <Input
                      type="text"
                      value={newCaseInvestigations}
                      onChange={(e) => setNewCaseInvestigations(e.target.value)}
                      placeholder="Serum beta-hCG, Urgent TVS, Blood group"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      Critical Red Flags (comma-separated) *
                    </FieldLabel>
                    <Input
                      type="text"
                      required
                      value={newCaseRedFlags}
                      onChange={(e) => setNewCaseRedFlags(e.target.value)}
                      placeholder="Hypovolemic shock, Peritoneal irritation"
                      className="mt-1 border-rose-200 focus:border-rose-500"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel>Management Keywords (comma-separated)</FieldLabel>
                  <Input
                    type="text"
                    value={newCaseManagement}
                    onChange={(e) => setNewCaseManagement(e.target.value)}
                    placeholder="Two wide-bore IV cannulae, Crystalloid resuscitation, Emergency laparotomy"
                    className="mt-1"
                  />
                </div>

                <div>
                  <FieldLabel>
                    Custom Branch Rubric Criteria (comma-separated)
                  </FieldLabel>
                  <Input
                    type="text"
                    value={newCaseCriteria}
                    onChange={(e) => setNewCaseCriteria(e.target.value)}
                    placeholder="Shock resuscitation priority, Rh-immunoglobulin check, Surgical consent"
                    className="mt-1"
                  />
                </div>

                <div>
                  <FieldLabel>
                    Gold-Standard Clinical Reasoning (ML Reference) *
                  </FieldLabel>
                  <Textarea
                    rows={3}
                    required
                    value={newCaseReasoning}
                    onChange={(e) => setNewCaseReasoning(e.target.value)}
                    placeholder="Complete diagnostic reasoning, stabilization steps, and AETCOM counseling…"
                    className="mt-1"
                  />
                </div>

                <div className="flex justify-end border-t border-zinc-100 pt-4">
                  <Button type="submit" disabled={creatingCase}>
                    {creatingCase ? "Publishing Case…" : "Create Case & Rubric"}
                  </Button>
                </div>
              </form>
            </Surface>
          </div>
        )}

        {/* TAB 4: AUDIT */}
        {activeTab === "audit" && (
          <div className="space-y-4">
            <Surface className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  Security Audit Log
                </h2>
                <p className="text-xs text-zinc-500">
                  Append-only record of logins, submissions, ML evaluations, and
                  faculty actions.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter action, actor, target…"
                    className="w-56 pl-8 text-xs"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadAudit()}
                >
                  Refresh
                </Button>
              </div>
            </Surface>

            <Surface className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-5 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {loadingAudit ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-8 text-center text-zinc-500"
                        >
                          Loading audit trail…
                        </td>
                      </tr>
                    ) : filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-8 text-center text-zinc-500"
                        >
                          No audit log entries found.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-zinc-50/70">
                          <td className="tabular-nums whitespace-nowrap px-5 py-3 text-zinc-600">
                            {formatDate(entry.timestamp)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-900">
                              {entry.actor_email ||
                                `User #${entry.actor_id ?? "—"}`}
                            </div>
                            {entry.actor_role && (
                              <div className="text-[10px] text-zinc-500">
                                {entry.actor_role}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono-clinical rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-700">
                              {entry.action}
                            </span>
                          </td>
                          <td className="font-mono-clinical px-4 py-3 text-zinc-700">
                            {entry.target}
                          </td>
                          <td className="px-5 py-3 text-zinc-600">
                            {entry.details}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Surface>
          </div>
        )}
      </main>
    </div>
  );
}
