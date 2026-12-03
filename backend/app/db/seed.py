"""Idempotent database seeder for MedCBME branches, cases, users, marks, attendance, and encrypted submissions."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import (
    AttendanceRecord,
    AuditLog,
    Branch,
    ClinicalCase,
    DiagnosisSubmission,
    EvaluationResult,
    ExamMark,
    User,
    utcnow,
)
from app.security.crypto import encrypt_json, encrypt_text, sha256_hex
from app.security.passwords import hash_password

DEMO_PASSWORD = "MedCBME@2026"

BRANCH_SEEDS = [
    {
        "code": "obgyn",
        "name": "Obstetrics & Gynaecology",
        "department": "Department of Obstetrics & Gynaecology",
        "next_paper": "OBGYN Paper",
        "judging_criteria_summary": (
            "Prioritizes maternal-fetal red flags (eclampsia, HELLP, ectopic rupture, PPH), "
            "obstetric triage timing, targeted bedside ultrasound/labs, and empathetic AETCOM family counselling."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.20,
            "differential_coverage": 0.06,
            "history_completeness": 0.14,
            "exam_completeness": 0.10,
            "investigations_score": 0.08,
            "management_score": 0.16,
            "red_flag_score": 0.20,
            "aetcom_score": 0.06,
        },
    },
    {
        "code": "neurosurgery",
        "name": "Neurosurgery",
        "department": "Department of Neurosurgery (Surgery & Allied)",
        "next_paper": "Surgery & Allied",
        "judging_criteria_summary": (
            "Prioritizes GCS & pupillary lateralization, raised ICP/herniation red flags, "
            "avoiding contraindicated lumbar puncture before CT, urgent neuro-decompression, and C-spine protection."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.18,
            "differential_coverage": 0.04,
            "history_completeness": 0.07,
            "exam_completeness": 0.16,
            "investigations_score": 0.14,
            "management_score": 0.15,
            "red_flag_score": 0.22,
            "aetcom_score": 0.04,
        },
    },
    {
        "code": "medicine",
        "name": "General Medicine",
        "department": "Department of Medicine & Allied Subjects",
        "next_paper": "Medicine Paper",
        "judging_criteria_summary": (
            "Prioritizes multi-system differential synthesis, hemodynamic & sepsis stabilization, "
            "ECG/ABG/metabolic interpretation, and guideline-directed emergency therapy."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.20,
            "differential_coverage": 0.12,
            "history_completeness": 0.12,
            "exam_completeness": 0.10,
            "investigations_score": 0.12,
            "management_score": 0.16,
            "red_flag_score": 0.12,
            "aetcom_score": 0.06,
        },
    },
    {
        "code": "paediatrics",
        "name": "Paediatrics",
        "department": "Department of Paediatrics",
        "next_paper": "Paediatrics Paper",
        "judging_criteria_summary": (
            "Prioritizes age-adjusted vital sign interpretation, IMNCI danger signs, weight-based resuscitation, "
            "meningeal/respiratory red flags, and reassuring AETCOM parental communication."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.18,
            "differential_coverage": 0.06,
            "history_completeness": 0.13,
            "exam_completeness": 0.12,
            "investigations_score": 0.09,
            "management_score": 0.15,
            "red_flag_score": 0.20,
            "aetcom_score": 0.07,
        },
    },
    {
        "code": "ent",
        "name": "Otorhinolaryngology (ENT)",
        "department": "Department of Otorhinolaryngology",
        "next_paper": "ENT Paper",
        "judging_criteria_summary": (
            "Prioritizes airway compromise & deep neck space red flags, cranial nerve/intracranial spread signs, "
            "targeted endoscopic/imaging selection, and timely surgical drainage."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.20,
            "differential_coverage": 0.07,
            "history_completeness": 0.11,
            "exam_completeness": 0.15,
            "investigations_score": 0.10,
            "management_score": 0.16,
            "red_flag_score": 0.16,
            "aetcom_score": 0.05,
        },
    },
    {
        "code": "ophthalmology",
        "name": "Ophthalmology",
        "department": "Department of Ophthalmology",
        "next_paper": "Ophthalmology Paper",
        "judging_criteria_summary": (
            "Prioritizes sight-threatening emergencies (acute angle-closure glaucoma, CRAO, endophthalmitis), "
            "pupillary/IOP/fundus correlation, and immediate ocular pressure or perfusion rescue."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.20,
            "differential_coverage": 0.06,
            "history_completeness": 0.09,
            "exam_completeness": 0.16,
            "investigations_score": 0.08,
            "management_score": 0.16,
            "red_flag_score": 0.20,
            "aetcom_score": 0.05,
        },
    },
    {
        "code": "orthopaedics",
        "name": "Orthopaedics & PMR",
        "department": "Department of Orthopaedics & Physical Medicine",
        "next_paper": "Surgery & Allied",
        "judging_criteria_summary": (
            "Prioritizes limb-threatening neurovascular injury & acute compartment syndrome red flags, "
            "ATLS trauma immobilization, urgent fasciotomy/reduction, and functional rehabilitation."
        ),
        "rubric_weights_json": {
            "primary_dx_match": 0.19,
            "differential_coverage": 0.05,
            "history_completeness": 0.08,
            "exam_completeness": 0.15,
            "investigations_score": 0.12,
            "management_score": 0.16,
            "red_flag_score": 0.20,
            "aetcom_score": 0.05,
        },
    },
]

STANDARD_CRITERIA = [
    {"dimension": "primary_dx_match", "label": "Primary Clinical Diagnosis", "prompt": "Accurate syndromic & etiologic primary diagnosis"},
    {"dimension": "differential_coverage", "label": "Differential Diagnoses", "prompt": "Prioritized high-risk differentials"},
    {"dimension": "history_and_exam_completeness", "label": "Focused History & Exam", "prompt": "Key obstetric/neuro/systemic physical findings"},
    {"dimension": "investigations_appropriateness", "label": "Diagnostic Workup", "prompt": "Targeted, safe first-line labs & imaging"},
    {"dimension": "management_plan_alignment", "label": "Emergency & Definitive Management", "prompt": "Immediate stabilization + definitive care"},
    {"dimension": "red_flag_recognition", "label": "Critical Red Flags", "prompt": "Life- or organ-threatening complications recognized"},
    {"dimension": "aetcom_communication", "label": "AETCOM & Consent", "prompt": "Empathetic risk communication, consent & counselling"},
]

CASE_SEEDS = [
    {
        "case_code": "OBG-001",
        "branch_code": "obgyn",
        "title": "34-Week Gestation with Severe Hypertension, Epigastric Pain & Thrombocytopenia",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 28,
        "patient_sex": "Female",
        "chief_complaint": "Severe headache, blurred vision, and right upper quadrant pain at 34 weeks gestation",
        "patient_vignette": (
            "A 28-year-old G2P1 woman at 34 weeks gestation presents to obstetric casualty with throbbing "
            "frontal headache, visual scotomata, and right upper quadrant abdominal pain for 6 hours. "
            "She has 3+ bilateral pedal edema, brisk deep tendon reflexes with ankle clonus, and dark-colored urine. "
            "Initial labs show Hb 9.8 g/dL, platelets 64,000/mm3, AST 248 U/L, ALT 210 U/L, LDH 920 U/L, urine dipstick 3+ protein."
        ),
        "vitals_json": {"bp": "172/114 mmHg", "hr": "104 bpm", "rr": "22/min", "spo2": "97%", "temp": "37.1 C", "fhr": "138 bpm"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": ["Severe Pre-eclampsia with HELLP Syndrome", "hellp syndrome", "severe preeclampsia"],
            "expected_differentials": ["eclampsia", "acute fatty liver of pregnancy", "placental abruption", "thrombotic thrombocytopenic purpura"],
            "key_history_terms": ["34 weeks gestation", "frontal headache", "blurred vision", "scotomata", "right upper quadrant pain", "dark urine"],
            "key_exam_terms": ["severe hypertension 172/114", "brisk deep tendon reflexes", "ankle clonus", "ruq tenderness", "pedal edema"],
            "expected_investigations": ["cbc platelet count", "liver function tests ast alt ldh", "coagulation profile pt inr", "renal function creatinine", "cardiotocography fetal ultrasound"],
            "key_management_terms": ["magnesium sulfate", "iv labetalol", "urgent delivery stabilization", "blood product crossmatch"],
            "critical_red_flags": ["imminent eclampsia", "hepatic subcapsular hematoma rupture", "disseminated intravascular coagulation", "placental abruption"],
            "aetcom_criteria": ["maternal fetal urgency", "informed consent", "empathetically"],
            "gold_reasoning": (
                "Severe hypertension >=160/110 with cerebral symptoms, hyperreflexia, hemolysis (high LDH), elevated liver enzymes, "
                "and thrombocytopenia (<100,000) defines severe pre-eclampsia complicated by HELLP syndrome. Immediate seizure prophylaxis "
                "with IV/IM magnesium sulfate (Pritchard/Zuspan), controlled BP lowering with IV labetalol/nifedipine, DIC screening, "
                "and expedited delivery after maternal stabilization are mandatory."
            ),
        },
    },
    {
        "case_code": "OBG-002",
        "branch_code": "obgyn",
        "title": "Acute Pelvic Pain, Amenorrhoea & Hypotension in Early Pregnancy",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 24,
        "patient_sex": "Female",
        "chief_complaint": "Sudden lower abdominal pain, dizziness, and shoulder-tip pain after 7 weeks amenorrhoea",
        "patient_vignette": (
            "A 24-year-old primigravida with 7 weeks of amenorrhoea is brought to the emergency room after collapsing at home. "
            "She reports sharp right iliac fossa pain radiating to the right shoulder tip and minimal dark vaginal spotting. "
            "She is pale and diaphoretic with abdominal guarding, rebound tenderness, and severe cervical motion tenderness."
        ),
        "vitals_json": {"bp": "82/52 mmHg", "hr": "126 bpm", "rr": "24/min", "spo2": "96%", "temp": "36.6 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Ruptured Ectopic Pregnancy with Hemorrhagic Shock",
            "primary_aliases": ["ruptured ectopic", "ectopic pregnancy", "tubal rupture"],
            "expected_differentials": ["hemorrhagic ovarian cyst", "torsion of ovary", "threatened abortion", "acute appendicitis"],
            "key_history_terms": ["7 weeks amenorrhoea", "sudden abdominal pain", "shoulder tip pain", "syncope collapse", "vaginal spotting"],
            "key_exam_terms": ["hypotension tachycardia", "pallor", "cervical motion tenderness", "guarding rebound tenderness"],
            "expected_investigations": ["urine pregnancy test beta hcg", "bedside fast transvaginal ultrasound", "blood group crossmatch", "cbc hemoglobin"],
            "key_management_terms": ["two large bore iv lines crystalloid", "packed rbc transfusion", "emergency laparotomy or laparoscopy salpingectomy", "anti-d if rh negative"],
            "critical_red_flags": ["hemorrhagic shock", "massive hemoperitoneum", "cardiovascular collapse"],
            "aetcom_criteria": ["urgent surgical consent", "sensitive grief counselling regarding pregnancy loss"],
            "gold_reasoning": (
                "Reproductive-age female with amenorrhoea, syncope, shoulder-tip pain (diaphragmatic irritation from hemoperitoneum), "
                "hypotension, and cervical motion tenderness indicates ruptured ectopic pregnancy. Resuscitate with large-bore IV fluids "
                "and blood crossmatch, confirm with bedside UPT + FAST/TVS without delaying emergency surgical hemostasis."
            ),
        },
    },
    {
        "case_code": "NEU-001",
        "branch_code": "neurosurgery",
        "title": "Post-Trauma Lucid Interval with Rapidly Falling GCS & Anisocoria",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 36,
        "patient_sex": "Male",
        "chief_complaint": "Head injury in road traffic accident followed by lucid interval and sudden deterioration",
        "patient_vignette": (
            "A 36-year-old male motorcyclist without a helmet suffered a left temporal impact 3 hours ago. "
            "He briefly lost consciousness for 2 minutes, regained full orientation at the roadside, and walked into casualty "
            "(GCS 15). Over the past 30 minutes he developed severe headache, vomiting, and dropped to GCS 8 (E2V2M4). "
            "Examination reveals a left dilated non-reactive pupil (6 mm) and right-sided hemiparesis."
        ),
        "vitals_json": {"bp": "168/94 mmHg", "hr": "52 bpm", "rr": "12/min irregular", "spo2": "94%", "temp": "36.9 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Acute Left Epidural Hematoma with Uncal Herniation",
            "primary_aliases": ["epidural hematoma", "extradural hematoma", "edh"],
            "expected_differentials": ["acute subdural hematoma", "traumatic subarachnoid hemorrhage", "diffuse axonal injury", "cerebral contusion"],
            "key_history_terms": ["temporal impact trauma", "lucid interval", "vomiting", "rapid gcs drop"],
            "key_exam_terms": ["left dilated fixed pupil", "right hemiparesis", "cushing triad bradycardia hypertension", "gcs 8"],
            "expected_investigations": ["urgent non-contrast ct head", "cervical spine ct", "blood group crossmatch coagulation"],
            "key_management_terms": ["endotracheal intubation airway protection", "c-spine immobilization", "mannitol or hypertonic saline", "emergent craniotomy hematoma evacuation"],
            "critical_red_flags": ["uncal herniation", "cushing reflex raised icp", "airway compromise gcs 8", "contraindicated lumbar puncture"],
            "aetcom_criteria": ["urgent high-risk neurosurgical consent", "clear prognosis communication to family"],
            "gold_reasoning": (
                "Classic middle meningeal artery tear producing a lucid interval followed by ipsilateral mydriasis (CN III compression), "
                "contralateral hemiparesis, and Cushing triad (hypertension + bradycardia) indicates acute epidural hematoma with uncal "
                "herniation. Secure airway (GCS<=8) with C-spine precautions, administer osmotic therapy (mannitol/3% saline), obtain immediate "
                "NCCT head (lens-shaped biconvex hyperdensity), and perform emergent craniotomy."
            ),
        },
    },
    {
        "case_code": "NEU-002",
        "branch_code": "neurosurgery",
        "title": "Sudden Thunderclap Headache with Meningismus & Photophobia",
        "phase": "Phase III Part 2",
        "difficulty": "INTERMEDIATE",
        "patient_age": 48,
        "patient_sex": "Female",
        "chief_complaint": "Worst headache of life starting instantaneously during exertion",
        "patient_vignette": (
            "A 48-year-old hypertensive woman experienced an abrupt, explosive occipital headache 4 hours ago while lifting luggage, "
            "accompanied by projectile vomiting and brief syncope. On examination she is drowsy (GCS 13), has marked photophobia, "
            "neck stiffness (Kernig positive), and subtle left third nerve palsy without focal limb weakness."
        ),
        "vitals_json": {"bp": "182/102 mmHg", "hr": "92 bpm", "rr": "18/min", "spo2": "98%", "temp": "37.4 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Aneurysmal Subarachnoid Hemorrhage",
            "primary_aliases": ["subarachnoid hemorrhage", "sah", "ruptured cerebral aneurysm"],
            "expected_differentials": ["intracerebral hemorrhage", "acute bacterial meningitis", "cerebral venous sinus thrombosis", "pituitary apoplexy"],
            "key_history_terms": ["thunderclap headache", "abrupt onset exertion", "projectile vomiting", "brief syncope", "hypertension"],
            "key_exam_terms": ["neck stiffness meningismus", "photophobia", "gcs 13 drowsiness", "third nerve palsy"],
            "expected_investigations": ["urgent non-contrast ct brain", "ct angiography cerebral vessels", "dsa angiography", "lumbar puncture only if ct negative"],
            "key_management_terms": ["neuro-icu monitoring", "oral nimodipine vasospasm prophylaxis", "controlled bp target", "early aneurysm coiling or clipping"],
            "critical_red_flags": ["aneurysm rebleeding", "acute obstructive hydrocephalus", "cerebral vasospasm", "neurogenic pulmonary edema"],
            "aetcom_criteria": ["explain stroke/aneurysm severity", "consent for cta and endovascular or surgical clipping"],
            "gold_reasoning": (
                "Instantaneous thunderclap headache with meningismus and CN III palsy strongly suggests ruptured posterior communicating "
                "artery aneurysm causing subarachnoid hemorrhage. Perform immediate NCCT brain followed by CTA/DSA, initiate nimodipine "
                "for vasospasm prevention, control BP cautiously, and arrange urgent neurosurgical clipping or endovascular coiling."
            ),
        },
    },
    {
        "case_code": "MED-001",
        "branch_code": "medicine",
        "title": "Acute Anterior Chest Pain, Diaphoresis & Cardiogenic Shock",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 62,
        "patient_sex": "Male",
        "chief_complaint": "Crushing retrosternal chest pain radiating to left arm with cold sweats for 2 hours",
        "patient_vignette": (
            "A 62-year-old man with type 2 diabetes and 30-pack-year smoking history presents with severe retrosternal squeezing "
            "chest pain, dyspnea, and diaphoresis for 2 hours. He is cold and clammy with JVP elevated 6 cm, S3 gallop, and "
            "bibasilar inspiratory crackles. 12-lead ECG shows 4 mm ST-segment elevation in leads V1-V4 with reciprocal depression in II, III, aVF."
        ),
        "vitals_json": {"bp": "84/56 mmHg", "hr": "116 bpm", "rr": "28/min", "spo2": "89%", "temp": "36.5 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Anterior Wall ST-Elevation Myocardial Infarction with Cardiogenic Shock",
            "primary_aliases": ["anterior wall stemi", "stemi", "acute myocardial infarction", "cardiogenic shock"],
            "expected_differentials": ["aortic dissection", "massive pulmonary embolism", "acute pericarditis", "stress cardiomyopathy"],
            "key_history_terms": ["crushing chest pain 2 hours", "left arm radiation", "diabetes smoking", "dyspnea diaphoresis"],
            "key_exam_terms": ["hypotension 84/56", "bibasilar crackles", "elevated jvp", "s3 gallop", "cold clammy extremities"],
            "expected_investigations": ["12-lead ecg serial", "high sensitivity troponin", "bedside echocardiogram", "abg lactate electrolytes", "chest xray"],
            "key_management_terms": ["aspirin p2y12 dual antiplatelet", "anticoagulation heparin", "norepinephrine vasopressor support", "emergent primary pci revascularization", "oxygenation cautious fluids"],
            "critical_red_flags": ["cardiogenic shock", "ventricular tachycardia fibrillation", "acute pulmonary edema", "mechanical rupture"],
            "aetcom_criteria": ["rapid high-risk primary pci consent", "update family clearly on critical status"],
            "gold_reasoning": (
                "ST elevation in V1-V4 with hypotension, pulmonary edema (Killip Class IV), and hypoperfusion defines extensive anterior "
                "wall STEMI in cardiogenic shock. Immediate DAPT + heparin, oxygen, norepinephrine for perfusion pressure (avoid beta-blockers "
                "and nitrates in shock), and emergent primary PCI are critical."
            ),
        },
    },
    {
        "case_code": "MED-002",
        "branch_code": "medicine",
        "title": "Kussmaul Breathing, Severe Acidemia & Fever in Type 1 Diabetes",
        "phase": "Phase III Part 1",
        "difficulty": "INTERMEDIATE",
        "patient_age": 55,
        "patient_sex": "Female",
        "chief_complaint": "Confusion, vomiting, deep rapid breathing, and dysuria for 24 hours",
        "patient_vignette": (
            "A 55-year-old woman with poorly controlled insulin-requiring diabetes presents with 2 days of fever, dysuria, "
            "repeated vomiting, and progressive drowsiness. She has dry mucous membranes, fruity breath odor, and deep rapid Kussmaul "
            "respirations. Point-of-care glucose is 486 mg/dL, ABG shows pH 7.12, HCO3 9 mEq/L, Na 131, K 3.4 mEq/L, lactate 4.1 mmol/L."
        ),
        "vitals_json": {"bp": "92/60 mmHg", "hr": "122 bpm", "rr": "30/min", "spo2": "98%", "temp": "38.7 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Diabetic Ketoacidosis Precipitated by Urosepsis",
            "primary_aliases": ["diabetic ketoacidosis", "dka", "dka with urosepsis"],
            "expected_differentials": ["hyperosmolar hyperglycemic state", "lactic acidosis sepsis", "acute pancreatitis", "salicylate toxicity"],
            "key_history_terms": ["insulin diabetes", "fever dysuria", "vomiting", "drowsiness"],
            "key_exam_terms": ["kussmaul breathing", "fruity breath", "dehydration dry mucosa", "tachycardia hypotension"],
            "expected_investigations": ["abg serum electrolytes anion gap", "serum urine ketones", "blood urine cultures", "renal function creatinine", "ecg"],
            "key_management_terms": ["iv 0.9% normal saline resuscitation", "potassium replacement before insulin if k<3.5", "iv regular insulin infusion", "broad spectrum empiric antibiotics for urosepsis"],
            "critical_red_flags": ["hypokalemia cardiac arrest on insulin", "septic shock", "cerebral edema"],
            "aetcom_criteria": ["educate on sick-day insulin rules", "explain icu monitoring to family"],
            "gold_reasoning": (
                "Hyperglycemia, high-anion-gap metabolic acidosis (pH 7.12, HCO3 9), and ketosis triggered by urosepsis. "
                "Crucially, serum K+ is 3.4 mEq/L (total body potassium depletion): start isotonic saline and IV potassium supplementation "
                "BEFORE/WITH insulin to prevent fatal hypokalemic arrhythmia, plus broad-spectrum IV antibiotics."
            ),
        },
    },
    {
        "case_code": "PAE-001",
        "branch_code": "paediatrics",
        "title": "Febrile Infant with Bulging Fontanelle & Petechial Rash",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 1,
        "patient_sex": "Male",
        "chief_complaint": "High fever, inconsolable crying, refusal to feed, and non-blanching spots for 10 hours",
        "patient_vignette": (
            "An 18-month-old unimmunized boy (weight 10 kg) is brought with high-grade fever, two episodes of vomiting, "
            "poor feeding, and lethargy. On examination he is irritable when handled, has a tense bulging anterior fontanelle, "
            "nuchal rigidity, and scattered non-blanching petechiae on the trunk and lower limbs."
        ),
        "vitals_json": {"bp": "74/46 mmHg", "hr": "168 bpm", "rr": "44/min", "spo2": "95%", "temp": "39.6 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Acute Bacterial Meningitis with Meningococcemia Risk",
            "primary_aliases": ["bacterial meningitis", "meningococcal meningitis", "acute meningitis"],
            "expected_differentials": ["viral meningoencephalitis", "septicemia shock", "dengue hemorrhagic fever", "cerebral malaria"],
            "key_history_terms": ["unimmunized 18-month infant", "high fever", "refusal to feed", "lethargy vomiting"],
            "key_exam_terms": ["bulging anterior fontanelle", "nuchal rigidity", "non-blanching petechiae", "tachycardia"],
            "expected_investigations": ["blood culture before antibiotics", "cbc crp procalcitonin", "electrolytes glucose", "lumbar puncture after stabilization or ct"],
            "key_management_terms": ["empiric iv ceftriaxone plus vancomycin immediately", "dexamethasone", "weight-based crystalloid bolus 20 ml/kg", "droplet isolation chemoprophylaxis contacts"],
            "critical_red_flags": ["meningococcemia septic shock", "raised icp herniation", "status epilepticus", "dic purpura fulminans"],
            "aetcom_criteria": ["calm frightened parents", "explain urgent antibiotics and lp safety", "counsel household prophylaxis"],
            "gold_reasoning": (
                "Fever, bulging fontanelle, meningismus, and non-blanching petechiae in an unimmunized toddler is acute bacterial meningitis "
                "(likely Neisseria meningitidis / H. influenzae / S. pneumoniae). Do NOT delay IV ceftriaxone+vancomycin for lumbar puncture "
                "or imaging; resuscitate shock, draw blood cultures, and give empiric antibiotics + dexamethasone immediately."
            ),
        },
    },
    {
        "case_code": "PAE-002",
        "branch_code": "paediatrics",
        "title": "Preschool Child with Silent Chest & Severe Respiratory Distress",
        "phase": "Phase III Part 1",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 4,
        "patient_sex": "Female",
        "chief_complaint": "Worsening breathlessness and inability to speak in sentences since morning",
        "patient_vignette": (
            "A 4-year-old girl (16 kg) with known recurrent wheezing presents with severe respiratory distress unresponsive to "
            "2 puffs of salbutamol at home. She sits upright, uses sternocleidomastoid accessory muscles, speaks only single words, "
            "and on auscultation has markedly diminished air entry bilaterally ('silent chest') with SpO2 86% on room air."
        ),
        "vitals_json": {"bp": "96/62 mmHg", "hr": "154 bpm", "rr": "46/min", "spo2": "86%", "temp": "37.0 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Life-Threatening Acute Severe Asthma (Status Asthmaticus)",
            "primary_aliases": ["status asthmaticus", "acute severe asthma", "life threatening asthma"],
            "expected_differentials": ["foreign body aspiration", "acute bronchiolitis", "pneumonia with effusion", "pneumothorax"],
            "key_history_terms": ["recurrent wheezing", "unresponsive salbutamol", "inability to speak"],
            "key_exam_terms": ["silent chest", "spo2 86%", "accessory muscle use", "tachycardia tachypnea"],
            "expected_investigations": ["continuous pulse oximetry", "abg if exhausting", "chest xray if refractory or suspect pneumothorax"],
            "key_management_terms": ["high flow humidified oxygen", "back-to-back nebulized salbutamol plus ipratropium", "systemic iv hydrocortisone or oral prednisolone", "iv magnesium sulfate"],
            "critical_red_flags": ["silent chest impending respiratory arrest", "hypercapnia exhaustion", "tension pneumothorax"],
            "aetcom_criteria": ["reassure parents and child gently", "teach inhaler spacer action plan on recovery"],
            "gold_reasoning": (
                "Silent chest and SpO2 <92% in a child unable to speak indicates life-threatening status asthmaticus with impending "
                "respiratory failure. Immediately administer high-flow oxygen, continuous/back-to-back salbutamol + ipratropium nebulization, "
                "systemic corticosteroids, and IV magnesium sulfate with PICU standby."
            ),
        },
    },
    {
        "case_code": "ENT-001",
        "branch_code": "ent",
        "title": "Post-Dental Submandibular Swelling, Drooling & Stridor",
        "phase": "Phase III Part 1",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 32,
        "patient_sex": "Male",
        "chief_complaint": "Rapidly progressive neck swelling, hot-potato voice, and difficulty swallowing",
        "patient_vignette": (
            "A 32-year-old man presents 4 days after a lower molar extraction with severe dysphagia, drooling of saliva, "
            "trismus (mouth opening 1.5 cm), and a muffled 'hot-potato' voice. Examination reveals a firm, woody-hard, tender "
            "bilateral submandibular and submental swelling pushing the tongue upward and posteriorly with mild inspiratory stridor."
        ),
        "vitals_json": {"bp": "134/84 mmHg", "hr": "114 bpm", "rr": "26/min", "spo2": "92%", "temp": "39.1 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Ludwig's Angina with Impending Airway Compromise",
            "primary_aliases": ["ludwig angina", "ludwig's angina", "submandibular space cellulitis"],
            "expected_differentials": ["peritonsillar abscess", "retropharyngeal abscess", "epiglottitis", "submandibular sialadenitis"],
            "key_history_terms": ["recent lower molar extraction", "drooling", "trismus", "muffled hot potato voice"],
            "key_exam_terms": ["bilateral brawny submandibular swelling", "elevated tongue", "inspiratory stridor", "fever"],
            "expected_investigations": ["awake fiberoptic airway assessment", "ct neck with contrast only after airway secured", "blood cultures cbc"],
            "key_management_terms": ["immediate airway security awake fiberoptic or tracheostomy", "iv broad spectrum antibiotics covering anaerobes", "iv dexamethasone", "surgical decompression drainage"],
            "critical_red_flags": ["imminent complete airway obstruction", "descending necrotizing mediastinitis", "sepsis"],
            "aetcom_criteria": ["urgent tracheostomy/airway consent", "explain life-threatening airway risk"],
            "gold_reasoning": (
                "Bilateral brawny submandibular space infection following mandibular molar infection with tongue elevation, drooling, "
                "and stridor is Ludwig's angina. Airway security takes absolute priority (awake fiberoptic intubation or emergency "
                "tracheostomy; never lay patient supine for CT with unstable airway), combined with IV polymicrobial/anaerobic antibiotics and decompression."
            ),
        },
    },
    {
        "case_code": "ENT-002",
        "branch_code": "ent",
        "title": "Post-Auricular Fluctuant Swelling & Picket-Fence Fever",
        "phase": "Phase III Part 1",
        "difficulty": "INTERMEDIATE",
        "patient_age": 22,
        "patient_sex": "Female",
        "chief_complaint": "Severe right ear pain, high spiking fever, and swelling behind the ear",
        "patient_vignette": (
            "A 22-year-old woman had untreated right acute otitis media 2 weeks ago. She now presents with severe throbbing "
            "mastoid pain, spiking 'picket-fence' fevers with rigors, and a tender fluctuant swelling behind the right ear "
            "pushing the pinna downward and forward, obliterating the retroauricular groove. Otoscopy shows sagging of the posterosuperior meatal wall."
        ),
        "vitals_json": {"bp": "116/74 mmHg", "hr": "112 bpm", "rr": "20/min", "spo2": "98%", "temp": "39.8 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Acute Coalescent Mastoiditis with Subperiosteal Abscess & Lateral Sinus Thrombosis Risk",
            "primary_aliases": ["acute mastoiditis", "coalescent mastoiditis", "subperiosteal mastoid abscess"],
            "expected_differentials": ["furunculosis external auditory canal", "postauricular lymphadenitis", "meningitis", "cholesteatoma"],
            "key_history_terms": ["recent acute otitis media", "picket-fence spiking fever", "mastoid pain"],
            "key_exam_terms": ["pinna pushed downward forward", "postauricular fluctuant swelling", "sagging posterosuperior meatal wall"],
            "expected_investigations": ["hrct temporal bone", "contrast ct or mrv brain", "blood cultures", "pus culture"],
            "key_management_terms": ["iv broad spectrum cns-penetrating antibiotics", "urgent cortical mastoidectomy and myringotomy", "assess lateral sinus thrombosis"],
            "critical_red_flags": ["lateral sinus thrombosis", "intracranial brain abscess", "facial nerve palsy", "meningitis"],
            "aetcom_criteria": ["explain need for urgent ear surgery", "discuss hearing preservation"],
            "gold_reasoning": (
                "Post-ASOM retroauricular swelling displacing the pinna downward/forward with sagging posterosuperior canal wall indicates "
                "acute coalescent mastoiditis with subperiosteal abscess; picket-fence fever raises suspicion for lateral (sigmoid) sinus "
                "thrombophlebitis. Obtain HRCT temporal bone + MRV/CECT head, start IV antibiotics, and perform urgent cortical mastoidectomy."
            ),
        },
    },
    {
        "case_code": "OPH-001",
        "branch_code": "ophthalmology",
        "title": "Sudden Painful Red Eye, Colored Halos & Stony Hard Globe",
        "phase": "Phase III Part 1",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 64,
        "patient_sex": "Female",
        "chief_complaint": "Severe right eye pain, vomiting, blurred vision, and halos around lights",
        "patient_vignette": (
            "A 64-year-old hypermetropic woman developed sudden agonizing right ocular pain radiating to the forehead, nausea, "
            "and vomiting 4 hours ago after sitting in a darkened cinema. Examination shows circumcorneal congestion, steamy "
            "corneal edema, shallow anterior chamber, vertically oval mid-dilated fixed pupil, visual acuity counting fingers, and IOP 58 mmHg."
        ),
        "vitals_json": {"bp": "156/90 mmHg", "hr": "94 bpm", "rr": "18/min", "spo2": "98%", "temp": "36.8 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Acute Primary Angle-Closure Glaucoma",
            "primary_aliases": ["acute angle closure glaucoma", "angle-closure glaucoma", "aacg"],
            "expected_differentials": ["anterior uveitis", "infectious keratitis", "orbital cellulitis", "migraine cluster headache"],
            "key_history_terms": ["hypermetropia", "darkened room trigger", "halos around lights", "severe eye pain vomiting"],
            "key_exam_terms": ["iop 58 mmhg stony hard globe", "mid-dilated fixed pupil", "corneal edema", "shallow anterior chamber"],
            "expected_investigations": ["tonometry iop", "slit lamp examination", "gonioscopy both eyes after clearing cornea"],
            "key_management_terms": ["iv mannitol osmotic agent", "oral or iv acetazolamide", "topical timolol pilocarpine once iop drops", "definitive yag laser peripheral iridotomy both eyes"],
            "critical_red_flags": ["irreversible optic nerve ischemia blindness", "fellow eye angle closure risk"],
            "aetcom_criteria": ["explain sight-threatening urgency", "consent for laser peripheral iridotomy in both eyes"],
            "gold_reasoning": (
                "Hypermetropic patient in dim light developing mid-dilated fixed pupil, corneal edema, shallow AC, vomiting, and IOP 58 mmHg "
                "is acute primary angle-closure glaucoma. Lower IOP urgently with IV acetazolamide + IV mannitol + topical beta-blocker/alpha-agonist, "
                "followed by pilocarpine and bilateral laser peripheral iridotomy."
            ),
        },
    },
    {
        "case_code": "ORT-001",
        "branch_code": "orthopaedics",
        "title": "Post-Cast Tibial Fracture with Pain Out of Proportion & Paresthesia",
        "phase": "Phase III Part 2",
        "difficulty": "HIGH_ACUITY",
        "patient_age": 26,
        "patient_sex": "Male",
        "chief_complaint": "Escalating severe leg pain unrelieved by opioids 8 hours after below-knee cast",
        "patient_vignette": (
            "A 26-year-old man underwent closed reduction and below-knee POP casting 8 hours ago for a closed tibial shaft fracture. "
            "He now cries out with excruciating anterior leg pain unresponsive to IV morphine. The leg feels tense and swollen, "
            "passive dorsiflexion of the great toe produces agonizing pain, and he has numbness in the first dorsal web space. Dorsalis pedis pulse is still palpable."
        ),
        "vitals_json": {"bp": "144/88 mmHg", "hr": "112 bpm", "rr": "22/min", "spo2": "99%", "temp": "37.2 C"},
        "criteria_summary_json": STANDARD_CRITERIA,
        "rubric_json": {
            "expected_primary": "Acute Compartment Syndrome of the Leg",
            "primary_aliases": ["acute compartment syndrome", "compartment syndrome"],
            "expected_differentials": ["deep vein thrombosis", "arterial injury thrombosis", "cast pressure sore", "fat embolism syndrome"],
            "key_history_terms": ["tibial shaft fracture cast", "pain out of proportion", "unrelieved by morphine"],
            "key_exam_terms": ["pain on passive stretch of toes", "tense swollen compartment", "first web space paresthesia deep peroneal nerve", "pulse still palpable"],
            "expected_investigations": ["clinical diagnosis do not delay", "compartment pressure measurement if equivocal delta p <30", "serum ck renal function"],
            "key_management_terms": ["immediate bivalving and complete removal of cast and dressings", "keep limb at heart level not elevated", "emergent four-compartment fasciotomy"],
            "critical_red_flags": ["irreversible muscle necrosis", "volkmann ischemic contracture", "rhabdomyolysis acute kidney injury", "pulselessness is a late sign"],
            "aetcom_criteria": ["urgent surgical fasciotomy consent", "explain limb-saving necessity"],
            "gold_reasoning": (
                "Pain out of proportion unrelieved by opioids and exacerbated by passive toe stretch with deep peroneal paresthesia "
                "is diagnostic of acute compartment syndrome—palpable pulses do NOT rule it out. Immediately split and remove the cast down to skin, "
                "keep limb at heart level, and proceed to emergent 4-compartment fasciotomy."
            ),
        },
    },
]


def _upsert_user(db: Session, payload: dict) -> User:
    existing = db.scalar(select(User).where(User.email == payload["email"]))
    if existing:
        return existing
    user = User(
        email=payload["email"],
        password_hash=hash_password(DEMO_PASSWORD),
        full_name=payload["full_name"],
        role=payload["role"],
        roll_number=payload.get("roll_number"),
        phase=payload.get("phase"),
        primary_branch_code=payload.get("primary_branch_code"),
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def _upsert_exam_mark(db: Session, student: User, data: dict, updated_by: User) -> None:
    existing = db.scalar(
        select(ExamMark).where(
            ExamMark.student_id == student.id,
            ExamMark.branch_code == data["branch_code"],
            ExamMark.exam_type == data["exam_type"],
        )
    )
    if existing:
        return
    db.add(
        ExamMark(
            student_id=student.id,
            branch_code=data["branch_code"],
            subject_name=data["subject_name"],
            exam_type=data["exam_type"],
            theory_marks=data["theory_marks"],
            theory_max=data["theory_max"],
            practical_marks=data["practical_marks"],
            practical_max=data["practical_max"],
            updated_by_id=updated_by.id,
        )
    )


def _upsert_attendance(db: Session, student: User, data: dict, updated_by: User) -> None:
    branch_code = data.get("branch_code", "ALL")
    existing = db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.student_id == student.id,
            AttendanceRecord.component == data["component"],
            AttendanceRecord.branch_code == branch_code,
        )
    )
    if existing:
        return
    db.add(
        AttendanceRecord(
            student_id=student.id,
            component=data["component"],
            branch_code=branch_code,
            attended_sessions=data["attended_sessions"],
            total_sessions=data["total_sessions"],
            attended_percent=data["attended_percent"],
            logbook_verified=data.get("logbook_verified", True),
            updated_by_id=updated_by.id,
        )
    )


def _seed_submission(
    db: Session,
    student: User,
    case: ClinicalCase,
    branch_code: str,
    payload: dict,
    reviewer: User | None = None,
    faculty_override: dict | None = None,
) -> None:
    existing = db.scalar(
        select(DiagnosisSubmission).where(
            DiagnosisSubmission.student_id == student.id,
            DiagnosisSubmission.case_id == case.id,
        )
    )
    if existing:
        return

    aad = f"submission:{student.id}:{case.id}"
    encrypted_payload = encrypt_json(payload, aad=aad)
    digest = sha256_hex(encrypted_payload)

    sub = DiagnosisSubmission(
        student_id=student.id,
        case_id=case.id,
        encrypted_payload=encrypted_payload,
        encryption_alg="AES-256-GCM",
        payload_sha256=digest,
        status="FACULTY_REVIEWED" if faculty_override else "EVALUATED",
    )
    db.add(sub)
    db.flush()

    from app.ml.predictor import get_evaluator

    ml_out = get_evaluator().evaluate(payload, case.rubric_json, branch_code)
    faculty_notes_enc = None
    if faculty_override and reviewer:
        faculty_notes_enc = encrypt_text(
            faculty_override["faculty_notes"], aad=f"faculty_note:{sub.id}"
        )

    db.add(
        EvaluationResult(
            submission_id=sub.id,
            ml_score=ml_out["ml_score"],
            verdict=ml_out["verdict"],
            confidence=ml_out["confidence"],
            rubric_breakdown_json=ml_out["rubric_breakdown"],
            missed_red_flags_json=ml_out["missed_red_flags"],
            cognitive_scores_json=ml_out["cognitive_scores"],
            feedback_json=ml_out["feedback"],
            latency_ms=ml_out["latency_ms"],
            model_version=ml_out["model_version"],
            faculty_verdict=faculty_override["faculty_verdict"] if faculty_override else None,
            faculty_score=faculty_override["faculty_score"] if faculty_override else None,
            faculty_notes_enc=faculty_notes_enc,
            reviewed_by_id=reviewer.id if faculty_override and reviewer else None,
            reviewed_at=utcnow() if faculty_override else None,
        )
    )


def seed_database(db: Session) -> None:
    """Populate branches, clinical cases, demo users, academic records, and 4 encrypted submissions."""
    # 1. Branches
    branch_map: dict[str, Branch] = {}
    for b_data in BRANCH_SEEDS:
        branch = db.scalar(select(Branch).where(Branch.code == b_data["code"]))
        if not branch:
            branch = Branch(**b_data)
            db.add(branch)
            db.flush()
        branch_map[branch.code] = branch

    # 2. Users
    mehta = _upsert_user(
        db,
        {
            "email": "dr.mehta@medcbme.edu",
            "full_name": "Dr. Arvind Mehta",
            "role": "FACULTY_ADMIN",
            "phase": "Dean / Senior Examiner",
            "primary_branch_code": "medicine",
        },
    )
    sharma = _upsert_user(
        db,
        {
            "email": "dr.sharma@medcbme.edu",
            "full_name": "Dr. Kavita Sharma",
            "role": "FACULTY_ADMIN",
            "phase": "HOD Obstetrics & Gynaecology",
            "primary_branch_code": "obgyn",
        },
    )

    aarav = _upsert_user(
        db,
        {
            "email": "aarav.patel@medcbme.edu",
            "full_name": "Aarav Patel",
            "role": "STUDENT",
            "roll_number": "MBBS-2022-014",
            "phase": "Phase III Part 2",
            "primary_branch_code": "obgyn",
        },
    )
    diya = _upsert_user(
        db,
        {
            "email": "diya.nair@medcbme.edu",
            "full_name": "Diya Nair",
            "role": "STUDENT",
            "roll_number": "MBBS-2022-031",
            "phase": "Phase III Part 2",
            "primary_branch_code": "neurosurgery",
        },
    )
    rohan = _upsert_user(
        db,
        {
            "email": "rohan.verma@medcbme.edu",
            "full_name": "Rohan Verma",
            "role": "STUDENT",
            "roll_number": "MBBS-2023-078",
            "phase": "Phase III Part 1",
            "primary_branch_code": "medicine",
        },
    )
    ananya = _upsert_user(
        db,
        {
            "email": "ananya.iyer@medcbme.edu",
            "full_name": "Ananya Iyer",
            "role": "STUDENT",
            "roll_number": "CRMI-2021-005",
            "phase": "CRMI Intern",
            "primary_branch_code": "medicine",
        },
    )

    # 3. Clinical Cases
    case_map: dict[str, ClinicalCase] = {}
    for c_data in CASE_SEEDS:
        existing_case = db.scalar(select(ClinicalCase).where(ClinicalCase.case_code == c_data["case_code"]))
        if not existing_case:
            branch = branch_map[c_data["branch_code"]]
            existing_case = ClinicalCase(
                case_code=c_data["case_code"],
                branch_id=branch.id,
                title=c_data["title"],
                phase=c_data["phase"],
                difficulty=c_data["difficulty"],
                patient_age=c_data["patient_age"],
                patient_sex=c_data["patient_sex"],
                chief_complaint=c_data["chief_complaint"],
                patient_vignette=c_data["patient_vignette"],
                vitals_json=c_data["vitals_json"],
                criteria_summary_json=c_data["criteria_summary_json"],
                rubric_json=c_data["rubric_json"],
                created_by_id=mehta.id,
            )
            db.add(existing_case)
            db.flush()
        case_map[existing_case.case_code] = existing_case

    # 4. Exam Marks
    marks_seed = [
        (aarav, {"branch_code": "obgyn", "subject_name": "Obstetrics & Gynaecology", "exam_type": "UNIVERSITY", "theory_marks": 78, "theory_max": 100, "practical_marks": 82, "practical_max": 100}),
        (aarav, {"branch_code": "medicine", "subject_name": "General Medicine", "exam_type": "UNIVERSITY", "theory_marks": 76, "theory_max": 100, "practical_marks": 79, "practical_max": 100}),
        (aarav, {"branch_code": "neurosurgery", "subject_name": "Surgery & Neurosurgery", "exam_type": "INTERNAL", "theory_marks": 72, "theory_max": 100, "practical_marks": 74, "practical_max": 100}),
        (aarav, {"branch_code": "medicine", "subject_name": "NExT Step 1 Comprehensive", "exam_type": "NEXT_MOCK", "theory_marks": 144, "theory_max": 200, "practical_marks": 0, "practical_max": 0}),
        (diya, {"branch_code": "obgyn", "subject_name": "Obstetrics & Gynaecology", "exam_type": "UNIVERSITY", "theory_marks": 84, "theory_max": 100, "practical_marks": 86, "practical_max": 100}),
        (diya, {"branch_code": "neurosurgery", "subject_name": "Neurosurgery & Trauma", "exam_type": "INTERNAL", "theory_marks": 46, "theory_max": 100, "practical_marks": 36, "practical_max": 100}),
        (diya, {"branch_code": "medicine", "subject_name": "General Medicine", "exam_type": "INTERNAL", "theory_marks": 65, "theory_max": 100, "practical_marks": 68, "practical_max": 100}),
        (rohan, {"branch_code": "medicine", "subject_name": "General Medicine", "exam_type": "INTERNAL", "theory_marks": 48, "theory_max": 100, "practical_marks": 34, "practical_max": 100}),
        (rohan, {"branch_code": "obgyn", "subject_name": "Obstetrics & Gynaecology", "exam_type": "INTERNAL", "theory_marks": 52, "theory_max": 100, "practical_marks": 38, "practical_max": 100}),
        (rohan, {"branch_code": "paediatrics", "subject_name": "Paediatrics", "exam_type": "INTERNAL", "theory_marks": 56, "theory_max": 100, "practical_marks": 54, "practical_max": 100}),
        (ananya, {"branch_code": "medicine", "subject_name": "NExT Step 1 Medicine", "exam_type": "NEXT_STEP1", "theory_marks": 156, "theory_max": 200, "practical_marks": 0, "practical_max": 0}),
        (ananya, {"branch_code": "obgyn", "subject_name": "NExT Step 1 OBGYN", "exam_type": "NEXT_STEP1", "theory_marks": 164, "theory_max": 200, "practical_marks": 0, "practical_max": 0}),
        (ananya, {"branch_code": "neurosurgery", "subject_name": "NExT Step 1 Surgery & Allied", "exam_type": "NEXT_STEP1", "theory_marks": 148, "theory_max": 200, "practical_marks": 0, "practical_max": 0}),
        (ananya, {"branch_code": "obgyn", "subject_name": "Obstetrics & Gynaecology", "exam_type": "UNIVERSITY", "theory_marks": 85, "theory_max": 100, "practical_marks": 88, "practical_max": 100}),
    ]
    for student_obj, m_data in marks_seed:
        _upsert_exam_mark(db, student_obj, m_data, mehta)

    # 5. Attendance Records
    attendance_seed = [
        (aarav, {"component": "THEORY", "attended_sessions": 91, "total_sessions": 100, "attended_percent": 91.0, "logbook_verified": True}),
        (aarav, {"component": "PRACTICAL", "attended_sessions": 92, "total_sessions": 100, "attended_percent": 92.0, "logbook_verified": True}),
        (aarav, {"component": "AETCOM", "attended_sessions": 19, "total_sessions": 20, "attended_percent": 95.0, "logbook_verified": True}),
        (aarav, {"component": "FOUNDATION", "attended_sessions": 27, "total_sessions": 30, "attended_percent": 90.0, "logbook_verified": True}),
        (aarav, {"component": "FAP", "attended_sessions": 23, "total_sessions": 25, "attended_percent": 92.0, "logbook_verified": True}),
        (aarav, {"component": "ELECTIVES", "attended_sessions": 18, "total_sessions": 20, "attended_percent": 90.0, "logbook_verified": True}),

        (diya, {"component": "THEORY", "attended_sessions": 82, "total_sessions": 100, "attended_percent": 82.0, "logbook_verified": True}),
        (diya, {"component": "PRACTICAL", "attended_sessions": 84, "total_sessions": 100, "attended_percent": 84.0, "logbook_verified": True}),
        (diya, {"component": "AETCOM", "attended_sessions": 18, "total_sessions": 20, "attended_percent": 90.0, "logbook_verified": True}),
        (diya, {"component": "ELECTIVES", "attended_sessions": 16, "total_sessions": 20, "attended_percent": 80.0, "logbook_verified": True}),

        (rohan, {"component": "THEORY", "attended_sessions": 68, "total_sessions": 100, "attended_percent": 68.0, "logbook_verified": True}),
        (rohan, {"component": "PRACTICAL", "attended_sessions": 64, "total_sessions": 100, "attended_percent": 64.0, "logbook_verified": True}),
        (rohan, {"component": "AETCOM", "attended_sessions": 11, "total_sessions": 20, "attended_percent": 54.0, "logbook_verified": False}),
        (rohan, {"component": "FAP", "attended_sessions": 18, "total_sessions": 25, "attended_percent": 72.0, "logbook_verified": True}),
        (rohan, {"component": "ELECTIVES", "attended_sessions": 16, "total_sessions": 20, "attended_percent": 80.0, "logbook_verified": False}),

        (ananya, {"component": "THEORY", "attended_sessions": 94, "total_sessions": 100, "attended_percent": 94.0, "logbook_verified": True}),
        (ananya, {"component": "PRACTICAL", "attended_sessions": 96, "total_sessions": 100, "attended_percent": 96.0, "logbook_verified": True}),
        (ananya, {"component": "AETCOM", "attended_sessions": 19, "total_sessions": 20, "attended_percent": 95.0, "logbook_verified": True}),
        (ananya, {"component": "FAP", "attended_sessions": 24, "total_sessions": 25, "attended_percent": 96.0, "logbook_verified": True}),
        (ananya, {"component": "ELECTIVES", "attended_sessions": 18, "total_sessions": 20, "attended_percent": 90.0, "logbook_verified": True}),
    ]
    for student_obj, a_data in attendance_seed:
        _upsert_attendance(db, student_obj, a_data, mehta)

    # 6. Pre-evaluated Encrypted Submissions (4 submissions across branches & performance levels)
    _seed_submission(
        db,
        aarav,
        case_map["OBG-001"],
        "obgyn",
        {
            "primary_diagnosis": "Severe Pre-eclampsia with HELLP Syndrome",
            "differentials": ["Eclampsia", "Acute fatty liver of pregnancy", "Placental abruption"],
            "history_findings": "34 weeks gestation with severe frontal headache, blurred vision, scotomata, RUQ pain, and dark urine.",
            "exam_findings": "Severe hypertension 172/114 mmHg, brisk deep tendon reflexes with ankle clonus, pedal edema, and RUQ tenderness.",
            "investigations": ["CBC with platelet count", "Liver function tests AST ALT LDH", "Coagulation profile PT INR", "Renal function", "CTG and fetal ultrasound"],
            "management_plan": "Start IV magnesium sulfate loading and maintenance for seizure prophylaxis, IV labetalol for BP control, crossmatch blood/platelets, and expedite delivery after maternal stabilization.",
            "red_flags_identified": ["Imminent eclampsia", "Hepatic subcapsular hematoma rupture", "Disseminated intravascular coagulation", "Placental abruption"],
            "aetcom_notes": "Counselled patient and husband empathetically on maternal-fetal urgency and obtained informed consent for urgent delivery.",
        },
        reviewer=sharma,
        faculty_override={
            "faculty_verdict": "COMPETENT",
            "faculty_score": 92.0,
            "faculty_notes": "Exemplary obstetric triage, MgSO4 & labetalol dosing prioritized alongside DIC/hepatic rupture vigilance and empathetic AETCOM consent.",
        },
    )

    _seed_submission(
        db,
        diya,
        case_map["OBG-002"],
        "obgyn",
        {
            "primary_diagnosis": "Ruptured Ectopic Pregnancy with Hemorrhagic Shock",
            "differentials": ["Hemorrhagic ovarian cyst", "Ovarian torsion", "Threatened abortion"],
            "history_findings": "7 weeks amenorrhoea with sudden right iliac fossa pain radiating to right shoulder tip, syncope, and vaginal spotting.",
            "exam_findings": "BP 82/52 mmHg, HR 126 bpm, pallor, guarding, rebound tenderness, and severe cervical motion tenderness.",
            "investigations": ["Urine pregnancy test and beta-hCG", "Bedside FAST and transvaginal ultrasound", "Blood group crossmatch", "CBC hemoglobin"],
            "management_plan": "Establish two large-bore IV lines with crystalloid resuscitation, transfuse packed RBCs, and proceed to emergency laparotomy/laparoscopic salpingectomy; give Anti-D if Rh negative.",
            "red_flags_identified": ["Hemorrhagic shock", "Massive hemoperitoneum", "Cardiovascular collapse"],
            "aetcom_notes": "Obtained urgent surgical consent and provided sensitive grief support regarding pregnancy loss.",
        },
    )

    _seed_submission(
        db,
        diya,
        case_map["NEU-001"],
        "neurosurgery",
        {
            "primary_diagnosis": "Concussion with Acute Subdural Bleed",
            "differentials": ["Skull fracture", "Cerebral contusion"],
            "history_findings": "Motorcyclist with head trauma and brief loss of consciousness followed by drowsiness.",
            "exam_findings": "GCS 8 with weakness on the right side and slow pulse.",
            "investigations": ["Skull X-ray", "Observation for 6 hours"],
            "management_plan": "Give IV fluids, analgesia, and monitor neuro-vitals in the ward.",
            "red_flags_identified": ["Raised ICP"],
            "aetcom_notes": "Informed relatives that patient needs observation.",
        },
    )

    _seed_submission(
        db,
        rohan,
        case_map["MED-001"],
        "medicine",
        {
            "primary_diagnosis": "Unstable Angina",
            "differentials": ["GERD", "Costochondritis"],
            "history_findings": "Chest pain radiating to arm for 2 hours in a smoker.",
            "exam_findings": "Low BP and crackles in lung bases.",
            "investigations": ["ECG", "Chest X-ray"],
            "management_plan": "Give sublingual nitroglycerin, beta-blocker, and observe.",
            "red_flags_identified": [],
            "aetcom_notes": "Told patient to stop smoking.",
        },
    )

    # Initial system seed audit log if empty
    if db.scalar(select(AuditLog.id).limit(1)) is None:
        db.add(
            AuditLog(
                actor_id=mehta.id,
                actor_email=mehta.email,
                action="SYSTEM_SEED",
                target_type="database",
                target_id="initial",
                details_json={"branches": len(BRANCH_SEEDS), "cases": len(CASE_SEEDS), "submissions_seeded": 4},
                ip_address="127.0.0.1",
            )
        )

    db.commit()
