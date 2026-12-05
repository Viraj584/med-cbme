import { useState } from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import { FileDown, FileWarning, Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type {
  AdminDashboardResponse,
  AttendanceRecord,
  EligibilitySummary,
  StudentPerformanceRow,
} from "@/lib/types";

const pdfStyles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 9.5,
    fontFamily: "Helvetica",
    color: "#18181b",
    backgroundColor: "#ffffff",
  },
  headerBar: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#09090b",
    paddingBottom: 10,
    marginBottom: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  title: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#09090b",
  },
  subtitle: {
    fontSize: 8.5,
    color: "#52525b",
    marginTop: 2,
  },
  metaRight: {
    textAlign: "right",
    fontSize: 8,
    color: "#52525b",
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#09090b",
    marginTop: 12,
    marginBottom: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: "#e4e4e7",
    paddingBottom: 3,
    textTransform: "uppercase",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  kpiBox: {
    flex: 1,
    borderWidth: 0.75,
    borderColor: "#d4d4d8",
    borderRadius: 4,
    padding: 8,
    backgroundColor: "#fafafa",
  },
  kpiLabel: {
    fontSize: 7.5,
    color: "#71717a",
    textTransform: "uppercase",
  },
  kpiValue: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: "#09090b",
    marginTop: 2,
  },
  table: {
    borderWidth: 0.75,
    borderColor: "#d4d4d8",
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f4f4f5",
    borderBottomWidth: 0.75,
    borderBottomColor: "#d4d4d8",
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e4e4e7",
    paddingVertical: 4.5,
    paddingHorizontal: 6,
    fontSize: 8.5,
  },
  colWide: { flex: 2.2 },
  colMed: { flex: 1.3 },
  colSmall: { flex: 0.9, textAlign: "right" },
  noticeBanner: {
    borderWidth: 1,
    borderColor: "#be123c",
    backgroundColor: "#fff1f2",
    padding: 10,
    borderRadius: 4,
    marginBottom: 12,
  },
  noticeHeading: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: "#9f1239",
    marginBottom: 4,
  },
  noticeBody: {
    fontSize: 9,
    color: "#881337",
    lineHeight: 1.4,
  },
  paragraph: {
    fontSize: 9.2,
    lineHeight: 1.45,
    color: "#27272a",
    marginBottom: 8,
  },
  bulletItem: {
    fontSize: 8.8,
    lineHeight: 1.4,
    color: "#27272a",
    marginBottom: 3,
    paddingLeft: 8,
  },
  signatureRow: {
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.5,
    borderTopColor: "#e4e4e7",
    paddingTop: 14,
  },
  signatureBlock: {
    width: "42%",
  },
  signatureLine: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#52525b",
    height: 26,
    marginBottom: 4,
  },
  footer: {
    position: "absolute",
    bottom: 22,
    left: 36,
    right: 36,
    borderTopWidth: 0.5,
    borderTopColor: "#e4e4e7",
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: "#71717a",
  },
});

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface CohortAuditDocProps {
  dashboard: AdminDashboardResponse;
  students: StudentPerformanceRow[];
  generatedBy: string;
  generatedAt: string;
}

