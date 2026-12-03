export type UserRole = "STUDENT" | "FACULTY_ADMIN";

export type CompetencyVerdict =
  | "COMPETENT"
  | "NEEDS_REMEDIATION"
  | "NOT_COMPETENT";

export type AttendanceStatus = "ELIGIBLE" | "REMEDIAL_REQUIRED" | "DETAINED";

export type BranchCode =
  | "obgyn"
  | "neurosurgery"
  | "medicine"
  | "paediatrics"
  | "ent"
  | "ophthalmology"
  | "orthopaedics";

export interface UserProfile {
  id: string | number;
  email: string;
  full_name: string;
  role: UserRole;
  roll_number?: string | null;
  phase?: string | null;
  created_at?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  roll_number?: string;
  phase?: string;
  role?: UserRole;
}

export interface BranchSummary {
  code: BranchCode | string;
  name: string;
  short_name?: string;
  description?: string;
  judging_criteria: string[];
  case_count?: number;
  next_paper?: string;
}

export interface ClinicalCaseSummary {
  id: string | number;
  branch_code: BranchCode | string;
  title: string;
  difficulty?: string;
  patient_summary?: string;
  patient_age?: string | number;
  patient_sex?: string;
  chief_complaint?: string;
  competency_code?: string;
  estimated_minutes?: number;
}

export interface ClinicalCaseDetail extends ClinicalCaseSummary {
  vignette: string;
  vitals: Record<string, string | number>;
  branch_criteria: string[];
  history_prompt?: string;
  exam_prompt?: string;
  expected_red_flag_count?: number;
}

export interface SubmissionCreateRequest {
  case_id: string | number;
  primary_diagnosis: string;
  differentials: string[];
  history_findings: string;
  exam_findings: string;
  investigations: string[];
  management_plan: string;
  red_flags_identified: string[];
  aetcom_notes: string;
}

export interface NextDomainSplit {
  problem_solving: number;
  comprehension: number;
  recall: number;
}

export interface EvaluationResult {
  ml_score: number;
  verdict: CompetencyVerdict;
  ml_confidence: number;
  latency_ms: number;
  rubric_breakdown: Record<string, number>;
  missed_red_flags: string[];
  next_domains: NextDomainSplit;
  feedback: string | string[];
  safety_guard_triggered?: boolean;
}

export interface SubmissionSummary {
  id: string | number;
  case_id: string | number;
  case_title?: string;
  branch_code: BranchCode | string;
  branch_name?: string;
  student_id?: string | number;
  student_name?: string;
  primary_diagnosis?: string;
  ml_score?: number;
  verdict?: CompetencyVerdict;
  faculty_verdict?: CompetencyVerdict | null;
  faculty_score?: number | null;
  encrypted?: boolean;
  submitted_at: string;
}

export interface SubmissionDetail extends SubmissionSummary {
  primary_diagnosis: string;
  differentials: string[];
  history_findings: string;
  exam_findings: string;
  investigations: string[];
  management_plan: string;
  red_flags_identified: string[];
  aetcom_notes: string;
  evaluation: EvaluationResult;
  faculty_verdict?: CompetencyVerdict | null;
  faculty_score?: number | null;
  faculty_notes?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  encryption_alg?: string;
  aad?: string;
}

export interface ExamMark {
  id?: string | number;
  subject_code?: string;
  subject_name: string;
  exam_type: string;
  theory_obtained: number;
  theory_max: number;
  practical_obtained: number;
  practical_max: number;
  theory_percent: number;
  practical_percent: number;
  combined_percent: number;
  passed: boolean;
  nmc_rule_status?: string;
  recorded_at?: string;
}

export interface AttendanceRecord {
  id?: string | number;
  component: string;
  subject_name?: string | null;
  attended_sessions: number;
  total_sessions: number;
  percentage: number;
  required_percentage: number;
  status: AttendanceStatus;
  is_gatekeeper?: boolean;
  logbook_verified?: boolean;
  updated_at?: string;
}

export interface EligibilitySummary {
  overall_eligible: boolean;
  status: AttendanceStatus;
  aetcom_blocked: boolean;
  detention_alerts: string[];
  remedial_components: string[];
  summary_note?: string;
}

export interface NextReadiness {
  overall_score: number;
  status: string;
  domain_averages?: NextDomainSplit;
  papers?: Array<{
    name: string;
    score: number;
    passed: boolean;
  }>;
}

