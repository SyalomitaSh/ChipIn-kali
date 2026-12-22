
"""Category classification service for ChipIn."""

from pathlib import Path

import joblib


# Path to the trained classifier model
MODEL_PATH = (
    Path(__file__).resolve().parents[2]
    / "models"
    / "classifier"
    / "category_classifier_final.joblib"
)


def load_model():
    """Load the trained classifier."""
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Classifier model not found: {MODEL_PATH}"
        )

    return joblib.load(MODEL_PATH)


# Load model once when this module is imported
model = load_model()


def predict_category(text: str) -> dict:
    """Predict expense category from transaction description."""

    if not isinstance(text, str) or not text.strip():
        raise ValueError(
            "Transaction description cannot be empty."
        )

    probabilities = model.predict_proba([text])[0]
    predicted_index = probabilities.argmax()

    return {
        "category": str(model.classes_[predicted_index]),
        "confidence": float(probabilities[predicted_index]),
        "probabilities": {
            str(category): float(probability)
            for category, probability in zip(
                model.classes_, probabilities
            )
        },
    }
