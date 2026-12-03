"""Runtime hybrid ML + rubric diagnostic evaluator with safety guardrails."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.ml.rubric_engine import (
    build_feature_vector,
    evaluate_rubric,
    submission_to_clinical_text,
)
from app.ml.train import DEFAULT_ARTIFACT_DIR, MODEL_VERSION, train_and_save_model


class DiagnosticEvaluator:
    """Thread-safe singleton evaluator combining branch rubric scoring and trained ML models."""

    def __init__(self, artifact_dir: str | Path | None = None) -> None:
        self.artifact_dir = Path(artifact_dir) if artifact_dir else DEFAULT_ARTIFACT_DIR
        self.model_path = self.artifact_dir / "medcbme_model.joblib"
        self.metrics_path = self.artifact_dir / "metrics.json"
        self._lock = threading.RLock()

        self._vectorizer: Any = None
        self._regressor: Any = None
        self._classifier: Any = None
        self._model_version: str = MODEL_VERSION
        self._trained_at: str = ""
        self._metrics: dict[str, Any] = {}

        self._ensure_loaded()

    def _ensure_loaded(self) -> None:
        with self._lock:
            if not self.model_path.exists():
                train_and_save_model(str(self.artifact_dir))
            self._load_bundle()

    def _load_bundle(self) -> None:
        bundle = joblib.load(self.model_path)
        self._vectorizer = bundle["vectorizer"]
        self._regressor = bundle["regressor"]
        self._classifier = bundle["classifier"]
        self._model_version = str(bundle.get("model_version", MODEL_VERSION))
        self._trained_at = str(bundle.get("trained_at", ""))
        metrics = bundle.get("metrics") or {}
        if not metrics and self.metrics_path.exists():
            metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))
        self._metrics = dict(metrics)

    def _compute_tfidf_similarity(self, submission: dict[str, Any], rubric: dict[str, Any]) -> float:
        student_text = submission_to_clinical_text(submission)
        gold_text = str((rubric or {}).get("gold_reasoning") or "").strip()
        if not student_text or not gold_text or self._vectorizer is None:
            return 0.0
        vecs = self._vectorizer.transform([student_text, gold_text])
        sim = float(np.asarray(vecs[0].multiply(vecs[1]).sum()).ravel()[0])
        return float(np.clip(sim, 0.0, 1.0))

    def evaluate(
        self,
        submission: dict[str, Any],
        rubric: dict[str, Any],
        branch_code: str,
    ) -> dict[str, Any]:
        """Evaluate a clinical submission using branch rubric rules + trained ML models."""
        start = time.perf_counter()
        branch = (branch_code or "medicine").strip().lower()

        rubric_result = evaluate_rubric(submission, rubric, branch)
        features = rubric_result["features"]
        missed_red_flags = list(rubric_result["missed_red_flags"])
        feedback = list(rubric_result["feedback"])

        with self._lock:
            if self._regressor is None or self._classifier is None:
                self._ensure_loaded()
            tfidf_sim = self._compute_tfidf_similarity(submission, rubric)
            feature_vec = np.asarray(
                [build_feature_vector(features, tfidf_sim, branch)],
                dtype=float,
            )
            raw_score = float(self._regressor.predict(feature_vec)[0])
            probs = self._classifier.predict_proba(feature_vec)[0]
            classes = [str(c) for c in self._classifier.classes_]
            model_version = self._model_version

        ml_score = round(float(np.clip(raw_score, 0.0, 100.0)), 2)
        best_idx = int(np.argmax(probs))
        verdict = classes[best_idx]
        confidence = round(float(probs[best_idx]), 4)

        # Clinical safety guard: missed critical red flags cannot be COMPETENT.
        if missed_red_flags and verdict == "COMPETENT":
            verdict = "NEEDS_REMEDIATION"
            feedback.append(
                "SAFETY GUARD WARNING: Verdict downgraded from COMPETENT to NEEDS_REMEDIATION "
                "due to missed critical red flag(s): " + ", ".join(missed_red_flags) + "."
            )

        rubric_breakdown: dict[str, float] = {
            **{k: float(v) for k, v in features.items()},
            "clinical_text_similarity": round(tfidf_sim, 4),
        }

        latency_ms = round((time.perf_counter() - start) * 1000.0, 2)

        return {
            "ml_score": ml_score,
            "verdict": verdict,
            "confidence": confidence,
            "rubric_breakdown": rubric_breakdown,
            "missed_red_flags": missed_red_flags,
            "cognitive_scores": rubric_result["cognitive_scores"],
            "feedback": feedback,
            "latency_ms": latency_ms,
            "model_version": model_version,
        }

    def status(self) -> dict[str, Any]:
        """Return current ML model status and evaluation metrics."""
        with self._lock:
            metrics = dict(self._metrics)
            if not metrics and self.metrics_path.exists():
                metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))
            return {
                "model_loaded": self._regressor is not None and self._classifier is not None,
                "model_version": self._model_version,
                "trained_at": metrics.get("trained_at", self._trained_at),
                "samples": metrics.get("samples", 0),
                "train_samples": metrics.get("train_samples", 0),
                "test_samples": metrics.get("test_samples", 0),
                "mae": metrics.get("mae", 0.0),
                "accuracy": metrics.get("accuracy", 0.0),
                "f1_macro": metrics.get("f1_macro", 0.0),
                "branches_covered": metrics.get("branches_covered", []),
                "artifact_path": str(self.model_path),
            }

    def retrain(self) -> dict[str, Any]:
        """Retrain the hybrid ML model from the clinical corpus and reload it."""
        with self._lock:
            metrics = train_and_save_model(str(self.artifact_dir))
            self._load_bundle()
            return {
                "status": "retrained",
                **metrics,
                "artifact_path": str(self.model_path),
            }


_evaluator_singleton: DiagnosticEvaluator | None = None
_singleton_lock = threading.RLock()


def get_evaluator() -> DiagnosticEvaluator:
    """Return the process-wide DiagnosticEvaluator singleton."""
    global _evaluator_singleton
    with _singleton_lock:
        if _evaluator_singleton is None:
            _evaluator_singleton = DiagnosticEvaluator()
        return _evaluator_singleton