export interface StudentAcademicResponse {
  exam_marks: ExamMark[];
  attendance: AttendanceRecord[];
  eligibility_summary: EligibilitySummary;
  next_readiness: NextReadiness;
}

export interface MLModelStatus {
  model_version?: string;
  mae: number;
  accuracy: number;
  f1_score: number;
  sample_count: number;
  trained_at: string;
  status?: string;
}

export interface StudentPerformanceRow {
  id: string | number;
  full_name: string;
  email: string;
  roll_number?: string | null;
  phase?: string | null;
  avg_diagnostic_score: number;
  submission_count: number;
  latest_verdict?: CompetencyVerdict | null;
  risk_level: string;
  attendance_status: AttendanceStatus;
  aetcom_percent?: number | null;
  exam_pass_rate?: number | null;
}

export interface BranchPerformanceItem {
  branch_code: BranchCode | string;
  branch_name: string;
  avg_score: number;
  submission_count: number;
  competent_rate: number;
}

export interface AdminDashboardResponse {
  kpis: {
    total_students: number;
    competent_rate: number;
    remediation_count: number;
    detention_alerts: number;
    avg_diagnostic_score: number;
    total_submissions?: number;
  };
  branch_performance: BranchPerformanceItem[];
  top_performers: StudentPerformanceRow[];
  needs_attention: StudentPerformanceRow[];
  ml_status: MLModelStatus;
}

export interface StudentDetailResponse {
  student: UserProfile;
  submissions: SubmissionDetail[];
  exam_marks: ExamMark[];
  attendance: AttendanceRecord[];
  eligibility_summary?: EligibilitySummary;
}

export interface MarksUpsertRequest {
  subject_name: string;
  subject_code?: string;
  exam_type: string;
  theory_obtained: number;
  theory_max: number;
  practical_obtained: number;
  practical_max: number;
}

export interface AttendanceUpsertRequest {
  component: string;
  subject_name?: string;
  attended_sessions: number;
  total_sessions: number;
  logbook_verified?: boolean;
}

export interface FacultyOverrideRequest {
  faculty_verdict: CompetencyVerdict;
  faculty_score: number;
  faculty_notes: string;
}

export interface CaseCreateRequest {
  branch_code: BranchCode | string;
  title: string;
  difficulty: string;
  patient_age: number | string;
  patient_sex: string;
  chief_complaint: string;
  competency_code?: string;
  vignette: string;
  vitals: Record<string, string | number>;
  expected_primary_diagnosis: string;
  expected_differentials: string[];
  key_investigations: string[];
  management_keywords: string[];
  critical_red_flags: string[];
  gold_standard_reasoning: string;
  branch_criteria: string[];
}

export interface AuditLogEntry {
  id: string | number;
  timestamp: string;
  actor_id?: string | number | null;
  actor_email?: string | null;
  actor_role?: string | null;
  action: string;
  target: string;
  details: string;
  ip_address?: string | null;
}

export const RUBRIC_CRITERION_LABELS: Record<string, string> = {
  primary_dx_match: "Primary Diagnosis Match",
  differential_coverage: "Differential Coverage",
  history_completeness: "History Completeness",
  exam_completeness: "Physical Exam Completeness",
  investigations_score: "Investigations Appropriateness",
  management_score: "Management Plan Alignment",
  red_flag_score: "Red Flag Recognition",
  aetcom_score: "AETCOM Communication",
  history_and_exam_completeness: "History & Exam Completeness",
  investigations_appropriateness: "Investigations Appropriateness",
  management_plan_alignment: "Management Plan Alignment",
  red_flag_recognition: "Red Flag Recognition",
  aetcom_communication: "AETCOM Communication",
  clinical_text_similarity: "Clinical Reasoning Similarity",
};

export const NMC_ATTENDANCE_GATES: Array<{
  component: string;
  label: string;
  required: number;
  gatekeeper?: boolean;
}> = [
  { component: "THEORY", label: "Theory Lectures", required: 75 },
  { component: "CLINICAL", label: "Clinical / Practical Postings", required: 80 },
  {
    component: "AETCOM",
    label: "AETCOM Module (Strict Gatekeeper)",
    required: 75,
    gatekeeper: true,
  },
  { component: "FAP", label: "Family Adoption Programme (FAP)", required: 80 },
  { component: "FOUNDATION", label: "Foundation Course", required: 75 },
  { component: "ELECTIVES", label: "Electives + Verified Logbook", required: 75 },
];
