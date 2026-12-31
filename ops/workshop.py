"""Handover checks adapted from src/analyze/app.py, AI Signal Insight Action.
Copyright (c) 2026 Emojot Inc. MIT licence in docs/third-party/Bedrock-MIT.txt.
"""


def _validate_max_words(value, max_words, field_name):
    if len(value.split()) > max_words:
        raise ValueError(f"'{field_name}' must be at most {max_words} words")


def _normalize_enum_value(output, field_name, allowed_values):
    value = output.get(field_name)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"'{field_name}' must be a non-empty string")
    normalized = value.strip().lower()
    if normalized not in allowed_values:
        raise ValueError(f"Invalid choice for {field_name}")
    return normalized


def check_handover(note, prediction, scenario):
    """Independently verify the status, facts, lead and rendered text in the client."""
    if (
        note.get("status") != "VALIDATED"
        or note.get("mode") != "live"
        or note.get("http") != 200
        or note.get("model") != "tinyllama"
    ):
        raise ValueError("No live model output")
    lead = _normalize_enum_value(note, "lead", {"history", "payment"})
    if note["lead"] != lead:
        raise ValueError("Noncanonical lead")
    n = 5 if scenario == "normal" else 0
    facts = {
        "days_overdue": 7,
        "late_count": n,
        "payment": "partial",
        "priority": prediction["priority"],
    }
    if note["facts"] != facts:
        raise ValueError("Facts do not match the case")
    history = f"{n} of the last 6 instalments were late."
    payment = "The current instalment is partly paid."
    action = (
        "Review the repayment history first."
        if prediction["priority"]
        else "Keep this case in the routine queue."
    )
    expected = " ".join(
        [history, payment, action] if lead == "history" else [payment, history, action]
    )
    if note["draft"] != expected:
        raise ValueError("Unverified claim")
    _validate_max_words(expected, 30, "handover")
    return expected
