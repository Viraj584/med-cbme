"""Curated multi-branch clinical case rubrics and training corpus generator.

Covers all 7 NMC CBME clinical branches with realistic diagnostic cases,
paraphrase variations, and diverse student performance profiles for hybrid
rubric + ML training.
"""

from __future__ import annotations

import random
from typing import Any

from app.ml.rubric_engine import (
    BRANCH_DEFAULT_WEIGHTS,
    FEATURE_KEYS,
    evaluate_rubric,
    submission_to_clinical_text,
)

CLINICAL_CASES: list[dict[str, Any]] = [
    # 1. OBGYN
    {
        "case_id": "obgyn_ectopic_pregnancy",
        "branch_code": "obgyn",
        "rubric": {
            "expected_primary": [
                "Ruptured ectopic pregnancy",
                "Ectopic pregnancy",
                "Tubal ectopic pregnancy",
            ],
            "expected_differentials": [
                "Threatened abortion",
                "Ruptured ovarian cyst",
                "Acute appendicitis",
                "Pelvic inflammatory disease",
            ],
            "key_history_terms": [
                "amenorrhea",
                "last menstrual period",
                "unilateral lower abdominal pain",
                "vaginal bleeding",
                "previous pelvic infection",
            ],
            "key_exam_terms": [
                "tachycardia",
                "hypotension",
                "abdominal guarding",
                "cervical motion tenderness",
                "pallor",
            ],
            "expected_investigations": [
                "Urine pregnancy test / serum beta-hCG",
                "Transvaginal ultrasound",
                "Complete blood count",
                "Blood grouping and crossmatch",
            ],
            "key_management_terms": [
                "IV fluid resuscitation",
                "Blood transfusion",
                "Emergency laparoscopy or laparotomy",
                "Salpingectomy",
                "Anti-D immunoglobulin if Rh negative",
            ],
            "critical_red_flags": [
                "Hemodynamic instability / hemorrhagic shock",
                "Peritoneal signs / free fluid in pouch of Douglas",
                "Shoulder tip pain / diaphragmatic irritation",
            ],
            "aetcom_criteria": [
                "Empathetic communication regarding pregnancy loss",
                "Informed consent for emergency surgery",
                "Privacy and family counselling",
            ],
            "gold_reasoning": (
                "Reproductive-age woman presenting with secondary amenorrhea, acute unilateral iliac fossa pain, "
                "scant vaginal bleeding, pallor, tachycardia, and hypotension has a ruptured tubal ectopic pregnancy "
                "until proven otherwise. Cervical motion tenderness and hemoperitoneum on transvaginal ultrasound "
                "with positive beta-hCG confirm the diagnosis. Immediate large-bore IV resuscitation, crossmatched "
                "blood transfusion, emergency surgical salpingectomy/laparoscopy, and empathetic counselling with "
                "surgical consent are mandatory."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["obgyn"],
        },
        "synonyms": {
            "primary": ["Ruptured tubal pregnancy", "Ectopic gestation with hemoperitoneum", "Ruptured ectopic"],
            "wrong_primary": ["Incomplete miscarriage", "Ovarian torsion", "Acute gastroenteritis"],
            "history_extras": ["6 weeks amenorrhoea", "LMP 7 weeks ago", "spotting per vaginum", "history of PID"],
            "exam_extras": ["BP 84/56 mmHg", "HR 124 bpm", "marked pallor", "rebound tenderness"],
            "investigations_syn": ["serum bhcg", "TVS USG", "CBC", "crossmatch"],
            "management_syn": ["two wide bore IV lines with normal saline", "packed RBC transfusion", "urgent salpingectomy", "Rh anti-D"],
            "red_flags_syn": ["hypovolemic shock", "hemoperitoneum in cul-de-sac", "shoulder tip pain"],
            "aetcom_syn": ["counsel family empathetically about pregnancy loss", "obtain informed consent for surgery", "maintain confidentiality"],
        },
    },
    {
        "case_id": "obgyn_severe_preeclampsia",
        "branch_code": "obgyn",
        "rubric": {
            "expected_primary": [
                "Severe pre-eclampsia",
                "Pre-eclampsia with severe features",
                "Impending eclampsia",
            ],
            "expected_differentials": [
                "Gestational hypertension",
                "HELLP syndrome",
                "Chronic hypertension with superimposed pre-eclampsia",
                "Acute fatty liver of pregnancy",
            ],
            "key_history_terms": [
                "gestational age above 20 weeks",
                "severe headache",
                "visual blurring",
                "epigastric pain",
                "pedal edema",
            ],
            "key_exam_terms": [
                "blood pressure >= 160/110",
                "brisk deep tendon reflexes",
                "clonus",
                "fetal heart rate",
                "right upper quadrant tenderness",
            ],
            "expected_investigations": [
                "Urine protein / spot PCR",
                "Complete blood count with platelets",
                "Liver function test",
                "Renal function test",
                "Obstetric ultrasound with Doppler",
            ],
            "key_management_terms": [
                "Magnesium sulfate Pritchard regimen",
                "IV labetalol or hydralazine antihypertensive",
                "Expedite delivery after stabilization",
                "Strict input output monitoring",
            ],
            "critical_red_flags": [
                "Impending eclampsia / hyperreflexia with clonus",
                "Severe hypertension >= 160/110 risk of stroke",
                "HELLP syndrome / thrombocytopenia",
            ],
            "aetcom_criteria": [
                "Explain maternal and fetal risks clearly",
                "Informed consent for magnesium sulfate and delivery",
                "Reassure anxious family empathetically",
            ],
            "gold_reasoning": (
                "Third-trimester primigravida with BP >= 160/110 mmHg, proteinuria, frontal headache, visual "
                "disturbances, epigastric pain, and brisk reflexes with clonus represents severe pre-eclampsia "
                "with impending eclampsia. Immediate seizure prophylaxis with MgSO4, controlled BP reduction using "
                "IV labetalol, HELLP laboratory panel, fetal surveillance, and planned delivery following maternal "
                "stabilization prevent maternal stroke and eclampsia."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["obgyn"],
        },
        "synonyms": {
            "primary": ["Pre-eclampsia with severe features", "Severe pregnancy induced hypertension", "Impending eclampsia"],
            "wrong_primary": ["Migraine in pregnancy", "Benign gestational edema", "Gastritis"],
            "history_extras": ["34 weeks GA", "throbbing headache", "scotomata", "right upper quadrant pain"],
            "exam_extras": ["BP 174/116", "hyperreflexia", "ankle clonus", "FHR 142 bpm"],
            "investigations_syn": ["urine albumin dipstick", "platelet count", "LFT", "KFT", "USG Doppler"],
            "management_syn": ["loading dose MgSO4", "IV labetalol", "deliver after stabilization", "urine output charting"],
            "red_flags_syn": ["clonus indicating impending eclampsia", "severe hypertension >= 160/110 stroke risk", "HELLP thrombocytopenia"],
            "aetcom_syn": ["clear risk communication to mother and family", "consent for MgSO4 and induction", "empathetic reassurance"],
        },
    },
    # 2. NEUROSURGERY
    {
        "case_id": "neurosurgery_acute_sdh",
        "branch_code": "neurosurgery",
        "rubric": {
            "expected_primary": [
                "Acute subdural hematoma",
                "Acute SDH",
                "Traumatic subdural hematoma",
            ],
            "expected_differentials": [
                "Epidural hematoma",
                "Traumatic subarachnoid hemorrhage",
                "Diffuse axonal injury",
                "Intracerebral contusion",
            ],
            "key_history_terms": [
                "head trauma",
                "progressive altered sensorium",
                "anticoagulant or alcohol use",
                "vomiting",
            ],
            "key_exam_terms": [
                "low GCS score",
                "anisocoria / dilated fixed pupil",
                "contralateral hemiparesis",
                "Cushing triad",
            ],
            "expected_investigations": [
                "Urgent non-contrast CT head",
                "Coagulation profile PT INR",
                "Complete blood count and grouping",
                "Serum electrolytes",
            ],
            "key_management_terms": [
                "Airway protection / endotracheal intubation",
                "Head elevation 30 degrees",
                "Osmotherapy with mannitol or hypertonic saline",
                "Reverse anticoagulation",
                "Emergency decompressive craniotomy",
            ],
            "critical_red_flags": [
                "Uncal herniation / blown pupil",
                "Declining GCS <= 8",
                "Midline shift / raised ICP",
            ],
            "aetcom_criteria": [
                "Urgent prognosis communication with relatives",
                "High-risk neurosurgical informed consent",
            ],
            "gold_reasoning": (
                "Elderly or trauma patient with declining GCS, ipsilateral pupillary dilatation, and contralateral "
                "hemiparesis after head injury indicates an acute subdural hematoma causing uncal herniation and "
                "raised intracranial pressure. Crescent-shaped hyperdensity crossing suture lines on urgent NCCT "
                "head confirms SDH. Immediate airway intubation, head-end elevation, mannitol/hypertonic saline, "
                "coagulopathy reversal, and emergent craniotomy evacuation are life-saving."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["neurosurgery"],
        },
        "synonyms": {
            "primary": ["Acute SDH", "Subdural haemorrhage with mass effect", "Acute traumatic SDH"],
            "wrong_primary": ["Ischemic stroke", "Migraine", "Simple concussion"],
            "history_extras": ["fall on head", "warfarin therapy", "deteriorating consciousness", "projectile vomiting"],
            "exam_extras": ["GCS 7/15", "right pupil dilated non-reactive", "left hemiplegia", "bradycardia with hypertension"],
            "investigations_syn": ["urgent NCCT brain", "PT INR", "CBC crossmatch", "electrolytes"],
            "management_syn": ["intubate for airway", "30 degree head up", "IV mannitol", "vitamin K PCC", "decompressive craniectomy"],
            "red_flags_syn": ["blown pupil uncal herniation", "GCS below 8", "severe midline shift raised ICP"],
            "aetcom_syn": ["explain critical prognosis to family", "high-risk surgical consent"],
        },
    },
    {
        "case_id": "neurosurgery_glioblastoma_icp",
        "branch_code": "neurosurgery",
        "rubric": {
            "expected_primary": [
                "Glioblastoma with raised intracranial pressure",
                "High grade glioma",
                "Glioblastoma multiforme",
            ],
            "expected_differentials": [
                "Brain metastasis",
                "Brain abscess",
                "Primary CNS lymphoma",
                "Tuberculoma",
            ],
            "key_history_terms": [
                "early morning headache",
                "projectile vomiting",
                "focal seizures",
                "progressive personality or motor change",
            ],
            "key_exam_terms": [
                "papilledema",
                "focal neurological deficit",
                "GCS assessment",
                "cranial nerve palsy",
            ],
            "expected_investigations": [
                "Contrast MRI brain",
                "MR spectroscopy / perfusion",
                "Baseline CBC and metabolic panel",
            ],
            "key_management_terms": [
                "IV dexamethasone for vasogenic edema",
                "Levetiracetam seizure prophylaxis",
                "Neurosurgical maximal safe resection",
                "Avoid lumbar puncture",
            ],
            "critical_red_flags": [
                "Raised ICP / papilledema risk of coning",
                "Status epilepticus or progressive stupor",
                "Contraindication to lumbar puncture",
            ],
            "aetcom_criteria": [
                "Breaking bad news sensitively using SPIKES",
                "Discuss multidisciplinary oncology goals and consent",
            ],
            "gold_reasoning": (
                "Subacute progressive early-morning headache, vomiting, new-onset focal seizures, and papilledema "
                "with ring-enhancing necrotic mass and perilesional edema on contrast MRI brain strongly suggest "
                "glioblastoma multiforme with raised ICP. Lumbar puncture is strictly contraindicated due to herniation "
                "risk. Start IV dexamethasone and levetiracetam, plan maximal safe microsurgical resection followed by "
                "adjuvant chemoradiation, and break bad news empathetically."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["neurosurgery"],
        },
        "synonyms": {
            "primary": ["GBM with raised ICP", "Glioblastoma multiforme", "Malignant space occupying lesion brain"],
            "wrong_primary": ["Tension headache", "Viral meningitis", "Benign migraine"],
            "history_extras": ["morning headache worse on coughing", "focal motor seizures", "personality changes"],
            "exam_extras": ["bilateral papilledema", "right pronator drift", "GCS 14/15", "sixth nerve palsy"],
            "investigations_syn": ["MRI brain with gadolinium", "MR spectroscopy", "CBC RFT"],
            "management_syn": ["dexamethasone", "levetiracetam", "surgical tumor resection", "do not perform LP"],
            "red_flags_syn": ["papilledema raised ICP herniation", "worsening sensorium", "lumbar puncture contraindicated"],
            "aetcom_syn": ["sensitive breaking bad news", "shared decision making and consent"],
        },
    },
    # 3. MEDICINE
    {
        "case_id": "medicine_acute_stemi",
        "branch_code": "medicine",
        "rubric": {
            "expected_primary": [
                "Acute ST-elevation myocardial infarction",
                "Anterior wall STEMI",
                "Acute myocardial infarction",
            ],
            "expected_differentials": [
                "Aortic dissection",
                "Pulmonary embolism",
                "Unstable angina / NSTEMI",
                "Acute pericarditis",
            ],
            "key_history_terms": [
                "central crushing chest pain",
                "radiation to left arm or jaw",
                "diaphoresis",
                "cardiovascular risk factors",
            ],
            "key_exam_terms": [
                "tachycardia or hypotension",
                "S3 gallop or basal crepitations",
                "jugular venous pressure",
                "equal bilateral pulses",
            ],
            "expected_investigations": [
                "12-lead ECG within 10 minutes",
                "Cardiac troponin I or T",
                "Chest X-ray portable",
                "Lipid profile and renal function",
            ],
            "key_management_terms": [
                "Dual antiplatelet aspirin and ticagrelor or clopidogrel",
                "Primary PCI or thrombolysis",
                "Anticoagulation with heparin",
                "High-intensity statin",
            ],
            "critical_red_flags": [
                "Cardiogenic shock / hypotension",
                "Ventricular arrhythmia",
                "Acute pulmonary edema",
            ],
            "aetcom_criteria": [
                "Urgent consent for primary PCI or thrombolysis",
                "Clear explanation of critical cardiac event to family",
            ],
            "gold_reasoning": (
                "Middle-aged patient with crushing retrosternal chest pain radiating to left arm, diaphoresis, and "
                "ST-segment elevation on 12-lead ECG has acute STEMI. After ruling out aortic dissection via bilateral "
                "pulses and chest exam, give loading aspirin + P2Y12 inhibitor, anticoagulate, and activate emergent "
                "primary PCI (or fibrinolysis if PCI delayed >120 min), monitoring closely for cardiogenic shock and "
                "arrhythmias while obtaining rapid procedural consent."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["medicine"],
        },
        "synonyms": {
            "primary": ["Anterior STEMI", "Acute MI", "ST elevation myocardial infarction"],
            "wrong_primary": ["GERD", "Costochondritis", "Panic attack"],
            "history_extras": ["retrosternal tightness", "pain radiating to jaw", "profuse sweating", "smoker diabetic"],
            "exam_extras": ["BP 94/60", "basal crackles", "elevated JVP", "equal radial pulses"],
            "investigations_syn": ["stat 12 lead EKG", "troponin I", "CXR", "RFT lipid profile"],
            "management_syn": ["aspirin 300 mg plus clopidogrel", "urgent angioplasty PCI", "unfractionated heparin", "atorvastatin 80 mg"],
            "red_flags_syn": ["cardiogenic shock", "ventricular tachycardia", "pulmonary edema"],
            "aetcom_syn": ["informed consent for angioplasty", "reassure and counsel family clearly"],
        },
    },
    {
        "case_id": "medicine_dka",
        "branch_code": "medicine",
        "rubric": {
            "expected_primary": [
                "Diabetic ketoacidosis",
                "DKA",
            ],
            "expected_differentials": [
                "Hyperosmolar hyperglycemic state",
                "Sepsis with lactic acidosis",
                "Alcoholic ketoacidosis",
                "Acute abdomen",
            ],
            "key_history_terms": [
                "polyuria and polydipsia",
                "missed insulin doses or infection",
                "abdominal pain and vomiting",
                "type 1 diabetes",
            ],
            "key_exam_terms": [
                "Kussmaul breathing",
                "dehydration / dry mucosa",
                "fruity acetone breath",
                "tachycardia",
            ],
            "expected_investigations": [
                "Arterial blood gas pH and bicarbonate",
                "Blood glucose and serum ketones",
                "Serum electrolytes potassium",
                "Renal function and infection screen",
            ],
            "key_management_terms": [
                "Isotonic normal saline IV fluid resuscitation",
                "IV regular insulin infusion",
                "Potassium replacement before insulin if low",
                "Treat precipitating infection",
            ],
            "critical_red_flags": [
                "Severe metabolic acidosis pH < 7.0",
                "Hypokalemia precipitating arrhythmia",
                "Cerebral edema / altered sensorium",
            ],
            "aetcom_criteria": [
                "Counsel on insulin adherence and sick-day rules",
                "Non-judgmental empathetic education",
            ],
            "gold_reasoning": (
                "Young diabetic presenting with polyuria, vomiting, abdominal pain, dehydration, Kussmaul respiration, "
                "hyperglycemia, ketonemia, and high-anion-gap metabolic acidosis has DKA. Management prioritizes "
                "0.9% normal saline resuscitation, verifying serum potassium before starting fixed-rate IV regular "
                "insulin infusion, electrolyte monitoring, treating triggers, and non-judgmental adherence counselling."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["medicine"],
        },
        "synonyms": {
            "primary": ["DKA", "Diabetic ketoacidosis with severe acidosis"],
            "wrong_primary": ["Acute gastritis", "Hypoglycemia", "Chronic kidney disease"],
            "history_extras": ["skipped insulin", "excessive thirst and urination", "vomiting"],
            "exam_extras": ["deep rapid breathing", "sunken eyes", "ketotic breath", "HR 118"],
            "investigations_syn": ["ABG", "capillary blood glucose and urine ketones", "serum potassium", "CBC blood culture"],
            "management_syn": ["IV 0.9% NS", "regular insulin infusion", "KCl supplementation", "antibiotics for sepsis"],
            "red_flags_syn": ["severe acidosis", "hypokalemia risk of arrhythmia", "cerebral edema altered mental status"],
            "aetcom_syn": ["empathetic insulin adherence counseling", "educate sick day management"],
        },
    },
    # 4. PAEDIATRICS
    {
        "case_id": "paediatrics_bacterial_meningitis",
        "branch_code": "paediatrics",
        "rubric": {
            "expected_primary": [
                "Acute bacterial meningitis",
                "Pediatric bacterial meningitis",
            ],
            "expected_differentials": [
                "Viral meningoencephalitis",
                "Cerebral malaria",
                "Septicemia",
                "Febrile seizure",
            ],
            "key_history_terms": [
                "high fever",
                "lethargy or irritability",
                "poor feeding",
                "immunization status",
                "seizures",
            ],
            "key_exam_terms": [
                "neck stiffness / Kernig or Brudzinski sign",
                "bulging anterior fontanelle",
                "non-blanching petechial rash",
                "altered consciousness",
            ],
            "expected_investigations": [
                "Blood culture",
                "Lumbar puncture CSF analysis if no contraindication",
                "Complete blood count and CRP",
                "Serum glucose and electrolytes",
            ],
            "key_management_terms": [
                "Immediate empiric IV ceftriaxone plus vancomycin",
                "IV dexamethasone before or with antibiotics",
                "Airway breathing circulation stabilization",
                "Anticonvulsants for seizures",
            ],
            "critical_red_flags": [
                "Petechial / purpuric rash meningococcemia",
                "Raised ICP / bulging fontanelle contraindication to immediate LP",
                "Status epilepticus or septic shock",
            ],
            "aetcom_criteria": [
                "Empathetic communication with distressed parents",
                "Informed consent for lumbar puncture",
                "Explain chemoprophylaxis for close contacts",
            ],
            "gold_reasoning": (
                "Febrile child with irritability, poor feeding, neck stiffness, bulging fontanelle, and petechial "
                "rash has acute bacterial meningitis until proven otherwise. Draw blood cultures and administer "
                "empiric IV ceftriaxone + vancomycin with dexamethasone immediately without waiting for LP if raised "
                "ICP signs exist. Counsel parents empathetically, obtain LP consent when safe, and advise contact prophylaxis."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["paediatrics"],
        },
        "synonyms": {
            "primary": ["Bacterial meningitis", "Pyogenic meningitis", "Meningococcal meningitis"],
            "wrong_primary": ["Simple febrile convulsion", "Viral upper respiratory infection", "Otitis media alone"],
            "history_extras": ["incomplete vaccination", "refusal of feeds", "high grade pyrexia", "generalized convulsion"],
            "exam_extras": ["nuchal rigidity", "Kernig positive", "tense anterior fontanelle", "purpuric rash"],
            "investigations_syn": ["blood culture before antibiotics", "CSF gram stain and culture", "CBC CRP", "blood sugar"],
            "management_syn": ["IV ceftriaxone", "dexamethasone", "ABC stabilization", "IV lorazepam if convulsing"],
            "red_flags_syn": ["meningococcal purpura", "raised ICP defer LP", "septic shock"],
            "aetcom_syn": ["reassure and inform parents empathetically", "consent for LP", "rifampicin contact prophylaxis"],
        },
    },
    {
        "case_id": "paediatrics_severe_dehydration",
        "branch_code": "paediatrics",
        "rubric": {
            "expected_primary": [
                "Acute gastroenteritis with severe dehydration",
                "Hypovolemic shock secondary to acute diarrhea",
            ],
            "expected_differentials": [
                "Sepsis",
                "Intussusception",
                "Diabetic ketoacidosis",
                "Hemolytic uremic syndrome",
            ],
            "key_history_terms": [
                "frequency and duration of watery stools",
                "persistent vomiting",
                "decreased urine output",
                "oral intake",
            ],
            "key_exam_terms": [
                "lethargic or unconscious",
                "sunken eyes",
                "skin pinch goes back very slowly",
                "weak thready pulse and prolonged capillary refill",
            ],
            "expected_investigations": [
                "Serum electrolytes and renal function",
                "Blood glucose",
                "Venous blood gas",
                "Stool routine and culture if bloody",
            ],
            "key_management_terms": [
                "WHO Plan C IV Ringer lactate rapid bolus",
                "Reassess hydration and switch to ORS",
                "Oral zinc supplementation",
                "Continue breastfeeding or feeding",
            ],
            "critical_red_flags": [
                "Hypovolemic shock / prolonged CRT > 3s",
                "Anuria / acute kidney injury",
                "Severe dyselectrolytemia or hypoglycemia",
            ],
            "aetcom_criteria": [
                "Educate parents on ORS preparation and danger signs",
                "Empathetic reassurance",
            ],
            "gold_reasoning": (
                "Child with profuse watery diarrhea, lethargy, sunken eyes, very slow skin pinch, and prolonged "
                "capillary refill has acute gastroenteritis with severe dehydration (WHO Plan C). Administer immediate "
                "IV Ringer lactate (100 mL/kg age-staged regimen), check blood glucose and electrolytes, transition "
                "to ORS when tolerating, prescribe zinc for 14 days, and educate parents on danger signs."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["paediatrics"],
        },
        "synonyms": {
            "primary": ["Severe dehydration due to acute gastroenteritis", "Acute watery diarrhea with shock"],
            "wrong_primary": ["Mild viral diarrhea", "Constipation", "Appendicitis"],
            "history_extras": ["10 watery stools/day", "anuria for 12 hours", "unable to drink"],
            "exam_extras": ["CRT 4 seconds", "skin turgor very slow", "deeply sunken eyes", "lethargy"],
            "investigations_syn": ["electrolytes KFT", "RBS", "VBG", "stool microscopy"],
            "management_syn": ["Plan C IV Ringer lactate", "zinc 20 mg", "ORS once alert", "continue feeds"],
            "red_flags_syn": ["hypovolemic shock", "oliguria acute kidney injury", "hypoglycemia"],
            "aetcom_syn": ["teach mother ORS preparation", "explain return danger signs empathetically"],
        },
    },
    # 5. ENT
    {
        "case_id": "ent_acute_mastoiditis",
        "branch_code": "ent",
        "rubric": {
            "expected_primary": [
                "Acute mastoiditis",
                "Acute otitis media complicated by mastoiditis",
            ],
            "expected_differentials": [
                "Postauricular lymphadenitis",
                "Furunculosis of external auditory canal",
                "Cholesteatoma with infection",
                "Parotitis",
            ],
            "key_history_terms": [
                "preceding acute otitis media or earache",
                "purulent ear discharge",
                "high fever",
                "postauricular swelling",
            ],
            "key_exam_terms": [
                "pinna pushed downward and outward",
                "mastoid tenderness and fluctuant swelling",
                "tympanic membrane perforation or bulging",
                "sagging of posterosuperior canal wall",
            ],
            "expected_investigations": [
                "HRCT temporal bone",
                "Ear swab culture and sensitivity",
                "Complete blood count and CRP",
                "Blood culture",
            ],
            "key_management_terms": [
                "Broad-spectrum IV antibiotics",
                "Cortical mastoidectomy if subperiosteal abscess",
                "Myringotomy with grommet if intact TM",
                "Analgesia",
            ],
            "critical_red_flags": [
                "Intracranial extension meningitis or brain abscess",
                "Lateral sinus thrombosis",
                "Facial nerve palsy",
            ],
            "aetcom_criteria": [
                "Explain surgical urgency and intracranial risks to patient/parents",
                "Informed consent for mastoidectomy",
            ],
            "gold_reasoning": (
                "Patient with recent acute otitis media developing fever, retroauricular erythema/fluctuance, "
                "mastoid tenderness, sagging posterosuperior meatal wall, and forward-downward pinna displacement "
                "has acute mastoiditis. Obtain HRCT temporal bone and pus culture, initiate broad-spectrum IV "
                "antibiotics, and perform urgent cortical mastoidectomy for subperiosteal abscess while screening "
                "for facial palsy or intracranial complications."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["ent"],
        },
        "synonyms": {
            "primary": ["Acute coalescent mastoiditis", "AOM with mastoid abscess"],
            "wrong_primary": ["Otitis externa", "Mumps", "Simple wax impaction"],
            "history_extras": ["untreated AOM", "otalgia and otorrhea", "swelling behind ear"],
            "exam_extras": ["forward protrusion of pinna", "postauricular fluctuance", "bulging erythematous TM"],
            "investigations_syn": ["CT temporal bone", "pus swab C/S", "CBC CRP", "blood culture"],
            "management_syn": ["IV ceftriaxone", "cortical mastoidectomy", "myringotomy", "pain relief"],
            "red_flags_syn": ["meningitis or intracranial abscess", "sigmoid sinus thrombosis", "facial palsy"],
            "aetcom_syn": ["counsel family on complication risks", "surgical consent"],
        },
    },
    {
        "case_id": "ent_quinsy",
        "branch_code": "ent",
        "rubric": {
            "expected_primary": [
                "Peritonsillar abscess",
                "Quinsy",
            ],
            "expected_differentials": [
                "Acute tonsillitis",
                "Parapharyngeal abscess",
                "Infectious mononucleosis",
                "Epiglottitis",
            ],
            "key_history_terms": [
                "unilateral severe sore throat",
                "odynophagia and drooling",
                "hot potato voice",
                "fever",
            ],
            "key_exam_terms": [
                "trismus",
                "uvula deviated to opposite side",
                "unilateral peritonsillar bulge",
                "jugulodigastric lymphadenopathy",
            ],
            "expected_investigations": [
                "Diagnostic needle aspiration pus",
                "Complete blood count",
                "Contrast CT neck if parapharyngeal spread suspected",
            ],
            "key_management_terms": [
                "Incision and drainage or needle aspiration",
                "IV antibiotics covering anaerobes and streptococci",
                "IV hydration and analgesia",
                "Airway monitoring",
            ],
            "critical_red_flags": [
                "Airway compromise / stridor",
                "Parapharyngeal or retropharyngeal abscess spread",
                "Sepsis or mediastinitis",
            ],
            "aetcom_criteria": [
                "Explain aspiration/drainage procedure clearly",
                "Consent and comfort reassurance",
            ],
            "gold_reasoning": (
                "Unilateral severe throat pain, odynophagia, trismus, muffled 'hot potato' voice, peritonsillar "
                "bulging, and contralateral uvular deviation are classic for peritonsillar abscess (quinsy). "
                "Assess airway patency first, perform ultrasound-guided or guarded needle aspiration / incision "
                "and drainage, give IV amoxicillin-clavulanate/clindamycin and hydration, and watch for deep neck spread."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["ent"],
        },
        "synonyms": {
            "primary": ["Quinsy", "Peritonsillar space abscess"],
            "wrong_primary": ["Viral pharyngitis", "Aphthous ulcer", "GERD"],
            "history_extras": ["unable to swallow saliva", "muffled voice", "worsening sore throat"],
            "exam_extras": ["severe trismus", "contralateral uvula deviation", "soft palate fullness"],
            "investigations_syn": ["pus aspiration culture", "CBC", "CECT neck"],
            "management_syn": ["incision and drainage", "IV co-amoxiclav and metronidazole", "IV fluids", "watch airway"],
            "red_flags_syn": ["airway obstruction stridor", "deep neck space extension", "sepsis"],
            "aetcom_syn": ["explain I&D procedure", "obtain procedural consent"],
        },
    },
    # 6. OPHTHALMOLOGY
    {
        "case_id": "ophthalmology_acg",
        "branch_code": "ophthalmology",
        "rubric": {
            "expected_primary": [
                "Acute angle-closure glaucoma",
                "Acute primary angle-closure",
            ],
            "expected_differentials": [
                "Acute anterior uveitis",
                "Migraine",
                "Corneal ulcer",
                "Orbital cellulitis",
            ],
            "key_history_terms": [
                "sudden severe unilateral eye pain",
                "colored halos around lights",
                "headache nausea and vomiting",
                "blurred vision",
            ],
            "key_exam_terms": [
                "mid-dilated fixed non-reactive pupil",
                "steamy hazy cornea",
                "shallow anterior chamber",
                "markedly elevated intraocular pressure stony hard globe",
            ],
            "expected_investigations": [
                "Tonometry intraocular pressure measurement",
                "Slit-lamp biomicroscopy",
                "Gonioscopy after corneal clearing",
            ],
            "key_management_terms": [
                "IV acetazolamide or mannitol to lower IOP",
                "Topical timolol and pilocarpine",
                "Topical steroid for inflammation",
                "Definitive laser peripheral iridotomy both eyes",
            ],
            "critical_red_flags": [
                "Sight-threatening IOP > 40 mmHg optic nerve ischemia",
                "Fellow eye at risk requiring prophylactic LPI",
            ],
            "aetcom_criteria": [
                "Urgent visual prognosis communication",
                "Consent for emergency laser iridotomy",
            ],
            "gold_reasoning": (
                "Acute unilateral ocular pain with headache, vomiting, halos, reduced visual acuity, corneal edema, "
                "shallow anterior chamber, mid-dilated fixed pupil, and stony-hard globe is acute angle-closure "
                "glaucoma. Rapid IOP reduction with IV acetazolamide/mannitol, topical beta-blocker and pilocarpine "
                "(once IOP falls), followed by bilateral laser peripheral iridotomy saves vision."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["ophthalmology"],
        },
        "synonyms": {
            "primary": ["Primary angle closure glaucoma", "Acute congestive glaucoma", "PACG"],
            "wrong_primary": ["Conjunctivitis", "Cataract", "Subconjunctival hemorrhage"],
            "history_extras": ["halos in dim light", "severe brow ache", "vomiting"],
            "exam_extras": ["VA reduced to hand movements", "IOP 56 mmHg", "corneal edema", "semidilated sluggish pupil"],
            "investigations_syn": ["Goldmann tonometry", "slit lamp exam", "gonioscopy"],
            "management_syn": ["IV mannitol and acetazolamide", "topical pilocarpine timolol", "prednisolone drops", "bilateral YAG LPI"],
            "red_flags_syn": ["markedly elevated IOP causing optic nerve ischemia", "fellow eye risk needing prophylactic LPI"],
            "aetcom_syn": ["explain urgency to save vision", "consent for laser iridotomy"],
        },
    },
    {
        "case_id": "ophthalmology_crao",
        "branch_code": "ophthalmology",
        "rubric": {
            "expected_primary": [
                "Central retinal artery occlusion",
                "CRAO",
            ],
            "expected_differentials": [
                "Central retinal vein occlusion",
                "Giant cell arteritis",
                "Retinal detachment",
                "Vitreous hemorrhage",
            ],
            "key_history_terms": [
                "sudden painless profound unilateral vision loss",
                "amaurosis fugax episodes",
                "atherosclerotic or cardiac risk factors",
            ],
            "key_exam_terms": [
                "relative afferent pupillary defect RAPD",
                "cherry red spot at macula",
                "pale edematous retina with attenuated arterioles",
                "severely reduced visual acuity",
            ],
            "expected_investigations": [
                "Urgent ESR and CRP to rule out giant cell arteritis",
                "Carotid Doppler and echocardiography",
                "Fundus examination / OCT",
                "Blood glucose and lipid profile",
            ],
            "key_management_terms": [
                "Immediate ocular massage",
                "Lower IOP with acetazolamide or anterior chamber paracentesis",
                "Urgent stroke neurology workup",
                "High-dose IV steroids if GCA suspected",
            ],
            "critical_red_flags": [
                "Irreversible retinal ischemia within 90 minutes",
                "Giant cell arteritis risk of fellow eye blindness",
                "Systemic embolic stroke risk",
            ],
            "aetcom_criteria": [
                "Empathetic honest visual prognosis counselling",
                "Explain systemic stroke prevention",
            ],
            "gold_reasoning": (
                "Sudden painless monocular vision loss with RAPD, pale retina, attenuated arterioles, and a macular "
                "cherry-red spot is central retinal artery occlusion—an ophthalmic stroke equivalent. Perform immediate "
                "ocular massage and IOP lowering, check stat ESR/CRP to exclude giant cell arteritis, arrange urgent "
                "stroke/carotid evaluation, and counsel empathetically about guarded visual prognosis."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["ophthalmology"],
        },
        "synonyms": {
            "primary": ["CRAO", "Retinal artery embolism"],
            "wrong_primary": ["Cataract", "Refractive error", "Allergic conjunctivitis"],
            "history_extras": ["abrupt painless blindness", "transient monocular vision loss", "atrial fibrillation"],
            "exam_extras": ["Marcus Gunn pupil", "cherry red macula", "cattle tracking arterioles", "VA perception of light"],
            "investigations_syn": ["stat ESR CRP", "carotid ultrasound and echo", "dilated fundoscopy", "lipid panel"],
            "management_syn": ["digital ocular massage", "IV acetazolamide", "stroke team referral", "steroids if arteritic"],
            "red_flags_syn": ["irreversible retinal ischemia window", "GCA fellow eye risk", "ischemic stroke association"],
            "aetcom_syn": ["empathetic prognosis discussion", "stroke prevention counseling"],
        },
    },
    # 7. ORTHOPAEDICS
    {
        "case_id": "orthopaedics_compartment_syndrome",
        "branch_code": "orthopaedics",
        "rubric": {
            "expected_primary": [
                "Open tibial fracture with acute compartment syndrome",
                "Acute compartment syndrome",
            ],
            "expected_differentials": [
                "Deep vein thrombosis",
                "Arterial injury / thrombosis",
                "Necrotizing fasciitis",
                "Peripheral nerve contusion",
            ],
            "key_history_terms": [
                "high-energy trauma",
                "pain out of proportion to injury",
                "pain unrelieved by analgesics",
                "tetanus immunization status",
            ],
            "key_exam_terms": [
                "pain on passive stretch of toes",
                "tense swollen woody compartment",
                "paresthesia / sensory loss",
                "distal pulses and capillary refill check",
            ],
            "expected_investigations": [
                "X-ray tibia fibula AP and lateral",
                "Compartment pressure measurement if equivocal",
                "CBC renal function CK and crossmatch",
            ],
            "key_management_terms": [
                "Remove all circumferential casts or dressings immediately",
                "Keep limb at heart level",
                "Emergency four-compartment fasciotomy",
                "IV broad-spectrum antibiotics and tetanus prophylaxis",
            ],
            "critical_red_flags": [
                "Pain on passive stretch / impending myonecrosis",
                "Neurovascular compromise / pulselessness late sign",
                "Rhabdomyolysis risk",
            ],
            "aetcom_criteria": [
                "Urgent surgical consent for emergency fasciotomy",
                "Explain limb-saving rationale clearly",
            ],
            "gold_reasoning": (
                "Open tibial fracture developing escalating pain out of proportion unrelieved by opioids, tense leg "
                "compartments, paresthesia, and severe pain on passive toe stretch has acute compartment syndrome. "
                "Do not wait for pulselessness. Immediately split casts/dressings, keep limb at heart level, give "
                "IV antibiotics/tetanus for open fracture, and perform emergent four-compartment fasciotomy after "
                "obtaining surgical consent."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["orthopaedics"],
        },
        "synonyms": {
            "primary": ["Acute compartment syndrome leg", "Gustilo open tibia fracture with compartment syndrome"],
            "wrong_primary": ["Simple sprain", "Uncomplicated closed fracture", "Muscle cramp"],
            "history_extras": ["road traffic accident", "crescendo pain despite morphine", "last tetanus shot"],
            "exam_extras": ["severe pain on passive dorsiflexion", "woody tense calf", "first webspace numbness", "palpable dorsalis pedis"],
            "investigations_syn": ["radiograph tibia fibula", "Stryker compartment pressure", "serum CK RFT crossmatch"],
            "management_syn": ["bivalve and remove cast", "limb at heart level", "urgent fasciotomy", "IV cefazolin tetanus toxoid"],
            "red_flags_syn": ["passive stretch pain", "distal neurovascular deficit", "myonecrosis rhabdomyolysis"],
            "aetcom_syn": ["emergency consent for fasciotomy", "clear limb-salvage communication"],
        },
    },
    {
        "case_id": "orthopaedics_septic_arthritis",
        "branch_code": "orthopaedics",
        "rubric": {
            "expected_primary": [
                "Acute septic arthritis",
                "Septic arthritis of knee",
            ],
            "expected_differentials": [
                "Crystal arthropathy gout or pseudogout",
                "Acute osteomyelitis",
                "Reactive arthritis",
                "Hemarthrosis",
            ],
            "key_history_terms": [
                "acute monoarticular joint pain",
                "high fever and chills",
                "inability to bear weight",
                "recent bacteremia or skin infection",
            ],
            "key_exam_terms": [
                "warm erythematous swollen joint",
                "joint effusion",
                "pseudoparalysis / severely restricted active and passive ROM",
                "systemic fever",
            ],
            "expected_investigations": [
                "Urgent arthrocentesis synovial fluid cell count Gram stain culture",
                "Blood cultures",
                "CBC ESR and CRP",
                "Plain radiograph of joint",
            ],
            "key_management_terms": [
                "Emergency surgical joint washout / arthrotomy or arthroscopic lavage",
                "Empiric IV antibiotics after aspiration",
                "Splinting and analgesia",
            ],
            "critical_red_flags": [
                "Rapid articular cartilage destruction within 24-48 hours",
                "Systemic sepsis / bacteremia",
            ],
            "aetcom_criteria": [
                "Informed consent for arthrocentesis and surgical washout",
                "Explain urgency to preserve joint function",
            ],
            "gold_reasoning": (
                "Acute hot, swollen, tender monoarthritis with fever and inability to tolerate any active or passive "
                "range of motion is septic arthritis until proven otherwise. Perform urgent synovial fluid aspiration "
                "before starting empiric IV antibiotics, draw blood cultures and inflammatory markers, and proceed "
                "to emergency surgical washout to prevent irreversible cartilage destruction and sepsis."
            ),
            "weights": BRANCH_DEFAULT_WEIGHTS["orthopaedics"],
        },
        "synonyms": {
            "primary": ["Septic arthritis", "Pyogenic arthritis knee"],
            "wrong_primary": ["Osteoarthritis", "Meniscal tear", "Fibromyalgia"],
            "history_extras": ["acute swollen knee", "rigors", "unable to walk"],
            "exam_extras": ["warm tense effusion", "global restriction of ROM", "febrile 39C"],
            "investigations_syn": ["joint aspiration WBC >50000 gram stain", "blood culture", "ESR CRP CBC", "X-ray knee"],
            "management_syn": ["arthroscopic lavage and debridement", "IV vancomycin plus ceftriaxone", "immobilization"],
            "red_flags_syn": ["rapid cartilage destruction chondrolysis", "systemic septic shock"],
            "aetcom_syn": ["consent for joint aspiration and washout", "explain need for urgent surgery"],
        },
    },
]


def _pick_subset(rng: random.Random, items: list[str], ratio: float) -> list[str]:
    if not items:
        return []
    k = max(0, min(len(items), int(round(len(items) * ratio))))
    if k == 0:
        return []
    return rng.sample(items, k)


def _build_submission_for_profile(
    case: dict[str, Any],
    profile: str,
    rng: random.Random,
) -> dict[str, Any]:
    """Synthesize a realistic student submission dict for a given competency profile."""
    rub = case["rubric"]
    syn = case["synonyms"]

    if profile == "competent":
        primary = rng.choice(rub["expected_primary"] + syn["primary"])
        diffs = _pick_subset(rng, rub["expected_differentials"], rng.uniform(0.75, 1.0))
        hist_pool = rub["key_history_terms"] + syn["history_extras"]
        exam_pool = rub["key_exam_terms"] + syn["exam_extras"]
        inv_pool = rub["expected_investigations"] + syn["investigations_syn"]
        mgmt_pool = rub["key_management_terms"] + syn["management_syn"]
        rf_pool = list(rub["critical_red_flags"])
        # Mix exact and synonym phrasing for red flags while covering all critical items.
        red_flags = [
            rng.choice([rf, syn["red_flags_syn"][idx]]) if idx < len(syn["red_flags_syn"]) else rf
            for idx, rf in enumerate(rf_pool)
        ]
        aetcom_pool = rub["aetcom_criteria"] + syn["aetcom_syn"]

        return {
            "primary_diagnosis": primary,
            "differentials": diffs,
            "history_findings": ". ".join(_pick_subset(rng, hist_pool, rng.uniform(0.65, 0.90))),
            "exam_findings": ". ".join(_pick_subset(rng, exam_pool, rng.uniform(0.65, 0.90))),
            "investigations": _pick_subset(rng, inv_pool, rng.uniform(0.65, 0.90)),
            "management_plan": ". ".join(_pick_subset(rng, mgmt_pool, rng.uniform(0.65, 0.90))),
            "red_flags_identified": red_flags,
            "aetcom_notes": ". ".join(_pick_subset(rng, aetcom_pool, rng.uniform(0.65, 1.0))),
        }

    if profile == "red_flag_miss":
        # Clinically knowledgeable student who misses at least 1 critical red flag.
        primary = rng.choice(rub["expected_primary"] + syn["primary"])
        diffs = _pick_subset(rng, rub["expected_differentials"], rng.uniform(0.60, 0.90))
        hist_items = _pick_subset(rng, rub["key_history_terms"], rng.uniform(0.65, 0.90))
        exam_items = _pick_subset(rng, rub["key_exam_terms"], rng.uniform(0.65, 0.90))
        inv_items = _pick_subset(rng, rub["expected_investigations"], rng.uniform(0.65, 0.90))
        mgmt_items = _pick_subset(rng, rub["key_management_terms"], rng.uniform(0.60, 0.85))
        kept_rf = _pick_subset(rng, rub["critical_red_flags"], 0.45)
        if len(kept_rf) >= len(rub["critical_red_flags"]) and kept_rf:
            kept_rf = kept_rf[:-1]
        aetcom_items = _pick_subset(rng, rub["aetcom_criteria"], rng.uniform(0.50, 0.90))
        return {
            "primary_diagnosis": primary,
            "differentials": diffs,
            "history_findings": ". ".join(hist_items),
            "exam_findings": ". ".join(exam_items),
            "investigations": inv_items,
            "management_plan": ". ".join(mgmt_items),
            "red_flags_identified": kept_rf,
            "aetcom_notes": ". ".join(aetcom_items),
        }

    if profile == "remediation":
        use_partial_dx = rng.random() < 0.70
        primary = (
            rng.choice(rub["expected_primary"] + syn["primary"])
            if use_partial_dx
            else rng.choice(rub["expected_differentials"])
        )
        diffs = _pick_subset(rng, rub["expected_differentials"], rng.uniform(0.30, 0.65))
        hist_items = _pick_subset(rng, rub["key_history_terms"], rng.uniform(0.40, 0.65))
        exam_items = _pick_subset(rng, rub["key_exam_terms"], rng.uniform(0.35, 0.65))
        inv_items = _pick_subset(rng, rub["expected_investigations"], rng.uniform(0.40, 0.65))
        mgmt_items = _pick_subset(rng, rub["key_management_terms"], rng.uniform(0.35, 0.60))
        rf_items = _pick_subset(rng, rub["critical_red_flags"], rng.uniform(0.25, 0.60))
        aetcom_items = _pick_subset(rng, rub["aetcom_criteria"], rng.uniform(0.25, 0.60))
        return {
            "primary_diagnosis": primary,
            "differentials": diffs,
            "history_findings": ". ".join(hist_items),
            "exam_findings": ". ".join(exam_items),
            "investigations": inv_items,
            "management_plan": ". ".join(mgmt_items),
            "red_flags_identified": rf_items,
            "aetcom_notes": ". ".join(aetcom_items),
        }

    # "not_competent"
    primary = rng.choice(syn["wrong_primary"]) if rng.random() < 0.80 else ""
    diffs = _pick_subset(rng, syn["wrong_primary"], rng.uniform(0.2, 0.6))
    hist_items = _pick_subset(rng, rub["key_history_terms"], rng.uniform(0.0, 0.30))
    exam_items = _pick_subset(rng, rub["key_exam_terms"], rng.uniform(0.0, 0.25))
    inv_items = _pick_subset(rng, rub["expected_investigations"], rng.uniform(0.0, 0.30))
    mgmt_items = _pick_subset(rng, rub["key_management_terms"], rng.uniform(0.0, 0.25))
    return {
        "primary_diagnosis": primary,
        "differentials": diffs,
        "history_findings": ". ".join(hist_items) if hist_items else "Patient has mild pain and discomfort.",
        "exam_findings": ". ".join(exam_items) if exam_items else "Vitals stable on initial check.",
        "investigations": inv_items if inv_items else ["Routine blood sugar"],
        "management_plan": ". ".join(mgmt_items) if mgmt_items else "Oral analgesics and outpatient follow-up.",
        "red_flags_identified": [],
        "aetcom_notes": "Advised rest." if rng.random() < 0.5 else "",
    }


def generate_training_corpus(
    seed: int = 42,
) -> tuple[list[list[float]], list[tuple[str, str]], list[float], list[str], list[str]]:
    """Generate ~630 labeled clinical diagnostic examples across all 7 branches.

    Returns:
        feature_matrix: list[list[float]] of shape (N, 8)
        text_pairs: list[tuple[str, str]] of (student_clinical_text, gold_reasoning)
        scores: list[float] target scores in [0, 100]
        labels: list[str] in {"COMPETENT", "NEEDS_REMEDIATION", "NOT_COMPETENT"}
        branches: list[str] branch_code per sample
    """
    rng = random.Random(seed)
    # 45 samples per case * 14 cases = 630 samples (within 560-700 range).
    profile_schedule = (
        ["competent"] * 17
        + ["red_flag_miss"] * 7
        + ["remediation"] * 11
        + ["not_competent"] * 10
    )

    feature_matrix: list[list[float]] = []
    text_pairs: list[tuple[str, str]] = []
    scores: list[float] = []
    labels: list[str] = []
    branches: list[str] = []

    for case in CLINICAL_CASES:
        branch_code = case["branch_code"]
        rubric = case["rubric"]
        gold_reasoning = rubric["gold_reasoning"]

        profiles = list(profile_schedule)
        rng.shuffle(profiles)

        for profile in profiles:
            submission = _build_submission_for_profile(case, profile, rng)
            eval_res = evaluate_rubric(submission, rubric, branch_code)
            feats = eval_res["features"]
            base_score = eval_res["weighted_rubric_score"]
            missed_rf = eval_res["missed_red_flags"]

            # Add realistic subtle variance while keeping target score clinically coherent.
            noise = rng.gauss(0.0, 1.8)
            target_score = min(100.0, max(0.0, round(base_score + noise, 2)))

            if profile == "competent" and not missed_rf:
                target_score = max(target_score, 72.0)
            elif profile == "red_flag_miss":
                # Keep score in realistic 50-69 band or reflect safety penalty if high rubric base.
                target_score = min(68.5, max(50.0, target_score))
            elif profile == "remediation":
                target_score = min(69.0, max(50.0, target_score))
            elif profile == "not_competent":
                target_score = min(49.0, max(5.0, target_score))

            if missed_rf:
                label = "NEEDS_REMEDIATION" if target_score >= 50.0 else "NOT_COMPETENT"
            elif target_score >= 70.0:
                label = "COMPETENT"
            elif target_score >= 50.0:
                label = "NEEDS_REMEDIATION"
            else:
                label = "NOT_COMPETENT"

            feature_matrix.append([feats[k] for k in FEATURE_KEYS])
            text_pairs.append((submission_to_clinical_text(submission), gold_reasoning))
            scores.append(target_score)
            labels.append(label)
            branches.append(branch_code)

    return feature_matrix, text_pairs, scores, labels, branches
