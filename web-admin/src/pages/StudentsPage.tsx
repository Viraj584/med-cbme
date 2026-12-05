import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { PreDetentionNoticeButton } from "@/components/pdf/NmcReportsPdf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiError, api } from "@/lib/api";
import {
  AttendanceGateFormSchema,
  ExamMarkFormSchema,
  FacultyOverrideSchema,
  type AttendanceGateFormValues,
  type ExamMarkFormValues,
  type FacultyOverrideFormValues,
} from "@/lib/schemas";
import {
  NMC_ATTENDANCE_GATES,
  RUBRIC_CRITERION_LABELS,
  type StudentPerformanceRow,
  type SubmissionDetail,
} from "@/lib/types";
import { formatDateTime, formatPercent, formatScore } from "@/lib/utils";

const columnHelper = createColumnHelper<StudentPerformanceRow>();

function statusBadgeVariant(
  status: string
): "success" | "warning" | "danger" | "neutral" {
  if (status === "ELIGIBLE" || status === "COMPETENT" || status === "LOW") {
    return "success";
  }
  if (
    status === "REMEDIAL_REQUIRED" ||
    status === "NEEDS_REMEDIATION" ||
    status === "MODERATE"
  ) {
    return "warning";
  }
  if (status === "DETAINED" || status === "NOT_COMPETENT" || status === "HIGH") {
    return "danger";
  }
  return "neutral";
}