function NmcCohortAuditDocument({
  dashboard,
  students,
  generatedBy,
  generatedAt,
}: CohortAuditDocProps) {
  const detainedOrBlocked = students.filter(
    (s) => s.attendance_status !== "ELIGIBLE" || !s.aetcom_gate_passed
  );

  return (
    <Document>
      <Page size="A4" style={pdfStyles.page}>
        <View style={pdfStyles.headerBar}>
          <View>
            <Text style={pdfStyles.title}>
              NMC CBME Institutional Cohort Audit Report
            </Text>
            <Text style={pdfStyles.subtitle}>
              Competency-Based Medical Education (2024–2026) &amp; NExT Readiness Governance
            </Text>
          </View>
          <View style={pdfStyles.metaRight}>
            <Text>Generated: {generatedAt}</Text>
            <Text>Officer: {generatedBy}</Text>
          </View>
        </View>

        <Text style={pdfStyles.sectionTitle}>1. Cohort Executive KPIs</Text>
        <View style={pdfStyles.kpiRow}>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Total Students</Text>
            <Text style={pdfStyles.kpiValue}>{dashboard.kpis.total_students}</Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Competent Rate</Text>
            <Text style={pdfStyles.kpiValue}>
              {dashboard.kpis.competent_rate.toFixed(1)}%
            </Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Avg Diagnostic</Text>
            <Text style={pdfStyles.kpiValue}>
              {dashboard.kpis.avg_diagnostic_score.toFixed(1)}
            </Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Detention Alerts</Text>
            <Text style={pdfStyles.kpiValue}>{dashboard.kpis.detention_alerts}</Text>
          </View>
        </View>

        <Text style={pdfStyles.sectionTitle}>
          2. 7-Branch Diagnostic Competency Summary
        </Text>
        <View style={pdfStyles.table}>
          <View style={pdfStyles.tableHeader}>
            <Text style={pdfStyles.colWide}>Clinical Branch</Text>
            <Text style={pdfStyles.colSmall}>Submissions</Text>
            <Text style={pdfStyles.colSmall}>Avg Score</Text>
            <Text style={pdfStyles.colSmall}>Competent %</Text>
          </View>
          {dashboard.branch_performance.map((b) => (
            <View key={b.branch_code} style={pdfStyles.tableRow}>
              <Text style={pdfStyles.colWide}>{b.branch_name}</Text>
              <Text style={pdfStyles.colSmall}>{b.submission_count}</Text>
              <Text style={pdfStyles.colSmall}>{b.avg_score.toFixed(1)}</Text>
              <Text style={pdfStyles.colSmall}>{b.competent_rate.toFixed(1)}%</Text>
            </View>
          ))}
        </View>

        <Text style={pdfStyles.sectionTitle}>
          3. Hybrid ML Evaluator &amp; Rubric Governance
        </Text>
        <View style={pdfStyles.kpiRow}>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Model Version</Text>
            <Text style={pdfStyles.kpiValue}>
              {dashboard.ml_status.model_version || "v1"}
            </Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>MAE</Text>
            <Text style={pdfStyles.kpiValue}>{dashboard.ml_status.mae.toFixed(2)}</Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Accuracy</Text>
            <Text style={pdfStyles.kpiValue}>
              {(dashboard.ml_status.accuracy * 100).toFixed(1)}%
            </Text>
          </View>
          <View style={pdfStyles.kpiBox}>
            <Text style={pdfStyles.kpiLabel}>Training Samples</Text>
            <Text style={pdfStyles.kpiValue}>{dashboard.ml_status.sample_count}</Text>
          </View>
        </View>

        <Text style={pdfStyles.sectionTitle}>
          4. NMC Gatekeeper &amp; Detention Roster ({detainedOrBlocked.length})
        </Text>
        <View style={pdfStyles.table}>
          <View style={pdfStyles.tableHeader}>
            <Text style={pdfStyles.colWide}>Student / Roll No.</Text>
            <Text style={pdfStyles.colMed}>Phase</Text>
            <Text style={pdfStyles.colMed}>Attendance</Text>
            <Text style={pdfStyles.colMed}>AETCOM Gate</Text>
          </View>
          {detainedOrBlocked.slice(0, 14).map((s) => (
            <View key={String(s.id)} style={pdfStyles.tableRow}>
              <Text style={pdfStyles.colWide}>
                {s.full_name} ({s.roll_number || s.email})
              </Text>
              <Text style={pdfStyles.colMed}>{s.phase || "Phase III"}</Text>
              <Text style={pdfStyles.colMed}>{s.attendance_status}</Text>
              <Text style={pdfStyles.colMed}>
                {s.aetcom_gate_passed ? "PASSED" : "BLOCKED"}
              </Text>
            </View>
          ))}
          {detainedOrBlocked.length === 0 && (
            <View style={pdfStyles.tableRow}>
              <Text style={pdfStyles.colWide}>
                No students currently flagged for detention or AETCOM block.
              </Text>
            </View>
          )}
        </View>

        <View style={pdfStyles.footer}>
          <Text>MedCBME Institutional Control Plane • Official Audit Record</Text>
          <Text>NMC Rules: 50%/40% Exam Pass • 75%/80% Attendance • AETCOM Gatekeeper</Text>
        </View>
      </Page>
    </Document>
  );
}

interface PreDetentionDocProps {
  student: {
    full_name: string;
    email: string;
    roll_number?: string | null;
    phase?: string | null;
    attendance_status?: string;
    aetcom_percent?: number | null;
    alerts?: string[];
  };
  attendanceRecords?: AttendanceRecord[];
  eligibilitySummary?: EligibilitySummary;
  issuedBy: string;
  issuedAt: string;
}

