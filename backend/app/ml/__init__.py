"""Hybrid branch-rubric and scikit-learn diagnostic evaluation engine."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from app.ml.dataset import CLINICAL_CASES, generate_training_corpus
from app.ml.rubric_engine import (
    BRANCH_CODES,
    BRANCH_DEFAULT_WEIGHTS,
    FEATURE_KEYS,
    build_feature_vector,
    evaluate_rubric,
    submission_to_clinical_text,
)

if TYPE_CHECKING:
    from app.ml.predictor import DiagnosticEvaluator, get_evaluator
    from app.ml.train import train_and_save_model

__all__ = [
    "BRANCH_CODES",
    "BRANCH_DEFAULT_WEIGHTS",
    "CLINICAL_CASES",
    "DiagnosticEvaluator",
    "FEATURE_KEYS",
    "build_feature_vector",
    "evaluate_rubric",
    "generate_training_corpus",
    "get_evaluator",
    "submission_to_clinical_text",
    "train_and_save_model",
]


def __getattr__(name: str) -> Any:
    if name in {"DiagnosticEvaluator", "get_evaluator"}:
        from app.ml import predictor

        return getattr(predictor, name)
    if name == "train_and_save_model":
        from app.ml.train import train_and_save_model

        return train_and_save_model
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
