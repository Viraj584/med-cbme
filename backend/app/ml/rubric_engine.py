"""Branch-specific clinical rubric feature extractor and explainable scorer.

Implements pure-Python normalized medical synonym expansion, fuzzy token-overlap
matching, branch-weighted rubric scoring, NExT Step 1 cognitive domain breakdown,
and safety-focused clinical feedback across all 7 MedCBME clinical branches.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any

BRANCH_CODES: tuple[str, ...] = (
    "obgyn",
    "neurosurgery",
    "medicine",
    "paediatrics",
    "ent",
    "ophthalmology",
    "orthopaedics",
)

FEATURE_KEYS: tuple[str, ...] = (
    "primary_dx_match",
    "differential_coverage",
    "history_completeness",
    "exam_completeness",
    "investigations_score",
    "management_score",
    "red_flag_score",
    "aetcom_score",
)

BRANCH_DEFAULT_WEIGHTS: dict[str, dict[str, float]] = {
    "obgyn": {
        "primary_dx_match": 0.20,
        "differential_coverage": 0.06,
        "history_completeness": 0.14,
        "exam_completeness": 0.10,
        "investigations_score": 0.08,
        "management_score": 0.16,
        "red_flag_score": 0.20,
        "aetcom_score": 0.06,
    },
    "neurosurgery": {
        "primary_dx_match": 0.18,
        "differential_coverage": 0.04,
        "history_completeness": 0.07,
        "exam_completeness": 0.16,
        "investigations_score": 0.14,
        "management_score": 0.15,
        "red_flag_score": 0.22,
        "aetcom_score": 0.04,
    },
    "medicine": {
        "primary_dx_match": 0.20,
        "differential_coverage": 0.12,
        "history_completeness": 0.12,
        "exam_completeness": 0.10,
        "investigations_score": 0.12,
        "management_score": 0.16,
        "red_flag_score": 0.12,
        "aetcom_score": 0.06,
    },
    "paediatrics": {
        "primary_dx_match": 0.18,
        "differential_coverage": 0.06,
        "history_completeness": 0.13,
        "exam_completeness": 0.12,
        "investigations_score": 0.09,
        "management_score": 0.15,
        "red_flag_score": 0.20,
        "aetcom_score": 0.07,
    },
    "ent": {
        "primary_dx_match": 0.20,
        "differential_coverage": 0.07,
        "history_completeness": 0.11,
        "exam_completeness": 0.15,
        "investigations_score": 0.10,
        "management_score": 0.16,
        "red_flag_score": 0.16,
        "aetcom_score": 0.05,
    },
    "ophthalmology": {
        "primary_dx_match": 0.20,
        "differential_coverage": 0.06,
        "history_completeness": 0.09,
        "exam_completeness": 0.16,
        "investigations_score": 0.08,
        "management_score": 0.16,
        "red_flag_score": 0.20,
        "aetcom_score": 0.05,
    },
    "orthopaedics": {
        "primary_dx_match": 0.19,
        "differential_coverage": 0.05,
        "history_completeness": 0.08,
        "exam_completeness": 0.15,
        "investigations_score": 0.12,
        "management_score": 0.16,
        "red_flag_score": 0.20,
        "aetcom_score": 0.05,
    },
}

_STOPWORDS: frozenset[str] = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "has",
        "have",
        "in",
        "into",
        "is",
        "it",
        "of",
        "on",
        "or",
        "the",
        "to",
        "with",
        "without",
        "patient",
        "case",
        "clinical",
        "sign",
        "signs",
        "symptom",
        "symptoms",
        "finding",
        "findings",
        "history",
        "assessment",
        "evaluation",
        "check",
        "monitor",
        "monitoring",
        "risk",
        "late",
        "early",
        "indicating",
        "association",
        "spread",
        "extension",
        "within",
        "minutes",
        "hours",
    }
)

# Multi-word and abbreviation canonicalization applied after punctuation cleanup.
_PHRASE_REPLACEMENTS: tuple[tuple[str, str], ...] = (
    ("beta hcg", "bhcg"),
    ("b hcg", "bhcg"),
    ("beta human chorionic gonadotropin", "bhcg"),
    ("human chorionic gonadotropin", "bhcg"),
    ("urine pregnancy test", "upt bhcg"),
    ("glasgow coma scale", "gcs"),
    ("intracranial pressure", "icp"),
    ("non contrast ct", "ncct"),
    ("noncontrast ct", "ncct"),
    ("computed tomography", "ct"),
    ("magnetic resonance imaging", "mri"),
    ("transvaginal ultrasound", "tvs ultrasound"),
    ("transvaginal sonography", "tvs ultrasound"),
    ("ultrasonography", "ultrasound"),
    ("usg", "ultrasound"),
    ("electrocardiogram", "ecg"),
    ("ekg", "ecg"),
    ("st elevation myocardial infarction", "stemi myocardial infarction"),
    ("myocardial infarction", "mi myocardial infarction"),
    ("acute coronary syndrome", "acs"),
    ("diabetic ketoacidosis", "dka"),
    ("arterial blood gas", "abg"),
    ("complete blood count", "cbc"),
    ("cerebrospinal fluid", "csf"),
    ("lumbar puncture", "lp"),
    ("magnesium sulfate", "mgso4"),
    ("magnesium sulphate", "mgso4"),
    ("blood pressure", "bp"),
    ("heart rate", "hr"),
    ("respiratory rate", "rr"),
    ("intraocular pressure", "iop"),
    ("visual acuity", "va"),
    ("last menstrual period", "lmp"),
    ("gestational age", "ga"),
    ("acute otitis media", "aom"),
    ("acute angle closure glaucoma", "pacg angle closure glaucoma"),
    ("primary angle closure glaucoma", "pacg angle closure glaucoma"),
    ("subdural hematoma", "sdh subdural hematoma"),
    ("epidural hematoma", "edh epidural hematoma"),
    ("glioblastoma multiforme", "gbm glioblastoma"),
    ("giant cell arteritis", "gca"),
    ("laser peripheral iridotomy", "lpi"),
    ("pouch of douglas", "pod cul de sac"),
    ("cul de sac", "pod cul de sac"),
    ("free fluid", "hemoperitoneum free fluid"),
    ("hemoperitoneum", "hemoperitoneum free fluid"),
    ("deep neck space", "parapharyngeal retropharyngeal"),
    ("cartilage destruction", "chondrolysis"),
    ("optic nerve ischemia", "optic neuropathy"),
    ("shortness of breath", "dyspnea"),
    ("difficulty breathing", "dyspnea"),
    ("breathlessness", "dyspnea"),
    ("normal saline", "ns iv fluids"),
    ("ringer lactate", "rl iv fluids"),
    ("intravenous", "iv"),
    ("intramuscular", "im"),
    ("normal", "nl"),
)

_TOKEN_SYNONYMS: dict[str, str] = {
    "pyrexia": "fever",
    "febrile": "fever",
    "emesis": "vomiting",
    "nauseous": "nausea",
    "convulsion": "seizure",
    "convulsions": "seizure",
    "seizures": "seizure",
    "fits": "seizure",
    "syncope": "fainting",
    "hypotensive": "hypotension",
    "hypertensive": "hypertension",
    "tachycardic": "tachycardia",
    "bradycardic": "bradycardia",
    "cyanotic": "cyanosis",
    "photophobic": "photophobia",
    "cephalalgia": "headache",
    "otalgia": "earache",
    "otorrhea": "ear discharge",
    "otorrhoea": "ear discharge",
    "counselling": "counseling",
    "counsel": "counseling",
    "empathetic": "empathy",
    "compassion": "empathy",
    "compassionate": "empathy",
    "confidential": "confidentiality",
    "privacy": "confidentiality",
    "fluids": "fluid",
    "resuscitate": "resuscitation",
    "antibiotic": "antibiotics",
    "antimicrobial": "antibiotics",
    "antimicrobials": "antibiotics",
    "analgesic": "analgesia",
    "analgesics": "analgesia",
    "steroid": "steroids",
    "corticosteroid": "steroids",
    "corticosteroids": "steroids",
    "mannitol": "osmotherapy",
    "hypertonic": "osmotherapy",
    "craniotomy": "decompression",
    "craniectomy": "decompression",
    "fasciotomy": "decompression",
    "laparotomy": "surgery",
    "laparoscopy": "surgery",
    "salpingectomy": "surgery",
    "salpingostomy": "surgery",
    "pci": "angioplasty",
    "revascularization": "angioplasty",
    "thrombolysis": "fibrinolysis",
    "insulin": "insulin",
    "potassium": "electrolytes",
    "kcl": "electrolytes",
    "pupils": "pupil",
    "pupillary": "pupil",
    "neurovascular": "vascular",
    "paresthesia": "numbness",
    "paraesthesia": "numbness",
    "weakness": "deficit",
    "hemiparesis": "deficit",
    "hemiplegia": "deficit",
    "compromise": "deficit",
    "shock": "instability",
    "unstable": "instability",
    "hypovolemic": "hemorrhagic",
    "septic": "sepsis",
    "bacteremia": "sepsis",
    "purpura": "purpuric",
    "meningococcal": "meningococcemia",
    "defer": "contraindication",
    "contraindicated": "contraindication",
    "avoid": "contraindication",
    "sensorium": "stupor",
    "consciousness": "stupor",
    "infarction": "ischemia",
    "ischemic": "embolic",
    "gestation": "pregnancy",
    "gestational": "pregnancy",
    "miscarriage": "abortion",
    "below": "declining",
    "rupture": "ruptured",
    "perforation": "ruptured",
    "herniation": "coning",
}


def _normalize_spelling(text: str) -> str:
    """Normalize UK/US medical spelling variations and special symbols."""
    text = text.lower()
    text = text.replace("β", "beta ").replace("α", "alpha ")
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    # Common UK -> US medical roots
    text = text.replace("haem", "hem")
    text = text.replace("oedem", "edem")
    text = text.replace("paed", "ped")
    text = text.replace("anaem", "anem")
    text = text.replace("gynaec", "gynec")
    text = text.replace("sulph", "sulf")
    text = text.replace("tumour", "tumor")
    text = text.replace("diarrhoea", "diarrhea")
    text = text.replace("dyspnoea", "dyspnea")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def normalize_medical_text(text: str) -> str:
    """Normalize clinical text and expand standard medical abbreviations."""
    if not text:
        return ""
    norm = _normalize_spelling(str(text))
    for src, dst in _PHRASE_REPLACEMENTS:
        norm = re.sub(rf"\b{re.escape(src)}\b", dst, norm)
    tokens = norm.split()
    mapped = [_TOKEN_SYNONYMS.get(tok, tok) for tok in tokens]
    return " ".join(mapped)


def _content_tokens(norm_text: str) -> list[str]:
    """Return meaningful content tokens from already-normalized text."""
    return [tok for tok in norm_text.split() if tok not in _STOPWORDS and len(tok) > 1]


def _token_similarity(a: str, b: str) -> float:
    """Compute fuzzy similarity between two single tokens."""
    if a == b:
        return 1.0
    if len(a) >= 4 and len(b) >= 4 and (a.startswith(b) or b.startswith(a)):
        return 0.9
    ratio = SequenceMatcher(None, a, b).ratio()
    return ratio if ratio >= 0.84 else 0.0


def _single_phrase_match_score(target: str, candidate_text: str, candidate_items: list[str] | None = None) -> float:
    """Score how well a single target clinical concept is present in candidate text/items."""
    norm_target = normalize_medical_text(target)
    if not norm_target:
        return 0.0

    norm_cand = normalize_medical_text(candidate_text)
    if not norm_cand:
        return 0.0

    if norm_target in norm_cand:
        return 1.0

    target_tokens = _content_tokens(norm_target)
    if not target_tokens:
        target_tokens = norm_target.split()
    cand_tokens = set(_content_tokens(norm_cand))
    if not cand_tokens:
        cand_tokens = set(norm_cand.split())

    if not target_tokens or not cand_tokens:
        return 0.0

    # Weighted token recall with fuzzy token fallback.
    matched_sum = 0.0
    for t_tok in target_tokens:
        if t_tok in cand_tokens:
            matched_sum += 1.0
        else:
            best = max((_token_similarity(t_tok, c_tok) for c_tok in cand_tokens), default=0.0)
            matched_sum += best
    token_recall = matched_sum / len(target_tokens)

    # Also compare directly against individual list items if provided.
    best_item_seq = 0.0
    if candidate_items:
        for item in candidate_items:
            norm_item = normalize_medical_text(item)
            if not norm_item:
                continue
            if norm_target in norm_item or norm_item in norm_target:
                item_tokens = _content_tokens(norm_item) or norm_item.split()
                overlap = len(set(target_tokens) & set(item_tokens)) / max(1, len(target_tokens))
                best_item_seq = max(best_item_seq, max(0.75, overlap))
            seq = SequenceMatcher(None, norm_target, norm_item).ratio()
            best_item_seq = max(best_item_seq, seq)
    else:
        best_item_seq = SequenceMatcher(None, norm_target, norm_cand).ratio() if len(norm_cand) <= len(norm_target) * 2.5 else 0.0

    score = max(token_recall, best_item_seq)
    if len(target_tokens) >= 2 and token_recall < 0.40 and best_item_seq < 0.60:
        return 0.0
    return float(min(1.0, max(0.0, score)))


def _phrase_match_score(target: str, candidate_text: str, candidate_items: list[str] | None = None) -> float:
    """Score target concept match, supporting '/' and 'or' clinical alternatives."""
    base_score = _single_phrase_match_score(target, candidate_text, candidate_items)
    for sep in ("/", " or "):
        if sep in target:
            parts = [p.strip() for p in target.split(sep) if len(_content_tokens(normalize_medical_text(p))) >= 1]
            if len(parts) > 1:
                part_best = max(_single_phrase_match_score(p, candidate_text, candidate_items) for p in parts)
                base_score = max(base_score, part_best)
    return base_score


def _best_target_match(targets: list[str], candidate_text: str, candidate_items: list[str] | None = None) -> float:
    """Return max match score across alternative acceptable target phrases."""
    if not targets:
        return 1.0
    return max((_phrase_match_score(t, candidate_text, candidate_items) for t in targets), default=0.0)


def _coverage_score(
    expected_items: list[str],
    candidate_text: str,
    candidate_items: list[str] | None = None,
) -> float:
    """Compute average concept coverage across a list of expected rubric criteria."""
    if not expected_items:
        return 1.0
    if not candidate_text.strip() and not (candidate_items and any(str(x).strip() for x in candidate_items)):
        return 0.0
    scores = [_phrase_match_score(exp, candidate_text, candidate_items) for exp in expected_items]
    return float(sum(scores) / len(scores))


def _coerce_str(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        return " ".join(str(v) for v in value if v is not None)
    return str(value)


def _coerce_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [part.strip() for part in re.split(r"[,;\n]+", value) if part.strip()]
    if isinstance(value, (list, tuple, set)):
        return [str(v).strip() for v in value if v is not None and str(v).strip()]
    return [str(value).strip()]


def _resolve_weights(branch_code: str, custom_weights: dict[str, Any] | None) -> dict[str, float]:
    """Resolve and normalize feature weights for the specified branch."""
    base = dict(BRANCH_DEFAULT_WEIGHTS.get(branch_code, BRANCH_DEFAULT_WEIGHTS["medicine"]))
    if isinstance(custom_weights, dict) and custom_weights:
        for key in FEATURE_KEYS:
            if key in custom_weights:
                try:
                    val = float(custom_weights[key])
                    if val >= 0.0:
                        base[key] = val
                except (TypeError, ValueError):
                    continue
    total = sum(base.values())
    if total <= 0.0:
        equal = 1.0 / len(FEATURE_KEYS)
        return {k: equal for k in FEATURE_KEYS}
    return {k: base[k] / total for k in FEATURE_KEYS}


def _compute_cognitive_scores(features: dict[str, float]) -> dict[str, float]:
    """Derive NExT Step 1 aligned cognitive domain scores (0-100 each)."""
    problem_solving = 100.0 * (
        0.30 * features["primary_dx_match"]
        + 0.30 * features["management_score"]
        + 0.25 * features["red_flag_score"]
        + 0.15 * features["investigations_score"]
    )
    comprehension = 100.0 * (
        0.35 * features["differential_coverage"]
        + 0.25 * features["history_completeness"]
        + 0.20 * features["exam_completeness"]
        + 0.20 * features["aetcom_score"]
    )
    recall = 100.0 * (
        0.35 * features["investigations_score"]
        + 0.25 * features["history_completeness"]
        + 0.25 * features["exam_completeness"]
        + 0.15 * features["primary_dx_match"]
    )
    return {
        "problem_solving": round(min(100.0, max(0.0, problem_solving)), 2),
        "comprehension": round(min(100.0, max(0.0, comprehension)), 2),
        "recall": round(min(100.0, max(0.0, recall)), 2),
    }


def _build_feedback(
    features: dict[str, float],
    missed_red_flags: list[str],
    branch_code: str,
) -> list[str]:
    """Generate targeted, actionable clinical feedback items."""
    feedback: list[str] = []

    if missed_red_flags:
        feedback.append(
            f"CRITICAL RED FLAG MISSED ({len(missed_red_flags)}): "
            + ", ".join(missed_red_flags)
            + ". Immediate recognition and escalation of life/organ-threatening signs is mandatory."
        )

    if features["primary_dx_match"] < 0.70:
        feedback.append(
            "Primary diagnosis did not align closely with the expected clinical syndrome; "
            "re-evaluate the key diagnostic anchors from presentation and vitals."
        )

    if features["differential_coverage"] < 0.60:
        feedback.append(
            "Broaden your differential diagnosis list to include key life-threatening and branch-relevant mimics."
        )

    if features["history_completeness"] < 0.65:
        if branch_code == "obgyn":
            feedback.append(
                "Obstetric/gynaecological history is incomplete (ensure LMP, gravidity/parity, gestational age, and bleeding/pain character are documented)."
            )
        elif branch_code == "paediatrics":
            feedback.append(
                "Paediatric history is incomplete (include immunization status, birth/developmental history, feeding, and symptom onset)."
            )
        else:
            feedback.append(
                "Expand focused clinical history to capture risk factors, onset/progression, and pertinent negatives."
            )

    if features["exam_completeness"] < 0.65:
        if branch_code == "neurosurgery":
            feedback.append(
                "Neurological examination needs explicit documentation of GCS score, pupillary reactivity, and focal motor/sensory deficits."
            )
        elif branch_code == "ophthalmology":
            feedback.append(
                "Ophthalmic exam must document visual acuity, pupillary reaction, intraocular pressure/globe tenderness, and anterior segment findings."
            )
        elif branch_code == "orthopaedics":
            feedback.append(
                "Orthopaedic examination should explicitly record distal neurovascular status (pulses, capillary refill, sensation, motor) and compartment tension."
            )
        else:
            feedback.append(
                "Document targeted physical examination findings and vital sign abnormalities more thoroughly."
            )

    if features["investigations_score"] < 0.65:
        feedback.append(
            "Order priority bedside and confirmatory diagnostic investigations (avoid omitting urgent first-line tests)."
        )

    if features["management_score"] < 0.65:
        feedback.append(
            "Strengthen acute stabilization and definitive management steps (resuscitation, targeted pharmacotherapy, and timely specialist/surgical intervention)."
        )

    if features["aetcom_score"] < 0.60:
        feedback.append(
            "Enhance AETCOM documentation: address empathetic communication, informed consent, prognosis counselling, and family involvement."
        )

    if not feedback:
        feedback.append(
            "Strong, well-structured clinical reasoning with complete red-flag recognition and appropriate AETCOM integration."
        )

    return feedback


def evaluate_rubric(submission: dict[str, Any], rubric: dict[str, Any], branch_code: str) -> dict[str, Any]:
    """Evaluate a student diagnostic submission against a branch-specific clinical rubric."""
    sub = submission if isinstance(submission, dict) else {}
    rub = rubric if isinstance(rubric, dict) else {}
    branch = (branch_code or "medicine").strip().lower()

    primary_dx = _coerce_str(sub.get("primary_diagnosis"))
    differentials = _coerce_list(sub.get("differentials"))
    history_findings = _coerce_str(sub.get("history_findings"))
    exam_findings = _coerce_str(sub.get("exam_findings"))
    investigations = _coerce_list(sub.get("investigations"))
    management_plan = _coerce_str(sub.get("management_plan"))
    red_flags_identified = _coerce_list(sub.get("red_flags_identified"))
    aetcom_notes = _coerce_str(sub.get("aetcom_notes"))

    expected_primary = _coerce_list(rub.get("expected_primary"))
    expected_differentials = _coerce_list(rub.get("expected_differentials"))
    key_history_terms = _coerce_list(rub.get("key_history_terms"))
    key_exam_terms = _coerce_list(rub.get("key_exam_terms"))
    expected_investigations = _coerce_list(rub.get("expected_investigations"))
    key_management_terms = _coerce_list(rub.get("key_management_terms"))
    critical_red_flags = _coerce_list(rub.get("critical_red_flags"))
    aetcom_criteria = _coerce_list(rub.get("aetcom_criteria"))

    primary_dx_match = _best_target_match(expected_primary, primary_dx, [primary_dx] if primary_dx else [])
    if primary_dx_match < 0.45 and differentials:
        diff_fallback = _best_target_match(expected_primary, " ".join(differentials), differentials)
        primary_dx_match = max(primary_dx_match, round(0.45 * diff_fallback, 4))

    diff_text = " ".join(differentials)
    differential_coverage = _coverage_score(expected_differentials, diff_text, differentials)

    history_completeness = _coverage_score(key_history_terms, history_findings)
    exam_completeness = _coverage_score(key_exam_terms, exam_findings)

    inv_text = " ".join(investigations)
    investigations_score = _coverage_score(expected_investigations, inv_text, investigations)

    management_score = _coverage_score(key_management_terms, management_plan)

    rf_text = " ".join(red_flags_identified)
    missed_red_flags: list[str] = []
    if critical_red_flags:
        rf_scores: list[float] = []
        for rf in critical_red_flags:
            score = _phrase_match_score(rf, rf_text, red_flags_identified)
            rf_scores.append(score)
            if score < 0.55:
                missed_red_flags.append(rf)
        red_flag_score = float(sum(rf_scores) / len(rf_scores))
    else:
        red_flag_score = 1.0

    aetcom_score = _coverage_score(aetcom_criteria, aetcom_notes)

    features: dict[str, float] = {
        "primary_dx_match": round(min(1.0, max(0.0, primary_dx_match)), 4),
        "differential_coverage": round(min(1.0, max(0.0, differential_coverage)), 4),
        "history_completeness": round(min(1.0, max(0.0, history_completeness)), 4),
        "exam_completeness": round(min(1.0, max(0.0, exam_completeness)), 4),
        "investigations_score": round(min(1.0, max(0.0, investigations_score)), 4),
        "management_score": round(min(1.0, max(0.0, management_score)), 4),
        "red_flag_score": round(min(1.0, max(0.0, red_flag_score)), 4),
        "aetcom_score": round(min(1.0, max(0.0, aetcom_score)), 4),
    }

    weights = _resolve_weights(branch, rub.get("weights"))
    weighted_rubric_score = round(
        100.0 * sum(features[k] * weights[k] for k in FEATURE_KEYS),
        2,
    )

    cognitive_scores = _compute_cognitive_scores(features)
    feedback = _build_feedback(features, missed_red_flags, branch)

    return {
        "features": features,
        "weighted_rubric_score": weighted_rubric_score,
        "missed_red_flags": missed_red_flags,
        "cognitive_scores": cognitive_scores,
        "feedback": feedback,
    }


def submission_to_clinical_text(submission: dict[str, Any]) -> str:
    """Flatten a diagnostic submission dict into a coherent text document for TF-IDF."""
    sub = submission if isinstance(submission, dict) else {}
    parts = [
        _coerce_str(sub.get("primary_diagnosis")),
        " ".join(_coerce_list(sub.get("differentials"))),
        _coerce_str(sub.get("history_findings")),
        _coerce_str(sub.get("exam_findings")),
        " ".join(_coerce_list(sub.get("investigations"))),
        _coerce_str(sub.get("management_plan")),
        " ".join(_coerce_list(sub.get("red_flags_identified"))),
        _coerce_str(sub.get("aetcom_notes")),
    ]
    return " ".join(p.strip() for p in parts if p and p.strip())


def build_feature_vector(
    features: dict[str, float],
    tfidf_similarity: float,
    branch_code: str,
) -> list[float]:
    """Assemble the exact 16-dim feature vector shared by training and inference."""
    branch = (branch_code or "").strip().lower()
    vec = [float(features.get(k, 0.0)) for k in FEATURE_KEYS]
    vec.append(float(min(1.0, max(0.0, tfidf_similarity))))
    vec.extend(1.0 if branch == code else 0.0 for code in BRANCH_CODES)
    return vec