function PreDetentionNoticeDocument({
  student,
  attendanceRecords = [],
  eligibilitySummary,
  issuedBy,
  issuedAt,
}: PreDetentionDocProps) {
  const flaggedRecords = attendanceRecords.filter(
    (r) =>
      r.status !== "ELIGIBLE" ||
      r.percentage < r.required_percentage ||
      r.percentage < 60
  );

  const aetcomShortfall =
    eligibilitySummary?.aetcom_blocked ||
    (student.aetcom_percent !== null &&
      student.aetcom_percent !== undefined &&
      student.aetcom_percent < 75);

  return (
    <Document>
      <Page size="A4" style={pdfStyles.page}>
        <View style={pdfStyles.headerBar}>
          <View>
            <Text style={pdfStyles.title}>
              MANDATORY NMC PRE-DETENTION &amp; GUARDIAN NOTICE
            </Text>
            <Text style={pdfStyles.subtitle}>
              Office of the Academic Dean • NMC CBME Regulations (2024–2026)
            </Text>
          </View>
          <View style={pdfStyles.metaRight}>
            <Text>Notice Date: {issuedAt}</Text>
            <Text>Ref: NMC/CBME/DET/{student.roll_number || "UG"}</Text>
          </View>
        </View>

        <View style={pdfStyles.noticeBanner}>
          <Text style={pdfStyles.noticeHeading}>
            STATUTORY ELIGIBILITY WARNING — EXAMINATION BAR / REMEDIAL ACTION
          </Text>
          <Text style={pdfStyles.noticeBody}>
            Pursuant to National Medical Commission (NMC) Competency-Based Medical
            Education guidelines, minimum attendance thresholds are 75% for Theory,
            Foundation, Electives, and AETCOM (strict phase-wide gatekeeper), and
            80% for Clinical/Practical postings and Family Adoption Programme (FAP).
            Attendance below 60% mandates detention and formal parent/guardian notice.
          </Text>
        </View>

        <Text style={pdfStyles.sectionTitle}>Student Identification</Text>
        <View style={pdfStyles.table}>
          <View style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colMed}>Full Name</Text>
            <Text style={pdfStyles.colWide}>{student.full_name}</Text>
          </View>
          <View style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colMed}>Roll Number / ID</Text>
            <Text style={pdfStyles.colWide}>
              {student.roll_number || "Not Assigned"}
            </Text>
          </View>
          <View style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colMed}>Academic Phase</Text>
            <Text style={pdfStyles.colWide}>{student.phase || "MBBS Phase III"}</Text>
          </View>
          <View style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colMed}>Institutional Email</Text>
            <Text style={pdfStyles.colWide}>{student.email}</Text>
          </View>
          <View style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colMed}>Overall NMC Status</Text>
            <Text style={pdfStyles.colWide}>
              {eligibilitySummary?.status || student.attendance_status || "DETAINED"}
              {aetcomShortfall ? " • AETCOM GATEKEEPER BLOCKED" : ""}
            </Text>
          </View>
        </View>

        <Text style={pdfStyles.sectionTitle}>
          Attendance &amp; AETCOM Shortfall Breakdown
        </Text>
        {flaggedRecords.length > 0 ? (
          <View style={pdfStyles.table}>
            <View style={pdfStyles.tableHeader}>
              <Text style={pdfStyles.colWide}>CBME Component</Text>
              <Text style={pdfStyles.colSmall}>Attended</Text>
              <Text style={pdfStyles.colSmall}>Required</Text>
              <Text style={pdfStyles.colMed}>Status</Text>
            </View>
            {flaggedRecords.map((rec, idx) => (
              <View key={`${rec.component}-${idx}`} style={pdfStyles.tableRow}>
                <Text style={pdfStyles.colWide}>
                  {rec.component}
                  {rec.is_gatekeeper ? " (Strict Gatekeeper)" : ""}
                </Text>
                <Text style={pdfStyles.colSmall}>
                  {rec.percentage.toFixed(1)}%
                </Text>
                <Text style={pdfStyles.colSmall}>
                  {rec.required_percentage.toFixed(0)}%
                </Text>
                <Text style={pdfStyles.colMed}>{rec.status}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View>
            {(eligibilitySummary?.detention_alerts || student.alerts || []).map(
              (alert, idx) => (
                <Text key={idx} style={pdfStyles.bulletItem}>
                  • {alert}
                </Text>
              )
            )}
            {aetcomShortfall && (
              <Text style={pdfStyles.bulletItem}>
                • AETCOM module attendance below mandatory 75% threshold (Current:{" "}
                {student.aetcom_percent ?? "<75"}%) — blocks ALL phase university
                examinations.
              </Text>
            )}
          </View>
        )}

        <Text style={pdfStyles.sectionTitle}>Mandatory Directives</Text>
        <Text style={pdfStyles.paragraph}>
          1. The student is directed to report to the Head of Department and Academic
          Counselor within 5 working days with a parent/guardian acknowledgement.
        </Text>
        <Text style={pdfStyles.paragraph}>
          2. Compensatory remedial postings and verified AETCOM/FAP logbook completion
          must be documented prior to supplementary university examination clearance.
        </Text>

        <View style={pdfStyles.signatureRow}>
          <View style={pdfStyles.signatureBlock}>
            <View style={pdfStyles.signatureLine} />
            <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>
              {issuedBy}
            </Text>
            <Text style={{ fontSize: 7.5, color: "#71717a" }}>
              Academic Dean / Head of Department
            </Text>
          </View>
          <View style={pdfStyles.signatureBlock}>
            <View style={pdfStyles.signatureLine} />
            <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>
              Parent / Guardian &amp; Student Signature
            </Text>
            <Text style={{ fontSize: 7.5, color: "#71717a" }}>
              Acknowledgement of NMC Pre-Detention Notice
            </Text>
          </View>
        </View>

        <View style={pdfStyles.footer}>
          <Text>MedCBME Academic Compliance Engine • Official Pre-Detention Notice</Text>
          <Text>Copy to: Student, Parent/Guardian, Controller of Examinations</Text>
        </View>
      </Page>
    </Document>
  );
}

export function NmcCohortAuditReportButton({
  dashboard,
  students,
  generatedBy = "Dean / Faculty Governance",
}: {
  dashboard: AdminDashboardResponse;
  students: StudentPerformanceRow[];
  generatedBy?: string;
}) {
  const [generating, setGenerating] = useState(false);

  async function handleDownload() {
    setGenerating(true);
    try {
      const issuedAt = new Date().toISOString().slice(0, 10);
      const blob = await pdf(
        <NmcCohortAuditDocument
          dashboard={dashboard}
          students={students}
          generatedBy={generatedBy}
          generatedAt={issuedAt}
        />
      ).toBlob();
      triggerBlobDownload(blob, `NMC-CBME-Cohort-Audit-${issuedAt}.pdf`);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <Button
      variant="default"
      size="sm"
      onClick={handleDownload}
      disabled={generating}
    >
      {generating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <FileDown className="h-3.5 w-3.5" />
      )}
      Official NMC Audit Report (PDF)
    </Button>
  );
}

export function PreDetentionNoticeButton({
  student,
  attendanceRecords,
  eligibilitySummary,
  issuedBy = "Academic Dean / HOD",
  variant = "outline",
  size = "sm",
  label = "Pre-Detention PDF",
}: {
  student: {
    full_name: string;
    email: string;
    roll_number?: string | null;
    phase?: string | null;
    attendance_status?: string;
    aetcom_percent?: number | null;
    alerts?: string[];
  };
  attendanceRecords?: AttendanceRecord[];
  eligibilitySummary?: EligibilitySummary;
  issuedBy?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  label?: string;
}) {
  const [generating, setGenerating] = useState(false);

  async function handleDownload() {
    setGenerating(true);
    try {
      const issuedAt = new Date().toISOString().slice(0, 10);
      const blob = await pdf(
        <PreDetentionNoticeDocument
          student={student}
          attendanceRecords={attendanceRecords}
          eligibilitySummary={eligibilitySummary}
          issuedBy={issuedBy}
          issuedAt={issuedAt}
        />
      ).toBlob();
      const safeRoll = (student.roll_number || student.full_name)
        .replace(/[^a-zA-Z0-9-_]/g, "_");
      triggerBlobDownload(
        blob,
        `NMC-Pre-Detention-Notice-${safeRoll}-${issuedAt}.pdf`
      );
    } finally {
      setGenerating(false);
    }
  }

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleDownload}
      disabled={generating}
      className={
        variant === "outline"
          ? "border-rose-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300"
          : undefined
      }
    >
      {generating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <FileWarning className="h-3.5 w-3.5" />
      )}
      {label}
    </Button>
  );
}
