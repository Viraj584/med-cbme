import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Eye,
  Loader2,
  Plus,
  Stethoscope,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api";
import {
  ClinicalCaseSchema,
  type ClinicalCaseFormValues,
} from "@/lib/schemas";
import { splitDelimitedList } from "@/lib/utils";

const DIFFICULTY_BADGE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  FOUNDATIONAL: "success",
  INTERMEDIATE: "warning",
  HIGH_ACUITY: "danger",
};

export function CasesPage() {
  const queryClient = useQueryClient();
  const [selectedBranch, setSelectedBranch] = useState<string>("");
  const [inspectCaseId, setInspectCaseId] = useState<string | number | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: () => api.student.getBranches(),
  });

  const casesQuery = useQuery({
    queryKey: ["cases", selectedBranch],
    queryFn: () => api.student.getCases(selectedBranch || undefined),
  });

  const caseDetailQuery = useQuery({
    queryKey: ["case", inspectCaseId],
    queryFn: () => api.student.getCaseDetail(inspectCaseId!),
    enabled: inspectCaseId !== null,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClinicalCaseFormValues>({
    resolver: zodResolver(ClinicalCaseSchema),
    defaultValues: {
      branch_code: "medicine",
      competency_code: "",
      title: "",
      difficulty: "INTERMEDIATE",
      patient_age: 48,
      patient_sex: "M",
      chief_complaint: "",
      vignette: "",
      bp: "130/84 mmHg",
      hr: "92 bpm",
      spo2: "97%",
      temp: "37.4 °C",
      expected_primary_diagnosis: "",
      expected_differentials: "",
      key_investigations: "",
      management_keywords: "",
      critical_red_flags: "",
      branch_criteria: "",
      gold_standard_reasoning: "",
    },
  });

  const createCaseMutation = useMutation({
    mutationFn: (values: ClinicalCaseFormValues) =>
      api.admin.createCase({
        branch_code: values.branch_code,
        competency_code: values.competency_code,
        title: values.title,
        difficulty: values.difficulty,
        patient_age: values.patient_age,
        patient_sex: values.patient_sex,
        chief_complaint: values.chief_complaint,
        vignette: values.vignette,
        vitals: {
          bp: values.bp,
          hr: values.hr,
          spo2: values.spo2,
          temp: values.temp,
        },
        expected_primary_diagnosis: values.expected_primary_diagnosis,
        expected_differentials: splitDelimitedList(values.expected_differentials),
        key_investigations: splitDelimitedList(values.key_investigations),
        management_keywords: splitDelimitedList(values.management_keywords),
        critical_red_flags: splitDelimitedList(values.critical_red_flags),
        branch_criteria: splitDelimitedList(values.branch_criteria),
        gold_standard_reasoning: values.gold_standard_reasoning,
      }),
    onSuccess: () => {
      setSubmitError(null);
      setBuilderOpen(false);
      reset();
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      void queryClient.invalidateQueries({ queryKey: ["branches"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (err) => {
      setSubmitError(
        err instanceof ApiError ? err.detail : "Failed to save clinical case."
      );
    },
  });

  const branches = branchesQuery.data || [];
  const cases = casesQuery.data || [];
  const activeBranchMeta = branches.find((b) => b.code === selectedBranch);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            7-Branch Clinical Case &amp; Rubric Library
          </h1>
          <p className="text-xs text-zinc-500">
            Browse NMC CBME cases across all 7 specialties and author gold-standard ML evaluation rubrics
          </p>
        </div>
        <Button size="sm" onClick={() => setBuilderOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Branch Case &amp; Rubric
        </Button>
      </div>

      {/* 7-Branch Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant={selectedBranch === "" ? "default" : "outline"}
          onClick={() => setSelectedBranch("")}
        >
          All Branches
        </Button>
        {branches.map((branch) => (
          <Button
            key={branch.code}
            size="sm"
            variant={selectedBranch === branch.code ? "default" : "outline"}
            onClick={() => setSelectedBranch(branch.code)}
          >
            {branch.name}
            {typeof branch.case_count === "number" && (
              <span className="ml-1 font-mono text-[10px] opacity-70">
                ({branch.case_count})
              </span>
            )}
          </Button>
        ))}
      </div>

      {activeBranchMeta && (
        <Card className="bg-zinc-50/70">
          <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-zinc-700" />
                <span className="text-sm font-semibold text-zinc-950">
                  {activeBranchMeta.name}
                </span>
                {activeBranchMeta.next_paper && (
                  <Badge variant="neutral">{activeBranchMeta.next_paper}</Badge>
                )}
              </div>
              <p className="text-xs text-zinc-600">
                {activeBranchMeta.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {activeBranchMeta.judging_criteria.slice(0, 4).map((crit) => (
                <Badge key={crit} variant="outline">
                  {crit}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Case Grid */}
      {casesQuery.isLoading ? (
        <div className="flex h-48 items-center justify-center text-xs text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading clinical cases...
        </div>
      ) : cases.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-zinc-500">
            No clinical cases found for this branch. Create one with the Rubric Builder.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cases.map((c) => (
            <Card key={String(c.id)} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-zinc-500">
                    {c.competency_code || `CASE-${c.id}`}
                  </span>
                  <Badge
                    variant={
                      DIFFICULTY_BADGE[String(c.difficulty || "").toUpperCase()] ||
                      "neutral"
                    }
                  >
                    {c.difficulty || "INTERMEDIATE"}
                  </Badge>
                </div>
                <CardTitle className="mt-1 text-sm">{c.title}</CardTitle>
                <CardDescription>
                  {c.branch_name || c.branch_code.toUpperCase()} •{" "}
                  {c.phase || "Phase III"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-3">
                <p className="text-xs text-zinc-600 line-clamp-2">
                  {c.patient_summary}
                </p>
                <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                  <span className="text-[11px] text-zinc-500">
                    {c.patient_age}y {c.patient_sex}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setInspectCaseId(c.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect Vignette
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Case Inspection Dialog */}
      <Dialog
        open={inspectCaseId !== null}
        onOpenChange={(open) => {
          if (!open) setInspectCaseId(null);
        }}
      >
        <DialogContent
          size="lg"
          onClose={() => setInspectCaseId(null)}
        >
          <DialogHeader>
            <DialogTitle>
              {caseDetailQuery.data?.title || "Clinical Case Details"}
            </DialogTitle>
            <DialogDescription>
              {caseDetailQuery.data?.competency_code} •{" "}
              {caseDetailQuery.data?.branch_name ||
                caseDetailQuery.data?.branch_code}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
            {caseDetailQuery.isLoading ? (
              <div className="flex items-center justify-center py-8 text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading vignette...
              </div>
            ) : caseDetailQuery.data ? (
              <>
                <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3.5">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Patient Vignette
                  </p>
                  <p className="leading-relaxed text-zinc-800">
                    {caseDetailQuery.data.vignette}
                  </p>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Baseline Vitals
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(caseDetailQuery.data.vitals || {}).map(
                      ([key, val]) => (
                        <div
                          key={key}
                          className="rounded-md border border-zinc-200 px-3 py-2"
                        >
                          <span className="text-[10px] uppercase text-zinc-400">
                            {key}
                          </span>
                          <p className="font-mono font-semibold text-zinc-900">
                            {String(val)}
                          </p>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Branch Evaluation Criteria Checklist
                  </p>
                  <ul className="space-y-1.5">
                    {caseDetailQuery.data.branch_criteria.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-md border border-zinc-200 px-3 py-2 text-zinc-700"
                      >
                        <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectCaseId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Branch Case & Rubric Builder Dialog */}
      <Dialog open={builderOpen} onOpenChange={setBuilderOpen}>
        <DialogContent size="xl" onClose={() => setBuilderOpen(false)}>
          <DialogHeader>
            <DialogTitle>Branch Case &amp; Rubric Builder</DialogTitle>
            <DialogDescription>
              Author a new clinical vignette and ML scoring rubric for any of the 7 NMC specialties
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((values) => createCaseMutation.mutate(values))}
            className="flex flex-1 flex-col overflow-hidden"
            noValidate
          >
            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              {submitError && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Clinical Branch
                  </label>
                  <Select {...register("branch_code")}>
                    <option value="obgyn">Obstetrics &amp; Gynaecology</option>
                    <option value="neurosurgery">Neurosurgery</option>
                    <option value="medicine">Internal Medicine</option>
                    <option value="paediatrics">Paediatrics</option>
                    <option value="ent">Otorhinolaryngology (ENT)</option>
                    <option value="ophthalmology">Ophthalmology</option>
                    <option value="orthopaedics">Orthopaedics</option>
                  </Select>
                  {errors.branch_code && (
                    <p className="text-[11px] text-rose-600">
                      {errors.branch_code.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Competency / Case Code
                  </label>
                  <Input
                    placeholder="MED-104"
                    {...register("competency_code")}
                  />
                  {errors.competency_code && (
                    <p className="text-[11px] text-rose-600">
                      {errors.competency_code.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">Difficulty</label>
                  <Select {...register("difficulty")}>
                    <option value="FOUNDATIONAL">FOUNDATIONAL</option>
                    <option value="INTERMEDIATE">INTERMEDIATE</option>
                    <option value="HIGH_ACUITY">HIGH_ACUITY</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-medium text-zinc-700">Case Title</label>
                  <Input
                    placeholder="Acute Inferior Wall STEMI with Cardiogenic Shock"
                    {...register("title")}
                  />
                  {errors.title && (
                    <p className="text-[11px] text-rose-600">
                      {errors.title.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">Patient Age</label>
                  <Input
                    type="number"
                    {...register("patient_age", { valueAsNumber: true })}
                  />
                  {errors.patient_age && (
                    <p className="text-[11px] text-rose-600">
                      {errors.patient_age.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">Sex</label>
                  <Select {...register("patient_sex")}>
                    <option value="M">Male (M)</option>
                    <option value="F">Female (F)</option>
                    <option value="Other">Other</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-700">
                  Chief Complaint
                </label>
                <Input
                  placeholder="Crushing retrosternal chest pain for 2 hours with diaphoresis"
                  {...register("chief_complaint")}
                />
                {errors.chief_complaint && (
                  <p className="text-[11px] text-rose-600">
                    {errors.chief_complaint.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-700">
                  Clinical Vignette
                </label>
                <Textarea
                  placeholder="Provide detailed clinical presentation, history, physical examination cues, and context..."
                  {...register("vignette")}
                />
                {errors.vignette && (
                  <p className="text-[11px] text-rose-600">
                    {errors.vignette.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">BP</label>
                  <Input {...register("bp")} />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">HR</label>
                  <Input {...register("hr")} />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">SpO2</label>
                  <Input {...register("spo2")} />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">Temp</label>
                  <Input {...register("temp")} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Expected Primary Diagnosis
                  </label>
                  <Input
                    placeholder="Acute ST-elevation myocardial infarction"
                    {...register("expected_primary_diagnosis")}
                  />
                  {errors.expected_primary_diagnosis && (
                    <p className="text-[11px] text-rose-600">
                      {errors.expected_primary_diagnosis.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Expected Differentials (comma-separated)
                  </label>
                  <Input
                    placeholder="Aortic dissection, Pulmonary embolism, Pericarditis"
                    {...register("expected_differentials")}
                  />
                  {errors.expected_differentials && (
                    <p className="text-[11px] text-rose-600">
                      {errors.expected_differentials.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Key Investigations (comma-separated)
                  </label>
                  <Input
                    placeholder="12-lead ECG, Serial Troponin-I, Bedside Echo"
                    {...register("key_investigations")}
                  />
                  {errors.key_investigations && (
                    <p className="text-[11px] text-rose-600">
                      {errors.key_investigations.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Management Keywords (comma-separated)
                  </label>
                  <Input
                    placeholder="Dual antiplatelet, Primary PCI, Heparin, Statin"
                    {...register("management_keywords")}
                  />
                  {errors.management_keywords && (
                    <p className="text-[11px] text-rose-600">
                      {errors.management_keywords.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Critical Red Flags (comma-separated)
                  </label>
                  <Input
                    placeholder="Hypotension, RV involvement, Nitrate contraindication"
                    {...register("critical_red_flags")}
                  />
                  {errors.critical_red_flags && (
                    <p className="text-[11px] text-rose-600">
                      {errors.critical_red_flags.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-zinc-700">
                    Branch Criteria Checklist (comma-separated)
                  </label>
                  <Input
                    placeholder="SOCRATES pain history, JVP assessment, Killip class"
                    {...register("branch_criteria")}
                  />
                  {errors.branch_criteria && (
                    <p className="text-[11px] text-rose-600">
                      {errors.branch_criteria.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-zinc-700">
                  Gold-Standard Clinical Reasoning (TF-IDF Reference)
                </label>
                <Textarea
                  placeholder="Detailed reference clinical reasoning used by the hybrid ML evaluator..."
                  {...register("gold_standard_reasoning")}
                />
                {errors.gold_standard_reasoning && (
                  <p className="text-[11px] text-rose-600">
                    {errors.gold_standard_reasoning.message}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBuilderOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createCaseMutation.isPending}>
                {createCaseMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Publish Case &amp; Rubric
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
