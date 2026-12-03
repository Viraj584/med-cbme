"""Training pipeline for MedCBME hybrid rubric + ML diagnostic evaluator.

Trains:
  - TfidfVectorizer (student clinical text vs gold clinical reasoning similarity)
  - GradientBoostingRegressor (predicting continuous ml_score 0-100)
  - RandomForestClassifier (predicting COMPETENT / NEEDS_REMEDIATION / NOT_COMPETENT)

Evaluates on a 20% stratified holdout split and persists `medcbme_model.joblib`
and `metrics.json` under `backend/app/ml/artifacts/` by default.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error
from sklearn.model_selection import train_test_split

from app.ml.dataset import generate_training_corpus
from app.ml.rubric_engine import BRANCH_CODES, FEATURE_KEYS, build_feature_vector

MODEL_VERSION = "medcbme-hybrid-v1.0"
DEFAULT_ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"


def _pairwise_tfidf_similarity(
    vectorizer: TfidfVectorizer,
    text_pairs: list[tuple[str, str]],
) -> np.ndarray:
    """Compute pairwise cosine similarity between (student_text, gold_text) pairs."""
    if not text_pairs:
        return np.zeros(0, dtype=float)
    student_texts = [pair[0] or "" for pair in text_pairs]
    gold_texts = [pair[1] or "" for pair in text_pairs]
    s_mat = vectorizer.transform(student_texts)
    g_mat = vectorizer.transform(gold_texts)
    # TfidfVectorizer produces L2-normalized rows by default, so dot product == cosine similarity.
    sims = np.asarray(s_mat.multiply(g_mat).sum(axis=1)).ravel()
    return np.clip(sims, 0.0, 1.0)


def _assemble_design_matrix(
    rubric_features: list[list[float]],
    tfidf_sims: np.ndarray,
    branches: list[str],
) -> np.ndarray:
    """Build (N, 16) feature matrix using canonical FEATURE_KEYS + similarity + branch one-hot."""
    rows: list[list[float]] = []
    for feat_row, sim, branch in zip(rubric_features, tfidf_sims, branches):
        feat_dict = {key: float(val) for key, val in zip(FEATURE_KEYS, feat_row)}
        rows.append(build_feature_vector(feat_dict, float(sim), branch))
    return np.asarray(rows, dtype=float)


def train_and_save_model(artifact_dir: str | None = None, seed: int = 42) -> dict[str, Any]:
    """Generate corpus, train hybrid ML models on 80/20 split, and save artifacts."""
    out_dir = Path(artifact_dir) if artifact_dir else DEFAULT_ARTIFACT_DIR
    out_dir.mkdir(parents=True, exist_ok=True)

    feature_matrix, text_pairs, scores, labels, branches = generate_training_corpus(seed=seed)

    indices = np.arange(len(labels))
    train_idx, test_idx = train_test_split(
        indices,
        test_size=0.20,
        random_state=seed,
        stratify=labels,
    )

    train_feats = [feature_matrix[i] for i in train_idx]
    test_feats = [feature_matrix[i] for i in test_idx]
    train_pairs = [text_pairs[i] for i in train_idx]
    test_pairs = [text_pairs[i] for i in test_idx]
    train_branches = [branches[i] for i in train_idx]
    test_branches = [branches[i] for i in test_idx]

    y_score_train = np.asarray([scores[i] for i in train_idx], dtype=float)
    y_score_test = np.asarray([scores[i] for i in test_idx], dtype=float)
    y_label_train = [labels[i] for i in train_idx]
    y_label_test = [labels[i] for i in test_idx]

    # Fit TF-IDF strictly on training documents to prevent holdout leakage.
    train_corpus_docs = [s for s, _ in train_pairs] + [g for _, g in train_pairs]
    vectorizer = TfidfVectorizer(
        lowercase=True,
        stop_words="english",
        ngram_range=(1, 2),
        min_df=1,
        max_features=3000,
        sublinear_tf=True,
    )
    vectorizer.fit(train_corpus_docs)

    train_sims = _pairwise_tfidf_similarity(vectorizer, train_pairs)
    test_sims = _pairwise_tfidf_similarity(vectorizer, test_pairs)

    X_train = _assemble_design_matrix(train_feats, train_sims, train_branches)
    X_test = _assemble_design_matrix(test_feats, test_sims, test_branches)

    regressor = GradientBoostingRegressor(
        n_estimators=160,
        learning_rate=0.06,
        max_depth=3,
        subsample=0.9,
        random_state=seed,
    )
    regressor.fit(X_train, y_score_train)

    classifier = RandomForestClassifier(
        n_estimators=220,
        max_depth=10,
        min_samples_leaf=2,
        class_weight="balanced_subsample",
        random_state=seed,
    )
    classifier.fit(X_train, y_label_train)

    pred_scores = np.clip(regressor.predict(X_test), 0.0, 100.0)
    pred_labels = classifier.predict(X_test)

    mae = float(mean_absolute_error(y_score_test, pred_scores))
    accuracy = float(accuracy_score(y_label_test, pred_labels))
    f1_macro = float(f1_score(y_label_test, pred_labels, average="macro"))

    trained_at = datetime.now(timezone.utc).isoformat()
    branches_covered = [b for b in BRANCH_CODES if b in set(branches)]

    metrics: dict[str, Any] = {
        "trained_at": trained_at,
        "model_version": MODEL_VERSION,
        "samples": len(labels),
        "train_samples": int(len(train_idx)),
        "test_samples": int(len(test_idx)),
        "mae": round(mae, 4),
        "accuracy": round(accuracy, 4),
        "f1_macro": round(f1_macro, 4),
        "branches_covered": branches_covered,
    }

    bundle: dict[str, Any] = {
        "vectorizer": vectorizer,
        "regressor": regressor,
        "classifier": classifier,
        "feature_keys": list(FEATURE_KEYS),
        "branch_codes": list(BRANCH_CODES),
        "model_version": MODEL_VERSION,
        "trained_at": trained_at,
        "metrics": metrics,
    }

    model_path = out_dir / "medcbme_model.joblib"
    metrics_path = out_dir / "metrics.json"
    joblib.dump(bundle, model_path, compress=3)
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    return metrics


if __name__ == "__main__":
    result = train_and_save_model()
    print(json.dumps(result, indent=2))
