import { z } from "zod";

export const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid institutional email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginFormValues = z.infer<typeof LoginSchema>;

export const ExamMarkFormSchema = z
  .object({
    subject_code: z
      .string()
      .trim()
      .min(2, "Branch/subject code must be at least 2 characters")
      .max(32, "Branch/subject code cannot exceed 32 characters"),
    subject_name: z
      .string()
      .trim()
      .min(2, "Subject name must be at least 2 characters")
      .max(128, "Subject name cannot exceed 128 characters"),
    exam_type: z.enum(["INTERNAL", "UNIVERSITY", "NEXT_STEP1", "NEXT_MOCK"]),
    theory_obtained: z
      .number({ invalid_type_error: "Theory marks must be a number" })
      .min(0, "Theory marks cannot be negative"),
    theory_max: z
      .number({ invalid_type_error: "Theory max must be a number" })
      .gt(0, "Theory max marks must be greater than 0"),
    practical_obtained: z
      .number({ invalid_type_error: "Practical marks must be a number" })
      .min(0, "Practical marks cannot be negative"),
    practical_max: z
      .number({ invalid_type_error: "Practical max must be a number" })
      .min(0, "Practical max cannot be negative"),
  })
  .refine((data) => data.theory_obtained <= data.theory_max, {
    message: "Theory obtained cannot exceed theory maximum",
    path: ["theory_obtained"],
  })
  .refine(
    (data) =>
      data.practical_max === 0
        ? data.practical_obtained === 0
        : data.practical_obtained <= data.practical_max,
    {
      message: "Practical obtained cannot exceed practical maximum",
      path: ["practical_obtained"],
    }
  );

export type ExamMarkFormValues = z.infer<typeof ExamMarkFormSchema>;

export const AttendanceGateFormSchema = z
  .object({
    component: z.enum([
      "THEORY",
      "PRACTICAL",
      "CLINICAL",
      "FOUNDATION",
      "AETCOM",
      "FAP",
      "ELECTIVES",
    ]),
    subject_name: z
      .string()
      .trim()
      .min(1, "Subject or scope is required")
      .max(32, "Scope cannot exceed 32 characters"),
    attended_sessions: z
      .number({ invalid_type_error: "Attended sessions must be a number" })
      .int("Must be a whole number")
      .min(0, "Attended sessions cannot be negative"),
    total_sessions: z
      .number({ invalid_type_error: "Total sessions must be a number" })
      .int("Must be a whole number")
      .gt(0, "Total sessions must be greater than 0"),
    logbook_verified: z.boolean(),
  })
  .refine((data) => data.attended_sessions <= data.total_sessions, {
    message: "Attended sessions cannot exceed total scheduled sessions",
    path: ["attended_sessions"],
  });

export type AttendanceGateFormValues = z.infer<typeof AttendanceGateFormSchema>;

export const FacultyOverrideSchema = z.object({
  faculty_verdict: z.enum([
    "COMPETENT",
    "NEEDS_REMEDIATION",
    "NOT_COMPETENT",
  ]),
  faculty_score: z
    .number({ invalid_type_error: "Score must be a number" })
    .min(0, "Score must be between 0 and 100")
    .max(100, "Score must be between 0 and 100"),
  faculty_notes: z
    .string()
    .trim()
    .min(3, "Faculty review notes must be at least 3 characters")
    .max(4000, "Faculty review notes cannot exceed 4000 characters"),
});

export type FacultyOverrideFormValues = z.infer<typeof FacultyOverrideSchema>;

export const ClinicalCaseSchema = z.object({
  branch_code: z
    .string()
    .trim()
    .min(2, "Select a clinical branch")
    .max(32),
  competency_code: z
    .string()
    .trim()
    .min(3, "Case code must be at least 3 characters")
    .max(32, "Case code cannot exceed 32 characters"),
  title: z
    .string()
    .trim()
    .min(4, "Case title must be at least 4 characters")
    .max(255, "Case title cannot exceed 255 characters"),
  difficulty: z.enum(["FOUNDATIONAL", "INTERMEDIATE", "HIGH_ACUITY"]),
  patient_age: z
    .number({ invalid_type_error: "Patient age must be a number" })
    .int("Patient age must be a whole number")
    .min(0, "Age must be 0–120")
    .max(120, "Age must be 0–120"),
  patient_sex: z
    .string()
    .trim()
    .min(1, "Sex is required")
    .max(16),
  chief_complaint: z
    .string()
    .trim()
    .min(3, "Chief complaint must be at least 3 characters")
    .max(255),
  vignette: z
    .string()
    .trim()
    .min(20, "Clinical vignette must be at least 20 characters"),
  bp: z.string().trim().min(1, "Blood pressure is required"),
  hr: z.string().trim().min(1, "Heart rate is required"),
  spo2: z.string().trim().min(1, "SpO2 is required"),
  temp: z.string().trim().min(1, "Temperature is required"),
  expected_primary_diagnosis: z
    .string()
    .trim()
    .min(2, "Expected primary diagnosis is required"),
  expected_differentials: z
    .string()
    .trim()
    .min(2, "Provide at least one differential diagnosis"),
  key_investigations: z
    .string()
    .trim()
    .min(2, "Provide key investigations"),
  management_keywords: z
    .string()
    .trim()
    .min(2, "Provide management keywords"),
  critical_red_flags: z
    .string()
    .trim()
    .min(2, "Provide critical red flags"),
  branch_criteria: z
    .string()
    .trim()
    .min(2, "Provide branch evaluation criteria"),
  gold_standard_reasoning: z
    .string()
    .trim()
    .min(10, "Gold-standard clinical reasoning must be at least 10 characters"),
});

export type ClinicalCaseFormValues = z.infer<typeof ClinicalCaseSchema>;
