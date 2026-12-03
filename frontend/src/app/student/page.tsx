"use client";

import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Lock,
  LogOut,
  Plus,
  ShieldAlert,
  Stethoscope,
  X,
  XCircle,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  BranchSummary,
  ClinicalCaseDetail,
  ClinicalCaseSummary,
  CompetencyVerdict,
  EvaluationResult,
  NMC_ATTENDANCE_GATES,
  RUBRIC_CRITERION_LABELS,
  StudentAcademicResponse,
  SubmissionDetail,
  SubmissionSummary,
  UserProfile,
} from "@/lib/types";
import {
  AlertBanner,
  Button,
  EncryptionBadge,
  FieldLabel,
  getAttendanceTone,
  getVerdictTone,
  Input,
  ProgressBar,
  SegmentedTabs,
  Select,
  StatusBadge,
  Surface,
  Textarea,
  type SemanticTone,
} from "@/components/ui";

type StudentTab = "diagnostics" | "submissions" | "academic";

const BRANCH_SHORT_FALLBACK: Record<string, string> = {
  obgyn: "OBGYN",
  neurosurgery: "Neurosurgery",
  medicine: "Medicine",
  paediatrics: "Paediatrics",
  ent: "ENT",
  ophthalmology: "Ophthalmology",
  orthopaedics: "Orthopaedics",
};

function normalizePercent(value: number | undefined | null): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  const scaled = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled * 10) / 10));
}

