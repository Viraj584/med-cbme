import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BranchPerformanceItem, StudentPerformanceRow } from "@/lib/types";

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  unit?: string;
}

function MonochromeChartTooltip({
  active,
  label,
  payload,
  unit = "%",
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-3 py-2 shadow-sm">
      <p className="mb-1 text-xs font-semibold text-zinc-950">{label}</p>
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name ?? idx}`}
            className="flex items-center justify-between gap-4 text-[11px] text-zinc-600"
          >
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-xs"
                style={{ backgroundColor: entry.color || "#18181b" }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium text-zinc-950 tabular-nums">
              {typeof entry.value === "number" ? `${entry.value.toFixed(1)}${unit}` : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ComplianceChartsProps {
  branchPerformance: BranchPerformanceItem[];
  students: StudentPerformanceRow[];
}

export function ComplianceCharts({
  branchPerformance,
  students,
}: ComplianceChartsProps) {
  const branchData = branchPerformance.map((b) => ({
    branch: b.branch_name.length > 14 ? b.branch_code.toUpperCase() : b.branch_name,
    fullName: b.branch_name,
    avgScore: Number(b.avg_score || 0),
    competentRate: Number(b.competent_rate || 0),
    submissions: b.submission_count,
  }));

  const eligibleCount = students.filter(
    (s) => s.attendance_status === "ELIGIBLE" && s.aetcom_gate_passed
  ).length;
  const remedialCount = students.filter(
    (s) => s.attendance_status === "REMEDIAL_REQUIRED"
  ).length;
  const detainedCount = students.filter(
    (s) => s.attendance_status === "DETAINED"
  ).length;
  const aetcomBlockedCount = students.filter(
    (s) => !s.aetcom_gate_passed
  ).length;
  const fapAlertCount = students.filter((s) =>
    s.alerts.some((a) => a.toUpperCase().includes("FAP"))
  ).length;

  const total = Math.max(students.length, 1);

  const complianceData = [
    {
      bucket: "NMC Eligible",
      students: eligibleCount,
      share: Number(((eligibleCount / total) * 100).toFixed(1)),
      fill: "#059669",
    },
    {
      bucket: "Remedial (60–74%)",
      students: remedialCount,
      share: Number(((remedialCount / total) * 100).toFixed(1)),
      fill: "#d97706",
    },
    {
      bucket: "Detained (<60%)",
      students: detainedCount,
      share: Number(((detainedCount / total) * 100).toFixed(1)),
      fill: "#e11d48",
    },
    {
      bucket: "AETCOM Gate Fail",
      students: aetcomBlockedCount,
      share: Number(((aetcomBlockedCount / total) * 100).toFixed(1)),
      fill: "#be123c",
    },
    {
      bucket: "FAP Shortfall",
      students: fapAlertCount,
      share: Number(((fapAlertCount / total) * 100).toFixed(1)),
      fill: "#71717a",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>7-Branch Diagnostic Competency</CardTitle>
          <CardDescription>
            Mean diagnostic score vs. competent verdict rate across NMC clinical branches
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72 pt-4">
          {branchData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              No branch evaluation telemetry available yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={branchData}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                <XAxis
                  dataKey="branch"
                  tick={{ fontSize: 11, fill: "#52525b" }}
                  axisLine={{ stroke: "#e4e4e7" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#52525b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<MonochromeChartTooltip unit="%" />} />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                />
                <ReferenceLine
                  y={50}
                  stroke="#a1a1aa"
                  strokeDasharray="4 4"
                  label={{
                    value: "50% Pass",
                    position: "insideTopRight",
                    fill: "#71717a",
                    fontSize: 10,
                  }}
                />
                <Bar
                  dataKey="avgScore"
                  name="Avg Diagnostic Score"
                  fill="#18181b"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  dataKey="competentRate"
                  name="Competent Rate"
                  fill="#059669"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AETCOM, FAP &amp; Attendance Gate Compliance</CardTitle>
          <CardDescription>
            Cohort distribution against NMC 75% (Theory/AETCOM) &amp; 80% (Clinical/FAP) gates
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72 pt-4">
          {students.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              No student compliance records loaded.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={complianceData}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 10, fill: "#52525b" }}
                  axisLine={{ stroke: "#e4e4e7" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#52525b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<MonochromeChartTooltip unit=" students" />} />
                <Bar
                  dataKey="students"
                  name="Students"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={38}
                >
                  {complianceData.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
