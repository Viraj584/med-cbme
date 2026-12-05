import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BrainCircuit,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { ComplianceCharts } from "@/components/charts/ComplianceCharts";
import {
  NmcCohortAuditReportButton,
  PreDetentionNoticeButton,
} from "@/components/pdf/NmcReportsPdf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { api } from "@/lib/api";
import { formatDateTime, formatPercent, formatScore } from "@/lib/utils";

export function OverviewPage() {
  const queryClient = useQueryClient();

  const authQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.auth.me(),
  });

  const dashboardQuery = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => api.admin.getDashboard(),
  });

  const studentsQuery = useQuery({
    queryKey: ["admin", "students"],
    queryFn: () => api.admin.getStudents(),
  });

  const retrainMutation = useMutation({
    mutationFn: () => api.admin.retrainMl(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
  });

  if (dashboardQuery.isLoading || studentsQuery.isLoading) {
    return (
      <div className="flex h-72 items-center justify-center text-xs text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading NMC CBME cohort telemetry...
      </div>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between py-6">
          <div className="space-y-1">
            <p className="text-sm font-medium text-rose-700">
              Failed to load institutional dashboard
            </p>
            <p className="text-xs text-zinc-500">
              {dashboardQuery.error instanceof Error
                ? dashboardQuery.error.message
                : "Backend API returned an error."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void dashboardQuery.refetch()}
          >
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const dashboard = dashboardQuery.data;
  const students = studentsQuery.data || [];
  const officerName = authQuery.data?.full_name || "Academic Dean / HOD";

  const detentionCandidates = students.filter(
    (s) =>
      s.attendance_status === "DETAINED" ||
      !s.aetcom_gate_passed ||
      s.risk_level === "HIGH"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Institutional Governance Overview
          </h1>
          <p className="text-xs text-zinc-500">
            NMC CBME competency pass gates (50%/40%), AETCOM/FAP attendance compliance &amp; hybrid ML rubric metrics
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NmcCohortAuditReportButton
            dashboard={dashboard}
            students={students}
            generatedBy={officerName}
          />
          <Link to="/students" search={{ status: "DETAINED" }}>
            <Button variant="outline" size="sm">
              Review Detained Cohort
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Total Students</span>
              <Users className="h-3.5 w-3.5 text-zinc-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {dashboard.kpis.total_students}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Competent Rate</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
              {formatPercent(dashboard.kpis.competent_rate)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Avg Diagnostic</span>
              <Activity className="h-3.5 w-3.5 text-zinc-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {formatScore(dashboard.kpis.avg_diagnostic_score)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Total Submissions</span>
              <Award className="h-3.5 w-3.5 text-zinc-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {dashboard.kpis.total_submissions}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>At-Risk / Remedial</span>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-amber-700 tabular-nums">
              {dashboard.kpis.remediation_count}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Detention Alerts</span>
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-rose-700 tabular-nums">
              {dashboard.kpis.detention_alerts}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recharts Analytics */}
      <ComplianceCharts
        branchPerformance={dashboard.branch_performance}
        students={students}
      />

      {/* ML Status + Top Performers + Detention Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-zinc-700" />
                ML Scoring Engine
              </CardTitle>
              <CardDescription>
                Hybrid TF-IDF + GradientBoosting + RandomForest
              </CardDescription>
            </div>
            <Badge
              variant={
                dashboard.ml_status.status === "TRAINED" ? "success" : "warning"
              }
            >
              {dashboard.ml_status.status || "TRAINED"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5">
                <span className="text-zinc-500">Model Version</span>
                <p className="mt-0.5 font-mono font-semibold text-zinc-950">
                  {dashboard.ml_status.model_version || "v1"}
                </p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5">
                <span className="text-zinc-500">Training Samples</span>
                <p className="mt-0.5 font-mono font-semibold text-zinc-950 tabular-nums">
                  {dashboard.ml_status.sample_count}
                </p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5">
                <span className="text-zinc-500">MAE (Score Error)</span>
                <p className="mt-0.5 font-mono font-semibold text-zinc-950 tabular-nums">
                  {dashboard.ml_status.mae.toFixed(2)}
                </p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5">
                <span className="text-zinc-500">Verdict Accuracy / F1</span>
                <p className="mt-0.5 font-mono font-semibold text-zinc-950 tabular-nums">
                  {(dashboard.ml_status.accuracy * 100).toFixed(1)}% /{" "}
                  {dashboard.ml_status.f1_score.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
              <span className="text-[11px] text-zinc-500">
                Trained: {formatDateTime(dashboard.ml_status.trained_at)}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={retrainMutation.isPending}
                onClick={() => retrainMutation.mutate()}
              >
                {retrainMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Retrain Model
              </Button>
            </div>
            {retrainMutation.isSuccess && (
              <p className="text-[11px] text-emerald-700">
                Model retrained and active predictor reloaded cleanly.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Clinical Performers</CardTitle>
            <CardDescription>
              Highest NExT readiness &amp; diagnostic scores with clean attendance
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-zinc-100 p-0">
            {dashboard.top_performers.length === 0 ? (
              <p className="px-5 py-6 text-xs text-zinc-400">
                No top performers ranked yet.
              </p>
            ) : (
              dashboard.top_performers.map((student) => (
                <div
                  key={String(student.id)}
                  className="flex items-center justify-between px-5 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      to="/students"
                      search={{ search: student.full_name }}
                      className="block truncate text-xs font-medium text-zinc-950 hover:underline"
                    >
                      {student.full_name}
                    </Link>
                    <p className="truncate font-mono text-[11px] text-zinc-500">
                      {student.roll_number || student.email} • {student.phase || "Phase III"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="success" className="tabular-nums">
                      NExT {formatScore(student.exam_pass_rate)}
                    </Badge>
                    <span className="font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                      {formatScore(student.avg_diagnostic_score)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Detention &amp; AETCOM Alerts</span>
              <Badge variant="danger">{detentionCandidates.length}</Badge>
            </CardTitle>
            <CardDescription>
              &lt;60% attendance or AETCOM shortfall — mandatory pre-detention notice
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-zinc-100 p-0">
            {detentionCandidates.length === 0 ? (
              <p className="px-5 py-6 text-xs text-zinc-400">
                No students currently flagged for detention or AETCOM block.
              </p>
            ) : (
              detentionCandidates.slice(0, 6).map((student) => (
                <div
                  key={String(student.id)}
                  className="flex items-center justify-between gap-2 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-950">
                      {student.full_name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          student.attendance_status === "DETAINED"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {student.attendance_status}
                      </Badge>
                      {!student.aetcom_gate_passed && (
                        <Badge variant="danger">AETCOM BLOCKED</Badge>
                      )}
                    </div>
                  </div>
                  <PreDetentionNoticeButton
                    student={student}
                    issuedBy={officerName}
                    label="Notice PDF"
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