function SubmissionOverridePanel({
  submission,
  studentId,
}: {
  submission: SubmissionDetail;
  studentId: string | number;
}) {
  const queryClient = useQueryClient();
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [serverErr, setServerErr] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FacultyOverrideFormValues>({
    resolver: zodResolver(FacultyOverrideSchema),
    defaultValues: {
      faculty_verdict: submission.faculty_verdict || submission.verdict,
      faculty_score:
        submission.faculty_score !== null && submission.faculty_score !== undefined
          ? submission.faculty_score
          : submission.ml_score,
      faculty_notes: submission.faculty_notes || "",
    },
  });

  const overrideMutation = useMutation({
    mutationFn: (values: FacultyOverrideFormValues) =>
      api.admin.overrideSubmission(submission.id, values),
    onSuccess: () => {
      setServerErr(null);
      setServerMsg("Faculty sign-off saved & audit logged.");
      void queryClient.invalidateQueries({
        queryKey: ["admin", "student", studentId],
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (err) => {
      setServerMsg(null);
      setServerErr(
        err instanceof ApiError ? err.detail : "Failed to submit override."
      );
    },
  });

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-zinc-950">
              {submission.case_title || `Case #${submission.case_id}`}
            </span>
            <Badge variant="outline">
              {submission.branch_name || submission.branch_code}
            </Badge>
            <Badge variant="neutral">
              <Lock className="h-3 w-3" />
              {submission.encryption_alg || "AES-256-GCM"}
            </Badge>
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Submitted {formatDateTime(submission.submitted_at)} • ML Score:{" "}
            <span className="font-mono font-semibold text-zinc-900">
              {formatScore(submission.ml_score)}
            </span>{" "}
            ({submission.verdict})
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {submission.faculty_verdict && (
            <Badge variant={statusBadgeVariant(submission.faculty_verdict)}>
              Faculty: {submission.faculty_verdict} (
              {formatScore(submission.faculty_score)})
            </Badge>
          )}
          {submission.ed25519_signature && (
            <Badge variant="success">Ed25519 Signed</Badge>
          )}
        </div>
      </div>

      {/* Decrypted clinical payload */}
      <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-3 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Decrypted Diagnostic Workup
          </p>
          <p>
            <span className="font-medium text-zinc-700">Primary Dx:</span>{" "}
            <span className="text-zinc-950">{submission.primary_diagnosis}</span>
          </p>
          <p>
            <span className="font-medium text-zinc-700">Differentials:</span>{" "}
            {submission.differentials.join(", ") || "—"}
          </p>
          <p>
            <span className="font-medium text-zinc-700">Investigations:</span>{" "}
            {submission.investigations.join(", ") || "—"}
          </p>
          <p>
            <span className="font-medium text-zinc-700">Red Flags Caught:</span>{" "}
            {submission.red_flags_identified.join(", ") || "None"}
          </p>
          {submission.evaluation.missed_red_flags.length > 0 && (
            <p className="text-rose-700">
              <span className="font-semibold">Missed Red Flags:</span>{" "}
              {submission.evaluation.missed_red_flags.join(", ")}
            </p>
          )}
        </div>

        <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-3 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            History, Exam &amp; Management
          </p>
          <p className="line-clamp-2">
            <span className="font-medium text-zinc-700">History:</span>{" "}
            {submission.history_findings || "—"}
          </p>
          <p className="line-clamp-2">
            <span className="font-medium text-zinc-700">Exam:</span>{" "}
            {submission.exam_findings || "—"}
          </p>
          <p className="line-clamp-2">
            <span className="font-medium text-zinc-700">Management:</span>{" "}
            {submission.management_plan || "—"}
          </p>
          <p className="line-clamp-2">
            <span className="font-medium text-zinc-700">AETCOM Notes:</span>{" "}
            {submission.aetcom_notes || "—"}
          </p>
        </div>
      </div>

      {/* Rubric Breakdown */}
      {Object.keys(submission.evaluation.rubric_breakdown || {}).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(submission.evaluation.rubric_breakdown).map(
            ([key, val]) => (
              <span
                key={key}
                className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700 tabular-nums"
              >
                {RUBRIC_CRITERION_LABELS[key] || key}:{" "}
                <span className="font-mono font-semibold">
                  {Number(val).toFixed(0)}%
                </span>
              </span>
            )
          )}
        </div>
      )}

      {/* Faculty Override Form */}
      <form
        onSubmit={handleSubmit((vals) => overrideMutation.mutate(vals))}
        className="rounded-md border border-zinc-200 bg-zinc-50/50 p-3 space-y-3"
        noValidate
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-zinc-900">
            Faculty Sign-Off / Score Override
          </p>
          {submission.reviewed_by && (
            <span className="text-[11px] text-zinc-500">
              Last signed by {submission.reviewed_by}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-700">
              Faculty Verdict
            </label>
            <Select {...register("faculty_verdict")}>
              <option value="COMPETENT">COMPETENT</option>
              <option value="NEEDS_REMEDIATION">NEEDS_REMEDIATION</option>
              <option value="NOT_COMPETENT">NOT_COMPETENT</option>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-700">
              Override Score (0–100)
            </label>
            <Input
              type="number"
              step="0.5"
              {...register("faculty_score", { valueAsNumber: true })}
            />
            {errors.faculty_score && (
              <p className="text-[11px] text-rose-600">
                {errors.faculty_score.message}
              </p>
            )}
          </div>

          <div className="flex items-end">
            <Button
              type="submit"
              size="sm"
              className="w-full"
              disabled={overrideMutation.isPending}
            >
              {overrideMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              Sign Off &amp; Override
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-zinc-700">
            Faculty Feedback / Audit Notes
          </label>
          <Textarea
            className="min-h-[60px]"
            placeholder="Document bedside clinical feedback and rationale for score adjustment..."
            {...register("faculty_notes")}
          />
          {errors.faculty_notes && (
            <p className="text-[11px] text-rose-600">
              {errors.faculty_notes.message}
            </p>
          )}
        </div>

        {serverErr && <p className="text-[11px] text-rose-600">{serverErr}</p>}
        {serverMsg && (
          <p className="text-[11px] text-emerald-700">{serverMsg}</p>
        )}
      </form>
    </div>
  );
}

function StudentDetailDrawer({
  studentId,
  onClose,
}: {
  studentId: string | number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<
    "marks" | "attendance" | "submissions"
  >("marks");
  const [marksMessage, setMarksMessage] = useState<string | null>(null);
  const [marksError, setMarksError] = useState<string | null>(null);
  const [attendanceMessage, setAttendanceMessage] = useState<string | null>(
    null
  );
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["admin", "student", studentId],
    queryFn: () => api.admin.getStudentDetail(studentId),
  });

  const authQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.auth.me(),
  });

  const marksForm = useForm<ExamMarkFormValues>({
    resolver: zodResolver(ExamMarkFormSchema),
    defaultValues: {
      subject_code: "medicine",
      subject_name: "General Medicine",
      exam_type: "INTERNAL",
      theory_obtained: 58,
      theory_max: 100,
      practical_obtained: 62,
      practical_max: 100,
    },
  });

  const attendanceForm = useForm<AttendanceGateFormValues>({
    resolver: zodResolver(AttendanceGateFormSchema),
    defaultValues: {
      component: "AETCOM",
      subject_name: "ALL",
      attended_sessions: 38,
      total_sessions: 50,
      logbook_verified: true,
    },
  });

  const marksMutation = useMutation({
    mutationFn: (values: ExamMarkFormValues) =>
      api.admin.upsertMarks(studentId, values),
    onSuccess: (res) => {
      setMarksError(null);
      setMarksMessage(
        `Saved ${res.subject_name} (${res.exam_type}) — ${res.passed ? "PASS" : "FAIL"} (${res.combined_percent.toFixed(1)}%)`
      );
      void queryClient.invalidateQueries({
        queryKey: ["admin", "student", studentId],
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (err) => {
      setMarksMessage(null);
      setMarksError(
        err instanceof ApiError ? err.detail : "Failed to save exam marks."
      );
    },
  });

  const attendanceMutation = useMutation({
    mutationFn: (values: AttendanceGateFormValues) =>
      api.admin.upsertAttendance(studentId, values),
    onSuccess: (res) => {
      setAttendanceError(null);
      setAttendanceMessage(
        `Updated ${res.component}: ${res.percentage.toFixed(1)}% (${res.status})`
      );
      void queryClient.invalidateQueries({
        queryKey: ["admin", "student", studentId],
      });
      void queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (err) => {
      setAttendanceMessage(null);
      setAttendanceError(
        err instanceof ApiError ? err.detail : "Failed to update attendance."
      );
    },
  });

  // Live NMC 50%/40% exam pass preview
  const tObt = marksForm.watch("theory_obtained") || 0;
  const tMax = marksForm.watch("theory_max") || 100;
  const pObt = marksForm.watch("practical_obtained") || 0;
  const pMax = marksForm.watch("practical_max") || 0;
  const theoryPct = tMax > 0 ? (tObt / tMax) * 100 : 0;
  const practicalPct = pMax > 0 ? (pObt / pMax) * 100 : 100;
  const combinedPct =
    tMax + pMax > 0 ? ((tObt + pObt) / (tMax + pMax)) * 100 : 0;
  const previewPasses =
    combinedPct >= 50 &&
    theoryPct >= 40 &&
    (pMax === 0 || practicalPct >= 40);

  const detail = detailQuery.data;

  return (
    <DialogContent size="drawer" onClose={onClose}>
      <DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <DialogTitle>
              {detail?.student.full_name || "Loading student record..."}
            </DialogTitle>
            <DialogDescription>
              {detail?.student.roll_number || "No Roll No."} •{" "}
              {detail?.student.email} •{" "}
              {detail?.student.phase || "Phase III"}
            </DialogDescription>
          </div>
          {detail && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={statusBadgeVariant(detail.eligibility_summary.status)}
              >
                {detail.eligibility_summary.status}
              </Badge>
              {detail.eligibility_summary.aetcom_blocked && (
                <Badge variant="danger">AETCOM BLOCKED</Badge>
              )}
              <PreDetentionNoticeButton
                student={{
                  full_name: detail.student.full_name,
                  email: detail.student.email,
                  roll_number: detail.student.roll_number,
                  phase: detail.student.phase,
                  attendance_status: detail.eligibility_summary.status,
                  alerts: detail.eligibility_summary.detention_alerts,
                }}
                attendanceRecords={detail.attendance}
                eligibilitySummary={detail.eligibility_summary}
                issuedBy={authQuery.data?.full_name || "Academic Dean / HOD"}
                label="Pre-Detention PDF"
              />
            </div>
          )}
        </div>
      </DialogHeader>

      {detailQuery.isLoading || !detail ? (
        <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Decrypting student academic &amp; clinical dossier...
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {detail.eligibility_summary.summary_note && (
            <div
              className={`border-b px-6 py-2.5 text-xs ${
                detail.eligibility_summary.overall_eligible
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  : "border-rose-200 bg-rose-50/70 text-rose-800"
              }`}
            >
              <span className="font-semibold">NMC Eligibility Gate:</span>{" "}
              {detail.eligibility_summary.summary_note}
            </div>
          )}

          {/* Tab Strip */}
          <div className="flex gap-1 border-b border-zinc-200 bg-zinc-50 px-6 py-2">
            <Button
              size="sm"
              variant={activeTab === "marks" ? "default" : "ghost"}
              onClick={() => setActiveTab("marks")}
            >
              Exam Marks ({detail.exam_marks.length})
            </Button>
            <Button
              size="sm"
              variant={activeTab === "attendance" ? "default" : "ghost"}
              onClick={() => setActiveTab("attendance")}
            >
              Attendance &amp; AETCOM ({detail.attendance.length})
            </Button>
            <Button
              size="sm"
              variant={activeTab === "submissions" ? "default" : "ghost"}
              onClick={() => setActiveTab("submissions")}
            >
              Decrypted Cases ({detail.submissions.length})
            </Button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            {activeTab === "marks" && (
              <>
                <Card>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Subject</TableHead>
                        <TableHead>Exam</TableHead>
                        <TableHead>Theory</TableHead>
                        <TableHead>Practical</TableHead>
                        <TableHead>Combined</TableHead>
                        <TableHead>NMC 50%/40%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.exam_marks.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="py-6 text-center text-zinc-400"
                          >
                            No exam marks recorded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        detail.exam_marks.map((mark, idx) => (
                          <TableRow key={String(mark.id ?? idx)}>
                            <TableCell className="font-medium">
                              {mark.subject_name}
                            </TableCell>
                            <TableCell className="font-mono text-[11px]">
                              {mark.exam_type}
                            </TableCell>
                            <TableCell className="font-mono tabular-nums">
                              {mark.theory_obtained}/{mark.theory_max} (
                              {mark.theory_percent.toFixed(0)}%)
                            </TableCell>
                            <TableCell className="font-mono tabular-nums">
                              {mark.practical_obtained}/{mark.practical_max} (
                              {mark.practical_percent.toFixed(0)}%)
                            </TableCell>
                            <TableCell className="font-mono font-semibold tabular-nums">
                              {mark.combined_percent.toFixed(1)}%
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={mark.passed ? "success" : "danger"}
                              >
                                {mark.nmc_rule_status ||
                                  (mark.passed ? "PASS" : "FAIL")}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-zinc-950">
                          Record / Update Exam Marks
                        </h4>
                        <p className="text-[11px] text-zinc-500">
                          Enforces NMC 50% combined AND ≥40% in theory &amp; practical separately
                        </p>
                      </div>
                      <Badge variant={previewPasses ? "success" : "danger"}>
                        Preview: {combinedPct.toFixed(1)}% (T{" "}
                        {theoryPct.toFixed(0)}% / P {practicalPct.toFixed(0)}%) —{" "}
                        {previewPasses ? "PASS" : "FAIL"}
                      </Badge>
                    </div>

                    <form
                      onSubmit={marksForm.handleSubmit((vals) =>
                        marksMutation.mutate(vals)
                      )}
                      className="space-y-3 text-xs"
                      noValidate
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Branch / Subject Code
                          </label>
                          <Select {...marksForm.register("subject_code")}>
                            <option value="medicine">medicine</option>
                            <option value="obgyn">obgyn</option>
                            <option value="paediatrics">paediatrics</option>
                            <option value="neurosurgery">neurosurgery</option>
                            <option value="ent">ent</option>
                            <option value="ophthalmology">ophthalmology</option>
                            <option value="orthopaedics">orthopaedics</option>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Subject Name
                          </label>
                          <Input {...marksForm.register("subject_name")} />
                          {marksForm.formState.errors.subject_name && (
                            <p className="text-[11px] text-rose-600">
                              {marksForm.formState.errors.subject_name.message}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Exam Type
                          </label>
                          <Select {...marksForm.register("exam_type")}>
                            <option value="INTERNAL">INTERNAL</option>
                            <option value="UNIVERSITY">UNIVERSITY</option>
                            <option value="NEXT_STEP1">NEXT_STEP1</option>
                            <option value="NEXT_MOCK">NEXT_MOCK</option>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Theory Obtained
                          </label>
                          <Input
                            type="number"
                            step="0.5"
                            {...marksForm.register("theory_obtained", {
                              valueAsNumber: true,
                            })}
                          />
                          {marksForm.formState.errors.theory_obtained && (
                            <p className="text-[11px] text-rose-600">
                              {
                                marksForm.formState.errors.theory_obtained
                                  .message
                              }
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Theory Max
                          </label>
                          <Input
                            type="number"
                            step="1"
                            {...marksForm.register("theory_max", {
                              valueAsNumber: true,
                            })}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Practical Obtained
                          </label>
                          <Input
                            type="number"
                            step="0.5"
                            {...marksForm.register("practical_obtained", {
                              valueAsNumber: true,
                            })}
                          />
                          {marksForm.formState.errors.practical_obtained && (
                            <p className="text-[11px] text-rose-600">
                              {
                                marksForm.formState.errors.practical_obtained
                                  .message
                              }
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Practical Max
                          </label>
                          <Input
                            type="number"
                            step="1"
                            {...marksForm.register("practical_max", {
                              valueAsNumber: true,
                            })}
                          />
                        </div>
                      </div>

                      {marksError && (
                        <p className="text-[11px] text-rose-600">{marksError}</p>
                      )}
                      {marksMessage && (
                        <p className="text-[11px] text-emerald-700">
                          {marksMessage}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={marksMutation.isPending}
                        >
                          {marksMutation.isPending && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Evaluate &amp; Save Marks
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </>
            )}

            {activeTab === "attendance" && (
              <>
                <Card>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>CBME Component</TableHead>
                        <TableHead>Sessions</TableHead>
                        <TableHead>Attendance %</TableHead>
                        <TableHead>Required</TableHead>
                        <TableHead>Logbook</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.attendance.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="py-6 text-center text-zinc-400"
                          >
                            No attendance records logged yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        detail.attendance.map((rec, idx) => (
                          <TableRow key={String(rec.id ?? idx)}>
                            <TableCell className="font-medium">
                              <span>{rec.component}</span>
                              {rec.is_gatekeeper && (
                                <Badge variant="danger" className="ml-2">
                                  Gatekeeper
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="font-mono tabular-nums">
                              {rec.attended_sessions}/{rec.total_sessions}
                            </TableCell>
                            <TableCell className="font-mono font-semibold tabular-nums">
                              {formatPercent(rec.percentage)}
                            </TableCell>
                            <TableCell className="font-mono tabular-nums">
                              {rec.required_percentage}%
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  rec.logbook_verified ? "success" : "warning"
                                }
                              >
                                {rec.logbook_verified ? "Verified" : "Pending"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={statusBadgeVariant(rec.status)}>
                                {rec.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <h4 className="mb-1 text-sm font-semibold text-zinc-950">
                      Update NMC Attendance Gate
                    </h4>
                    <p className="mb-3 text-[11px] text-zinc-500">
                      &lt;60% triggers DETAINED + Mandatory Parent Notice; 60%–74.9% triggers REMEDIAL_REQUIRED; AETCOM &lt;75% blocks ALL phase exams.
                    </p>

                    <form
                      onSubmit={attendanceForm.handleSubmit((vals) =>
                        attendanceMutation.mutate(vals)
                      )}
                      className="space-y-3 text-xs"
                      noValidate
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div className="space-y-1 sm:col-span-2">
                          <label className="font-medium text-zinc-700">
                            CBME Component
                          </label>
                          <Select {...attendanceForm.register("component")}>
                            {NMC_ATTENDANCE_GATES.map((gate) => (
                              <option
                                key={gate.component}
                                value={gate.component}
                              >
                                {gate.label} (≥{gate.required}%)
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Attended Sessions
                          </label>
                          <Input
                            type="number"
                            {...attendanceForm.register("attended_sessions", {
                              valueAsNumber: true,
                            })}
                          />
                          {attendanceForm.formState.errors
                            .attended_sessions && (
                            <p className="text-[11px] text-rose-600">
                              {
                                attendanceForm.formState.errors
                                  .attended_sessions.message
                              }
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="font-medium text-zinc-700">
                            Total Sessions
                          </label>
                          <Input
                            type="number"
                            {...attendanceForm.register("total_sessions", {
                              valueAsNumber: true,
                            })}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-zinc-300 accent-zinc-950"
                            {...attendanceForm.register("logbook_verified")}
                          />
                          Logbook Verified by Faculty (required for Electives/FAP)
                        </label>

                        <Button
                          type="submit"
                          size="sm"
                          disabled={attendanceMutation.isPending}
                        >
                          {attendanceMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ClipboardCheck className="h-3.5 w-3.5" />
                          )}
                          Update Attendance Gate
                        </Button>
                      </div>

                      {attendanceError && (
                        <p className="text-[11px] text-rose-600">
                          {attendanceError}
                        </p>
                      )}
                      {attendanceMessage && (
                        <p className="text-[11px] text-emerald-700">
                          {attendanceMessage}
                        </p>
                      )}
                    </form>
                  </CardContent>
                </Card>
              </>
            )}

            {activeTab === "submissions" && (
              <div className="space-y-4">
                {detail.submissions.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-xs text-zinc-500">
                      This student has not submitted any clinical case evaluations yet.
                    </CardContent>
                  </Card>
                ) : (
                  detail.submissions.map((sub) => (
                    <SubmissionOverridePanel
                      key={String(sub.id)}
                      submission={sub}
                      studentId={studentId}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </DialogContent>
  );
}

export function StudentsPage() {
  const searchParams = useSearch({ from: "/_admin/students" });
  const navigate = useNavigate({ from: "/students" });

  const [sorting, setSorting] = useState<SortingState>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<
    string | number | null
  >(null);

  const studentsQuery = useQuery({
    queryKey: ["admin", "students"],
    queryFn: () => api.admin.getStudents(),
  });

  const phaseFilter = searchParams.phase || "";
  const statusFilter = searchParams.status || "";
  const searchQuery = searchParams.search || "";

  const allStudents = studentsQuery.data || [];

  const uniquePhases = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStudents) {
      if (s.phase) set.add(s.phase);
    }
    return Array.from(set).sort();
  }, [allStudents]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStudents.filter((s) => {
      if (phaseFilter && (s.phase || "") !== phaseFilter) {
        return false;
      }
      if (statusFilter) {
        if (statusFilter === "AETCOM_BLOCKED") {
          if (s.aetcom_gate_passed) return false;
        } else if (s.attendance_status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.roll_number || "").toLowerCase().includes(q)
      );
    });
  }, [allStudents, phaseFilter, statusFilter, searchQuery]);

  function updateSearchParam(
    patch: Partial<{ phase?: string; status?: string; search?: string }>
  ) {
    void navigate({
      search: (prev) => ({
        phase: patch.phase !== undefined ? patch.phase || undefined : prev.phase,
        status:
          patch.status !== undefined ? patch.status || undefined : prev.status,
        search:
          patch.search !== undefined ? patch.search || undefined : prev.search,
      }),
      replace: true,
    });
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor("full_name", {
        header: "Student",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="font-medium text-zinc-950">{row.full_name}</p>
              <p className="font-mono text-[11px] text-zinc-500">
                {row.roll_number || "—"} • {row.email}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor("phase", {
        header: "Phase",
        cell: (info) => (
          <span className="text-xs text-zinc-700">
            {info.getValue() || "Phase III"}
          </span>
        ),
      }),
      columnHelper.accessor("submission_count", {
        header: "Cases",
        cell: (info) => (
          <span className="font-mono tabular-nums">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor("avg_diagnostic_score", {
        header: "Avg Score",
        cell: (info) => (
          <span className="font-mono font-semibold tabular-nums">
            {formatScore(info.getValue())}
          </span>
        ),
      }),
      columnHelper.accessor("exam_pass_rate", {
        header: "NExT Ready",
        cell: (info) => (
          <span className="font-mono tabular-nums">
            {formatScore(info.getValue())}
          </span>
        ),
      }),
      columnHelper.accessor("aetcom_gate_passed", {
        header: "AETCOM Gate",
        cell: (info) =>
          info.getValue() ? (
            <Badge variant="success">
              <UserCheck className="h-3 w-3" />
              Passed
            </Badge>
          ) : (
            <Badge variant="danger">
              <ShieldAlert className="h-3 w-3" />
              Blocked
            </Badge>
          ),
      }),
      columnHelper.accessor("attendance_status", {
        header: "Eligibility",
        cell: (info) => (
          <Badge variant={statusBadgeVariant(info.getValue())}>
            {info.getValue()}
          </Badge>
        ),
      }),
      columnHelper.accessor("risk_level", {
        header: "Risk",
        cell: (info) => (
          <Badge variant={statusBadgeVariant(info.getValue())}>
            {info.getValue()}
          </Badge>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: filteredStudents,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 12 },
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Student Roster &amp; NMC Eligibility Governance
          </h1>
          <p className="text-xs text-zinc-500">
            Click any student row to record 50%/40% exam marks, enforce 75%/80% AETCOM &amp; FAP gates, sign off decrypted cases, or issue Pre-Detention PDF notices
          </p>
        </div>
        {(phaseFilter || statusFilter || searchQuery) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void navigate({ search: {}, replace: true })
            }
          >
            Clear URL Filters
          </Button>
        )}
      </div>

      {/* URL-Synced Filter Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                updateSearchParam({ search: e.target.value });
                table.setPageIndex(0);
              }}
              placeholder="Search name, roll number, or institutional email..."
              className="pl-9"
            />
          </div>

          <Select
            value={phaseFilter}
            onChange={(e) => {
              updateSearchParam({ phase: e.target.value });
              table.setPageIndex(0);
            }}
          >
            <option value="">All MBBS Phases</option>
            {uniquePhases.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => {
              updateSearchParam({ status: e.target.value });
              table.setPageIndex(0);
            }}
          >
            <option value="">All Eligibility Statuses</option>
            <option value="ELIGIBLE">ELIGIBLE</option>
            <option value="REMEDIAL_REQUIRED">REMEDIAL_REQUIRED</option>
            <option value="DETAINED">DETAINED (&lt;60%)</option>
            <option value="AETCOM_BLOCKED">AETCOM Gate Blocked</option>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id}>
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 hover:text-zinc-950 cursor-pointer"
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                      <ArrowUpDown className="h-3 w-3 text-zinc-400" />
                    </button>
                  </TableHead>
                ))}
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {studentsQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-zinc-500">
                  Loading student roster...
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-zinc-500">
                  No students match the selected URL filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={() => setSelectedStudentId(row.original.id)}
                  className="cursor-pointer"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      {(row.original.attendance_status === "DETAINED" ||
                        !row.original.aetcom_gate_passed) && (
                        <PreDetentionNoticeButton
                          student={row.original}
                          label="PDF"
                        />
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedStudentId(row.original.id)}
                      >
                        Manage
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
          <span>
            Showing {table.getRowModel().rows.length} of{" "}
            {filteredStudents.length} students
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="font-mono text-[11px] tabular-nums">
              Page {table.getState().pagination.pageIndex + 1} /{" "}
              {Math.max(table.getPageCount(), 1)}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <Dialog
        open={selectedStudentId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedStudentId(null);
        }}
      >
        {selectedStudentId !== null && (
          <StudentDetailDrawer
            studentId={selectedStudentId}
            onClose={() => setSelectedStudentId(null)}
          />
        )}
      </Dialog>
    </div>
  );
}