function rubricTone(pct: number): SemanticTone {
  if (pct >= 75) return "success";
  if (pct >= 50) return "neutral";
  if (pct >= 35) return "warning";
  return "danger";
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

function TagInput({
  id,
  label,
  placeholder,
  tags,
  draft,
  onDraftChange,
  onChangeTags,
  tone = "neutral",
}: {
  id: string;
  label: string;
  placeholder: string;
  tags: string[];
  draft: string;
  onDraftChange: (val: string) => void;
  onChangeTags: (next: string[]) => void;
  tone?: "neutral" | "danger";
}) {
  function commitDraft(raw: string) {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const existing = new Set(tags.map((t) => t.toLowerCase()));
    const merged = [...tags];
    for (const part of parts) {
      if (!existing.has(part.toLowerCase())) {
        merged.push(part);
        existing.add(part.toLowerCase());
      }
    }
    onChangeTags(merged);
    onDraftChange("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitDraft(draft);
    } else if (e.key === "Backspace" && !draft && tags.length > 0) {
      onChangeTags(tags.slice(0, -1));
    }
  }

  const chipStyle =
    tone === "danger"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : "border-zinc-200 bg-zinc-100 text-zinc-700";

  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="mt-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 transition-colors focus-within:border-zinc-900">
        {tags.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${chipStyle}`}
              >
                {tag}
                <button
                  type="button"
                  onClick={() => onChangeTags(tags.filter((t) => t !== tag))}
                  className="rounded p-0.5 hover:bg-black/5"
                  aria-label={`Remove ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="text"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (draft.trim()) commitDraft(draft);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          {draft.trim() && (
            <button
              type="button"
              onClick={() => commitDraft(draft)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          )}
        </div>
      </div>
      <p className="mt-1 text-[11px] text-zinc-400">
        Press Enter or comma to add.
      </p>
    </div>
  );
}

function EvaluationPanel({
  evaluation,
  facultyVerdict,
  facultyScore,
  facultyNotes,
  reviewedBy,
}: {
  evaluation: EvaluationResult;
  facultyVerdict?: CompetencyVerdict | null;
  facultyScore?: number | null;
  facultyNotes?: string | null;
  reviewedBy?: string | null;
}) {
  const confidencePct = normalizePercent(evaluation.ml_confidence);
  const rubricEntries = Object.entries(evaluation.rubric_breakdown || {});
  const feedbackLines = Array.isArray(evaluation.feedback)
    ? evaluation.feedback
    : evaluation.feedback
      ? [evaluation.feedback]
      : [];

  const nextDomains = [
    {
      label: "Problem Solving",
      value: normalizePercent(evaluation.next_domains?.problem_solving),
    },
    {
      label: "Comprehension",
      value: normalizePercent(evaluation.next_domains?.comprehension),
    },
    {
      label: "Recall",
      value: normalizePercent(evaluation.next_domains?.recall),
    },
  ];

  return (
    <Surface className="space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-zinc-900">
              ML Competency Evaluation
            </h3>
            <EncryptionBadge label="AES-256-GCM" />
          </div>
          <p className="text-xs text-zinc-500">
            GradientBoosting score blended with RandomForest rubric &amp; red-flag guard.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Score
            </div>
            <div className="tabular-nums text-2xl font-semibold text-zinc-900">
              {evaluation.ml_score.toFixed(1)}
              <span className="text-xs font-normal text-zinc-400">/100</span>
            </div>
          </div>

          <div className="space-y-1 text-right">
            <StatusBadge tone={getVerdictTone(evaluation.verdict)} dot>
              {evaluation.verdict}
            </StatusBadge>
            <div className="tabular-nums flex items-center justify-end gap-2.5 text-[11px] text-zinc-500">
              <span>{confidencePct.toFixed(1)}% conf</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-zinc-400" />
                {Math.round(evaluation.latency_ms)} ms
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Missed Red Flags Alert */}
      {evaluation.missed_red_flags && evaluation.missed_red_flags.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-semibold text-rose-800">
                  Critical Missed Red Flags
                </h4>
                {evaluation.safety_guard_triggered && (
                  <span className="rounded-full border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                    Safety Guard Cap
                  </span>
                )}
              </div>
              <p className="text-xs text-rose-700">
                Missing critical red flags caps competency until remediated:
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {evaluation.missed_red_flags.map((flag) => (
                  <span
                    key={flag}
                    className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-xs font-medium text-rose-700"
                  >
                    {flag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8-Criterion Rubric + NExT Domains */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            8-Criterion Branch Rubric
          </h4>
          <div className="space-y-3">
            {rubricEntries.map(([key, rawVal]) => {
              const pct = normalizePercent(rawVal);
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-700">
                      {RUBRIC_CRITERION_LABELS[key] ||
                        key.replace(/_/g, " ")}
                    </span>
                    <span className="tabular-nums font-medium text-zinc-900">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                  <ProgressBar value={pct} tone={rubricTone(pct)} />
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4">
            <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              NExT Step 1 Cognitive Domains
            </h4>
            <div className="space-y-3">
              {nextDomains.map((dom) => (
                <div key={dom.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-700">{dom.label}</span>
                    <span className="tabular-nums font-medium text-zinc-900">
                      {dom.value.toFixed(1)}%
                    </span>
                  </div>
                  <ProgressBar value={dom.value} tone="neutral" />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Clinical Feedback
            </h4>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-zinc-700">
              {feedbackLines.length > 0 ? (
                feedbackLines.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-zinc-400" />
                    <span>{line}</span>
                  </li>
                ))
              ) : (
                <li className="text-zinc-500">No additional remarks recorded.</li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Faculty Sign-off / Override if present */}
      {(facultyVerdict ||
        facultyNotes ||
        (facultyScore !== undefined && facultyScore !== null)) && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-zinc-900">
              Faculty Sign-Off
              {reviewedBy ? ` · ${reviewedBy}` : ""}
            </div>
            <div className="flex items-center gap-2">
              {typeof facultyScore === "number" && (
                <span className="tabular-nums rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-xs font-medium text-zinc-900">
                  {facultyScore.toFixed(1)}/100
                </span>
              )}
              {facultyVerdict && (
                <StatusBadge tone={getVerdictTone(facultyVerdict)}>
                  {facultyVerdict}
                </StatusBadge>
              )}
            </div>
          </div>
          {facultyNotes && (
            <p className="mt-2 text-xs leading-relaxed text-zinc-600">
              {facultyNotes}
            </p>
          )}
        </div>
      )}
    </Surface>
  );
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<StudentTab>("diagnostics");
  const [pageError, setPageError] = useState<string | null>(null);

  // Branches & Cases
  const [branches, setBranches] = useState<BranchSummary[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("");
  const [cases, setCases] = useState<ClinicalCaseSummary[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const [caseDetail, setCaseDetail] = useState<ClinicalCaseDetail | null>(null);
  const [loadingCase, setLoadingCase] = useState(false);

  // Diagnostic Form State
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState("");
  const [differentials, setDifferentials] = useState<string[]>([]);
  const [diffDraft, setDiffDraft] = useState("");
  const [historyFindings, setHistoryFindings] = useState("");
  const [examFindings, setExamFindings] = useState("");
  const [investigations, setInvestigations] = useState<string[]>([]);
  const [invDraft, setInvDraft] = useState("");
  const [managementPlan, setManagementPlan] = useState("");
  const [redFlags, setRedFlags] = useState<string[]>([]);
  const [redFlagDraft, setRedFlagDraft] = useState("");
  const [aetcomNotes, setAetcomNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [latestSubmission, setLatestSubmission] =
    useState<SubmissionDetail | null>(null);

  // My Submissions
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [inspectedSubmission, setInspectedSubmission] =
    useState<SubmissionDetail | null>(null);
  const [loadingInspection, setLoadingInspection] = useState(false);

  // Academic & NMC Eligibility
  const [academic, setAcademic] = useState<StudentAcademicResponse | null>(
    null
  );
  const [loadingAcademic, setLoadingAcademic] = useState(false);

  const loadInitialStudentData = useCallback(async () => {
    try {
      const [branchList, submissionList] = await Promise.all([
        api.student.getBranches(),
        api.student.getSubmissions().catch(() => [] as SubmissionSummary[]),
      ]);
      setBranches(branchList);
      setSubmissions(submissionList);
      if (branchList.length > 0) {
        setSelectedBranch(branchList[0].code);
      }
    } catch (err) {
      setPageError(
        err instanceof ApiError
          ? err.detail
          : "Failed to load clinical branches."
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
        void loadInitialStudentData();
      })
      .catch(() => {
        if (!mounted) return;
        router.replace("/login");
      });
    return () => {
      mounted = false;
    };
  }, [router, loadInitialStudentData]);

  // Load cases whenever branch changes
  useEffect(() => {
    if (!selectedBranch) return;
    let mounted = true;
    setLoadingCase(true);
    setCaseDetail(null);
    setSelectedCaseId("");
    setLatestSubmission(null);
    api.student
      .getCases(selectedBranch)
      .then((list) => {
        if (!mounted) return;
        setCases(list);
        if (list.length > 0) {
          setSelectedCaseId(String(list[0].id));
        } else {
          setLoadingCase(false);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setPageError(
          err instanceof ApiError ? err.detail : "Unable to load cases."
        );
        setLoadingCase(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedBranch]);

  // Load case detail whenever selectedCaseId changes
  useEffect(() => {
    if (!selectedCaseId) return;
    let mounted = true;
    setLoadingCase(true);
    api.student
      .getCaseDetail(selectedCaseId)
      .then((detail) => {
        if (!mounted) return;
        setCaseDetail(detail);
      })
      .catch((err) => {
        if (!mounted) return;
        setPageError(
          err instanceof ApiError
            ? err.detail
            : "Unable to load clinical case vignette."
        );
      })
      .finally(() => {
        if (mounted) setLoadingCase(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedCaseId]);

  const loadAcademic = useCallback(async () => {
    setLoadingAcademic(true);
    try {
      const data = await api.student.getAcademic();
      setAcademic(data);
    } catch (err) {
      setPageError(
        err instanceof ApiError
          ? err.detail
          : "Unable to load academic marks and NMC attendance."
      );
    } finally {
      setLoadingAcademic(false);
    }
  }, []);

  const refreshSubmissions = useCallback(async () => {
    setLoadingSubmissions(true);
    try {
      const list = await api.student.getSubmissions();
      setSubmissions(list);
    } catch (err) {
      setPageError(
        err instanceof ApiError
          ? err.detail
          : "Unable to load diagnostic submissions."
      );
    } finally {
      setLoadingSubmissions(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    if (activeTab === "academic" && !academic) {
      void loadAcademic();
    } else if (activeTab === "submissions") {
      void refreshSubmissions();
    }
  }, [activeTab, user, academic, loadAcademic, refreshSubmissions]);

  const activeBranchObj = useMemo(
    () => branches.find((b) => b.code === selectedBranch) || null,
    [branches, selectedBranch]
  );

  function mergePendingTags(current: string[], draft: string): string[] {
    if (!draft.trim()) return current;
    const extras = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const seen = new Set(current.map((c) => c.toLowerCase()));
    const result = [...current];
    for (const item of extras) {
      if (!seen.has(item.toLowerCase())) {
        result.push(item);
        seen.add(item.toLowerCase());
      }
    }
    return result;
  }

  async function handleDiagnosticSubmit(e: FormEvent) {
    e.preventDefault();
    if (!caseDetail) return;
    setSubmitError(null);

    const finalDifferentials = mergePendingTags(differentials, diffDraft);
    const finalInvestigations = mergePendingTags(investigations, invDraft);
    const finalRedFlags = mergePendingTags(redFlags, redFlagDraft);
    setDifferentials(finalDifferentials);
    setDiffDraft("");
    setInvestigations(finalInvestigations);
    setInvDraft("");
    setRedFlags(finalRedFlags);
    setRedFlagDraft("");

    setSubmitting(true);
    try {
      const result = await api.student.createSubmission({
        case_id: caseDetail.id,
        primary_diagnosis: primaryDiagnosis.trim(),
        differentials: finalDifferentials,
        history_findings: historyFindings.trim(),
        exam_findings: examFindings.trim(),
        investigations: finalInvestigations,
        management_plan: managementPlan.trim(),
        red_flags_identified: finalRedFlags,
        aetcom_notes: aetcomNotes.trim(),
      });
      setLatestSubmission(result);
      void refreshSubmissions();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.detail
          : "Failed to encrypt and evaluate submission."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInspectSubmission(id: string | number) {
    setLoadingInspection(true);
    try {
      const detail = await api.student.getSubmissionDetail(id);
      setInspectedSubmission(detail);
    } catch (err) {
      setPageError(
        err instanceof ApiError
          ? err.detail
          : "Unable to decrypt submission record."
      );
    } finally {
      setLoadingInspection(false);
    }
  }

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
          Loading student workspace…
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
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="text-sm font-semibold tracking-tight text-zinc-900">
                MedCBME
              </span>
              <span className="hidden text-zinc-300 sm:inline">/</span>
              <span className="hidden truncate text-xs font-medium text-zinc-600 sm:inline">
                {user.full_name}
              </span>
              {user.roll_number && (
                <span className="font-mono-clinical hidden rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-500 md:inline">
                  {user.roll_number}
                </span>
              )}
              {user.phase && (
                <span className="hidden text-xs text-zinc-400 lg:inline">
                  {user.phase}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <EncryptionBadge label="AES-256-GCM" className="hidden sm:inline-flex" />
            {user.role === "FACULTY_ADMIN" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push("/admin")}
              >
                Faculty Portal
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5 text-zinc-500" />
              <span>Sign Out</span>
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
              { id: "diagnostics", label: "Diagnostics" },
              {
                id: "submissions",
                label: "Submissions",
                badge: submissions.length,
              },
              { id: "academic", label: "Marks & Eligibility" },
            ]}
          />
          <span className="text-xs text-zinc-500 sm:hidden">
            {user.full_name}
            {user.roll_number ? ` · ${user.roll_number}` : ""}
          </span>
        </div>

        {pageError && (
          <div className="mb-5">
            <AlertBanner
              tone="danger"
              message={pageError}
              onDismiss={() => setPageError(null)}
            />
          </div>
        )}

        {/* TAB 1: DIAGNOSTICS */}
        {activeTab === "diagnostics" && (
          <div className="space-y-5">
            {/* Compact Branch Selector */}
            <Surface className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Clinical Branch
                </h2>
                {activeBranchObj?.next_paper && (
                  <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                    {activeBranchObj.next_paper}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {branches.map((branch) => {
                  const selected = branch.code === selectedBranch;
                  return (
                    <button
                      key={branch.code}
                      type="button"
                      onClick={() => setSelectedBranch(branch.code)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <span>
                        {branch.short_name ||
                          BRANCH_SHORT_FALLBACK[branch.code] ||
                          branch.name}
                      </span>
                      {typeof branch.case_count === "number" && (
                        <span
                          className={`tabular-nums text-[11px] ${
                            selected ? "text-zinc-300" : "text-zinc-400"
                          }`}
                        >
                          {branch.case_count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeBranchObj && activeBranchObj.judging_criteria?.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-3">
                  <span className="mr-1 text-[11px] font-medium text-zinc-500">
                    Rubric focus:
                  </span>
                  {activeBranchObj.judging_criteria.map((crit) => (
                    <span
                      key={crit}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600"
                    >
                      {crit}
                    </span>
                  ))}
                </div>
              )}
            </Surface>

            {/* Case Vignette & Diagnosis Form */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Case Picker & Patient Vignette */}
              <div className="space-y-5 lg:col-span-5">
                <Surface className="p-5">
                  <FieldLabel htmlFor="case-select">Case Scenario</FieldLabel>
                  <Select
                    id="case-select"
                    value={selectedCaseId}
                    onChange={(e) => {
                      setSelectedCaseId(e.target.value);
                      setLatestSubmission(null);
                    }}
                    className="mt-1.5"
                  >
                    {cases.length === 0 ? (
                      <option value="">No cases available for branch</option>
                    ) : (
                      cases.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.title}
                          {c.difficulty ? ` (${c.difficulty})` : ""}
                        </option>
                      ))
                    )}
                  </Select>

                  {loadingCase ? (
                    <div className="mt-5 animate-pulse space-y-3">
                      <div className="h-4 w-2/3 rounded bg-zinc-200" />
                      <div className="h-24 rounded-lg bg-zinc-100" />
                      <div className="h-16 rounded-lg bg-zinc-100" />
                    </div>
                  ) : caseDetail ? (
                    <div className="mt-5 space-y-5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {caseDetail.competency_code && (
                          <span className="font-mono-clinical rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white">
                            {caseDetail.competency_code}
                          </span>
                        )}
                        {caseDetail.difficulty && (
                          <StatusBadge tone="neutral">
                            {caseDetail.difficulty}
                          </StatusBadge>
                        )}
                        {(caseDetail.patient_age || caseDetail.patient_sex) && (
                          <StatusBadge tone="neutral">
                            {caseDetail.patient_age ?? "—"}y{" "}
                            {caseDetail.patient_sex ?? ""}
                          </StatusBadge>
                        )}
                      </div>

                      {caseDetail.chief_complaint && (
                        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-3.5 py-2.5">
                          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Chief Complaint
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-zinc-900">
                            {caseDetail.chief_complaint}
                          </div>
                        </div>
                      )}

                      <div>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Clinical Vignette
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                          {caseDetail.vignette}
                        </p>
                      </div>

                      {caseDetail.vitals &&
                        Object.keys(caseDetail.vitals).length > 0 && (
                          <div>
                            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              Bedside Vitals
                            </h3>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {Object.entries(caseDetail.vitals).map(
                                ([vitalKey, vitalVal]) => (
                                  <div
                                    key={vitalKey}
                                    className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 px-3 py-2"
                                  >
                                    <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                                      {vitalKey.replace(/_/g, " ")}
                                    </div>
                                    <div className="tabular-nums mt-0.5 text-sm font-semibold text-zinc-900">
                                      {String(vitalVal)}
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}

                      {caseDetail.branch_criteria &&
                        caseDetail.branch_criteria.length > 0 && (
                          <div className="border-t border-zinc-100 pt-4">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              Competency Checklist
                            </div>
                            <ul className="mt-2 space-y-1.5 text-xs text-zinc-600">
                              {caseDetail.branch_criteria.map((c) => (
                                <li
                                  key={c}
                                  className="flex items-start gap-2"
                                >
                                  <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                  <span>{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-zinc-500">
                      Select a branch and case to inspect patient findings.
                    </p>
                  )}
                </Surface>
              </div>

              {/* Right Column: Structured Diagnosis Form & Instant Evaluation */}
              <div className="space-y-6 lg:col-span-7">
                <Surface className="p-5 sm:p-6">
                  <form onSubmit={handleDiagnosticSubmit} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
                      <div>
                        <h2 className="text-sm font-semibold text-zinc-900">
                          Clinical Assessment
                        </h2>
                        <p className="text-xs text-zinc-500">
                          Encrypted at rest before instant ML scoring.
                        </p>
                      </div>
                      <EncryptionBadge label="AAD Protected" />
                    </div>

                    {submitError && (
                      <AlertBanner tone="danger" message={submitError} />
                    )}

                    <div>
                      <FieldLabel htmlFor="primary-dx">
                        Primary Diagnosis *
                      </FieldLabel>
                      <Input
                        id="primary-dx"
                        type="text"
                        required
                        value={primaryDiagnosis}
                        onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                        placeholder="Most likely clinical diagnosis"
                        className="mt-1.5"
                      />
                    </div>

                    <TagInput
                      id="differentials-input"
                      label="Differential Diagnoses"
                      placeholder="e.g., Ectopic pregnancy, Ruptured ovarian cyst…"
                      tags={differentials}
                      draft={diffDraft}
                      onDraftChange={setDiffDraft}
                      onChangeTags={setDifferentials}
                    />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <FieldLabel htmlFor="history-findings">
                          Focused History Findings *
                        </FieldLabel>
                        <Textarea
                          id="history-findings"
                          required
                          rows={4}
                          value={historyFindings}
                          onChange={(e) => setHistoryFindings(e.target.value)}
                          placeholder="Onset, progression, risk factors, obstetric/past/drug history…"
                          className="mt-1.5"
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="exam-findings">
                          Physical Examination Findings *
                        </FieldLabel>
                        <Textarea
                          id="exam-findings"
                          required
                          rows={4}
                          value={examFindings}
                          onChange={(e) => setExamFindings(e.target.value)}
                          placeholder="General exam, vitals interpretation, systemic/local exam…"
                          className="mt-1.5"
                        />
                      </div>
                    </div>

                    <TagInput
                      id="investigations-input"
                      label="Investigations Ordered"
                      placeholder="e.g., CBC, Serum beta-hCG, Urgent TVS…"
                      tags={investigations}
                      draft={invDraft}
                      onDraftChange={setInvDraft}
                      onChangeTags={setInvestigations}
                    />

                    <div>
                      <FieldLabel htmlFor="management-plan">
                        Management &amp; Stabilization Plan *
                      </FieldLabel>
                      <Textarea
                        id="management-plan"
                        required
                        rows={4}
                        value={managementPlan}
                        onChange={(e) => setManagementPlan(e.target.value)}
                        placeholder="Resuscitation, definitive medical/surgical therapy, monitoring…"
                        className="mt-1.5"
                      />
                    </div>

                    <TagInput
                      id="red-flags-input"
                      label="Critical Red Flags Identified"
                      placeholder="e.g., Hemodynamic instability, peritoneal signs…"
                      tags={redFlags}
                      draft={redFlagDraft}
                      onDraftChange={setRedFlagDraft}
                      onChangeTags={setRedFlags}
                      tone="danger"
                    />

                    <div>
                      <FieldLabel htmlFor="aetcom-notes">
                        AETCOM Communication &amp; Counseling Notes *
                      </FieldLabel>
                      <Textarea
                        id="aetcom-notes"
                        required
                        rows={3}
                        value={aetcomNotes}
                        onChange={(e) => setAetcomNotes(e.target.value)}
                        placeholder="Empathetic disclosure, informed consent, family counseling…"
                        className="mt-1.5"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                      <span className="text-xs text-zinc-500">
                        Instant ML &amp; NMC rubric evaluation
                      </span>
                      <Button
                        type="submit"
                        disabled={submitting || !caseDetail}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {submitting
                            ? "Encrypting & Evaluating…"
                            : "Encrypt & Evaluate"}
                        </span>
                      </Button>
                    </div>
                  </form>
                </Surface>

                {latestSubmission?.evaluation && (
                  <EvaluationPanel
                    evaluation={latestSubmission.evaluation}
                    facultyVerdict={latestSubmission.faculty_verdict}
                    facultyScore={latestSubmission.faculty_score}
                    facultyNotes={latestSubmission.faculty_notes}
                    reviewedBy={latestSubmission.reviewed_by}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SUBMISSIONS */}
        {activeTab === "submissions" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Surface className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900">
                      Diagnostic Submissions
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Select an entry to decrypt &amp; review.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void refreshSubmissions()}
                  >
                    Refresh
                  </Button>
                </div>

                {loadingSubmissions ? (
                  <div className="space-y-2 p-4">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-16 animate-pulse rounded-lg bg-zinc-100"
                      />
                    ))}
                  </div>
                ) : submissions.length === 0 ? (
                  <div className="px-5 py-12 text-center text-xs text-zinc-500">
                    No submissions yet. Complete a case in Diagnostics.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {submissions.map((sub) => {
                      const effectiveVerdict =
                        sub.faculty_verdict || sub.verdict;
                      const isSelected = inspectedSubmission?.id === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => void handleInspectSubmission(sub.id)}
                          className={`flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors ${
                            isSelected ? "bg-zinc-50" : "hover:bg-zinc-50/70"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                              <Lock className="h-3 w-3 text-zinc-400" />
                              <span>
                                {sub.branch_name ||
                                  BRANCH_SHORT_FALLBACK[sub.branch_code] ||
                                  sub.branch_code}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-sm font-medium text-zinc-900">
                              {sub.case_title || `Case #${sub.case_id}`}
                            </div>
                            <div className="mt-0.5 text-[11px] text-zinc-400">
                              {formatDate(sub.submitted_at)}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {typeof (sub.faculty_score ?? sub.ml_score) ===
                              "number" && (
                              <div className="tabular-nums text-sm font-semibold text-zinc-900">
                                {(sub.faculty_score ?? sub.ml_score)!.toFixed(1)}
                              </div>
                            )}
                            <StatusBadge
                              tone={getVerdictTone(effectiveVerdict)}
                              className="mt-1"
                            >
                              {effectiveVerdict || "PENDING"}
                            </StatusBadge>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Surface>
            </div>

            <div className="lg:col-span-7">
              {loadingInspection ? (
                <Surface className="flex h-64 items-center justify-center text-xs text-zinc-500">
                  Decrypting AES-256-GCM record…
                </Surface>
              ) : inspectedSubmission ? (
                <div className="space-y-5">
                  <Surface className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          {inspectedSubmission.branch_name ||
                            inspectedSubmission.branch_code}
                        </span>
                        <h3 className="text-base font-semibold text-zinc-900">
                          {inspectedSubmission.case_title ||
                            `Case #${inspectedSubmission.case_id}`}
                        </h3>
                      </div>
                      <EncryptionBadge label="Decrypted" />
                    </div>

                    <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3 sm:col-span-2">
                        <dt className="font-medium text-zinc-500">
                          Primary Diagnosis
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-zinc-900">
                          {inspectedSubmission.primary_diagnosis}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          Differentials
                        </dt>
                        <dd className="mt-1 text-zinc-800">
                          {inspectedSubmission.differentials?.join(", ") || "—"}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          Investigations
                        </dt>
                        <dd className="mt-1 text-zinc-800">
                          {inspectedSubmission.investigations?.join(", ") ||
                            "—"}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          History Findings
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap text-zinc-800">
                          {inspectedSubmission.history_findings}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          Exam Findings
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap text-zinc-800">
                          {inspectedSubmission.exam_findings}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3 sm:col-span-2">
                        <dt className="font-medium text-zinc-500">
                          Management Plan
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap text-zinc-800">
                          {inspectedSubmission.management_plan}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          Red Flags Identified
                        </dt>
                        <dd className="mt-1 text-zinc-800">
                          {inspectedSubmission.red_flags_identified?.join(
                            ", "
                          ) || "—"}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                        <dt className="font-medium text-zinc-500">
                          AETCOM Notes
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap text-zinc-800">
                          {inspectedSubmission.aetcom_notes}
                        </dd>
                      </div>
                    </dl>
                  </Surface>

                  {inspectedSubmission.evaluation && (
                    <EvaluationPanel
                      evaluation={inspectedSubmission.evaluation}
                      facultyVerdict={inspectedSubmission.faculty_verdict}
                      facultyScore={inspectedSubmission.faculty_score}
                      facultyNotes={inspectedSubmission.faculty_notes}
                      reviewedBy={inspectedSubmission.reviewed_by}
                    />
                  )}
                </div>
              ) : (
                <Surface className="flex h-64 flex-col items-center justify-center border-dashed p-6 text-center">
                  <FileText className="h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-medium text-zinc-700">
                    Select a submission
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Decrypted diagnostic records and rubric breakdown appear here.
                  </p>
                </Surface>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MARKS & ELIGIBILITY */}
        {activeTab === "academic" && (
          <div className="space-y-6">
            {loadingAcademic ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white"
                  />
                ))}
              </div>
            ) : academic ? (
              <>
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <Surface className="p-5 lg:col-span-7">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          NMC CBME Eligibility
                        </span>
                        <h2 className="mt-1 text-base font-semibold text-zinc-900">
                          {academic.eligibility_summary.overall_eligible
                            ? "Eligible for University Examinations"
                            : "Action Required — Eligibility Restricted"}
                        </h2>
                      </div>
                      <StatusBadge
                        tone={getAttendanceTone(
                          academic.eligibility_summary.status
                        )}
                        dot
                      >
                        {academic.eligibility_summary.status}
                      </StatusBadge>
                    </div>

                    {academic.eligibility_summary.aetcom_blocked && (
                      <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <span className="font-semibold">
                            AETCOM Gatekeeper Triggered:
                          </span>{" "}
                          AETCOM attendance below 75% blocks all university
                          examinations in this phase.
                        </div>
                      </div>
                    )}

                    {academic.eligibility_summary.detention_alerts?.length >
                      0 && (
                      <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                        <div className="font-semibold">Detention Alerts</div>
                        <ul className="mt-1 list-disc pl-4">
                          {academic.eligibility_summary.detention_alerts.map(
                            (alert, idx) => (
                              <li key={idx}>{alert}</li>
                            )
                          )}
                        </ul>
                      </div>
                    )}

                    {academic.eligibility_summary.summary_note && (
                      <p className="mt-3 text-xs leading-relaxed text-zinc-600">
                        {academic.eligibility_summary.summary_note}
                      </p>
                    )}
                  </Surface>

                  <Surface className="p-5 lg:col-span-5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        NExT Step 1 Readiness
                      </span>
                      <StatusBadge tone="neutral">
                        {academic.next_readiness.status}
                      </StatusBadge>
                    </div>
                    <div className="mt-2 tabular-nums text-3xl font-semibold text-zinc-900">
                      {academic.next_readiness.overall_score.toFixed(1)}%
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      Requires &ge;50.0% independently in each of the 6 subject
                      papers.
                    </p>
                    {academic.next_readiness.domain_averages && (
                      <div className="mt-4 grid grid-cols-3 gap-2">
                        {[
                          {
                            label: "Problem Solving",
                            val: academic.next_readiness.domain_averages
                              .problem_solving,
                          },
                          {
                            label: "Comprehension",
                            val: academic.next_readiness.domain_averages
                              .comprehension,
                          },
                          {
                            label: "Recall",
                            val: academic.next_readiness.domain_averages.recall,
                          },
                        ].map((d) => (
                          <div
                            key={d.label}
                            className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-center"
                          >
                            <div className="text-[10px] font-medium text-zinc-500">
                              {d.label}
                            </div>
                            <div className="tabular-nums mt-0.5 text-sm font-semibold text-zinc-900">
                              {normalizePercent(d.val).toFixed(0)}%
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Surface>
                </div>

                {/* Exam Marks Table */}
                <Surface className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-4">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900">
                        Subject Exam Marks &amp; NMC 50% / 40% Rule
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Requires &ge;50% Combined, &ge;40% Theory, and &ge;40%
                        Practical.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void loadAcademic()}
                    >
                      Refresh
                    </Button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="px-5 py-3">Subject</th>
                          <th className="px-4 py-3">Exam Type</th>
                          <th className="px-4 py-3 text-right">Theory</th>
                          <th className="px-4 py-3 text-right">Practical</th>
                          <th className="px-4 py-3 text-right">Combined</th>
                          <th className="px-5 py-3 text-right">Verdict</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {academic.exam_marks.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-5 py-8 text-center text-zinc-500"
                            >
                              No exam marks recorded yet.
                            </td>
                          </tr>
                        ) : (
                          academic.exam_marks.map((m, idx) => {
                            const theoryPct =
                              m.theory_percent ??
                              (m.theory_max > 0
                                ? (m.theory_obtained / m.theory_max) * 100
                                : 0);
                            const pracPct =
                              m.practical_percent ??
                              (m.practical_max > 0
                                ? (m.practical_obtained / m.practical_max) * 100
                                : 0);
                            const combPct =
                              m.combined_percent ??
                              (m.theory_max + m.practical_max > 0
                                ? ((m.theory_obtained + m.practical_obtained) /
                                    (m.theory_max + m.practical_max)) *
                                  100
                                : 0);
                            const passed =
                              typeof m.passed === "boolean"
                                ? m.passed
                                : combPct >= 50 &&
                                  theoryPct >= 40 &&
                                  pracPct >= 40;
                            return (
                              <tr
                                key={m.id ?? `${m.subject_name}-${idx}`}
                                className="hover:bg-zinc-50/70"
                              >
                                <td className="px-5 py-3 font-medium text-zinc-900">
                                  {m.subject_name}
                                </td>
                                <td className="px-4 py-3 text-zinc-600">
                                  {m.exam_type}
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right">
                                  <span className="font-medium text-zinc-900">
                                    {m.theory_obtained}/{m.theory_max}
                                  </span>{" "}
                                  <span
                                    className={
                                      theoryPct < 40
                                        ? "font-medium text-rose-700"
                                        : "text-zinc-500"
                                    }
                                  >
                                    ({theoryPct.toFixed(1)}%)
                                  </span>
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right">
                                  <span className="font-medium text-zinc-900">
                                    {m.practical_obtained}/{m.practical_max}
                                  </span>{" "}
                                  <span
                                    className={
                                      pracPct < 40
                                        ? "font-medium text-rose-700"
                                        : "text-zinc-500"
                                    }
                                  >
                                    ({pracPct.toFixed(1)}%)
                                  </span>
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                                  {combPct.toFixed(1)}%
                                </td>
                                <td className="px-5 py-3 text-right">
                                  {passed ? (
                                    <StatusBadge tone="success">
                                      <CheckCircle2 className="h-3 w-3" />
                                      PASS
                                    </StatusBadge>
                                  ) : (
                                    <StatusBadge tone="danger">
                                      <XCircle className="h-3 w-3" />
                                      FAIL (
                                      {combPct < 50
                                        ? "<50% Comb"
                                        : theoryPct < 40
                                          ? "<40% Th"
                                          : "<40% Pr"}
                                      )
                                    </StatusBadge>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </Surface>

                {/* Attendance Gates Table */}
                <Surface className="overflow-hidden">
                  <div className="border-b border-zinc-100 px-5 py-4">
                    <h3 className="text-sm font-semibold text-zinc-900">
                      NMC Attendance Gates
                    </h3>
                    <p className="text-xs text-zinc-500">
                      75% Theory · 80% Clinical · 75% AETCOM (Gatekeeper) · 80%
                      FAP · 60–74% Remedial · &lt;60% Detained
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="px-5 py-3">Component</th>
                          <th className="px-4 py-3 text-right">Sessions</th>
                          <th className="px-4 py-3 text-right">Required</th>
                          <th className="px-4 py-3 text-right">Actual %</th>
                          <th className="px-5 py-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {academic.attendance.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-5 py-8 text-center text-zinc-500"
                            >
                              No attendance records found.
                            </td>
                          </tr>
                        ) : (
                          academic.attendance.map((att, idx) => {
                            const gateMeta = NMC_ATTENDANCE_GATES.find(
                              (g) =>
                                g.component === att.component.toUpperCase()
                            );
                            const isGatekeeper =
                              att.is_gatekeeper ??
                              gateMeta?.gatekeeper ??
                              att.component.toUpperCase() === "AETCOM";
                            return (
                              <tr
                                key={att.id ?? `${att.component}-${idx}`}
                                className="hover:bg-zinc-50/70"
                              >
                                <td className="px-5 py-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-zinc-900">
                                      {gateMeta?.label || att.component}
                                    </span>
                                    {att.subject_name && (
                                      <span className="text-zinc-500">
                                        ({att.subject_name})
                                      </span>
                                    )}
                                    {isGatekeeper && (
                                      <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                                        GATEKEEPER
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right text-zinc-700">
                                  {att.attended_sessions} / {att.total_sessions}
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right text-zinc-500">
                                  &ge;
                                  {att.required_percentage ??
                                    gateMeta?.required ??
                                    75}
                                  %
                                </td>
                                <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                                  {att.percentage.toFixed(1)}%
                                </td>
                                <td className="px-5 py-3 text-right">
                                  <StatusBadge
                                    tone={getAttendanceTone(att.status)}
                                  >
                                    {att.status}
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
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
