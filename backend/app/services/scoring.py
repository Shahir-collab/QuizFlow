from __future__ import annotations

import re
from typing import Any, Dict, List, Tuple

from ..models import Question


def _normalize_text(val: Any) -> str:
    if val is None:
        return ""
    return re.sub(r"\s+", " ", str(val).strip().lower())


def evaluate_question_answer(
    question: Question,
    submitted: Any,
    negative_marking: bool = False,
    negative_mark_value: float = 0.25,
) -> Tuple[bool, bool, float, Any]:
    """
    Evaluate a user's answer for any of the 8 supported question formats.
    Returns (is_correct, is_unanswered, points_awarded, correct_answer_summary).
    """
    qtype = question.question_type
    points = float(question.points or 1.0)
    options = question.options or []
    meta = question.metadata_json or {}

    # Detect unanswered
    if submitted is None or submitted == "" or submitted == [] or submitted == {}:
        if qtype in ("mcq", "true_false", "image_based", "code_based"):
            corr = [o.id for o in options if o.is_correct]
            return False, True, 0.0, corr[0] if corr else None
        if qtype == "multiple_select":
            return False, True, 0.0, [o.id for o in options if o.is_correct]
        if qtype in ("fill_blank", "short_answer"):
            return False, True, 0.0, meta.get("accepted_answers", [])
        if qtype == "matching":
            return False, True, 0.0, {o.option_text: o.match_pair_text for o in options}
        return False, True, 0.0, None

    is_correct = False
    correct_summary: Any = None

    if qtype in ("mcq", "true_false", "image_based", "code_based"):
        # Support either option_id (int/str) or option_text match
        correct_opts = [o for o in options if o.is_correct]
        correct_ids = {o.id for o in correct_opts}
        correct_summary = correct_opts[0].id if correct_opts else None
        try:
            chosen_id = int(submitted)
            is_correct = chosen_id in correct_ids
        except (ValueError, TypeError):
            norm_sub = _normalize_text(submitted)
            is_correct = any(_normalize_text(o.option_text) == norm_sub for o in correct_opts)

    elif qtype == "multiple_select":
        correct_ids = {o.id for o in options if o.is_correct}
        correct_summary = sorted(correct_ids)
        if isinstance(submitted, list):
            try:
                chosen_ids = {int(x) for x in submitted}
            except (ValueError, TypeError):
                chosen_ids = set()
            is_correct = bool(correct_ids) and chosen_ids == correct_ids

    elif qtype in ("fill_blank", "short_answer"):
        accepted = [_normalize_text(a) for a in meta.get("accepted_answers", []) if str(a).strip()]
        if not accepted and options:
            accepted = [_normalize_text(o.option_text) for o in options if o.is_correct]
        correct_summary = meta.get("accepted_answers") or [o.option_text for o in options if o.is_correct]
        norm_sub = _normalize_text(submitted)
        if qtype == "fill_blank":
            is_correct = norm_sub in accepted
        else:
            # Short answer: exact match or contains key accepted phrase
            is_correct = any(
                norm_sub == acc or (len(acc) >= 3 and acc in norm_sub)
                for acc in accepted
            )

    elif qtype == "matching":
        expected = {o.option_text: o.match_pair_text for o in options if o.match_pair_text is not None}
        correct_summary = expected
        if isinstance(submitted, dict) and expected:
            is_correct = all(
                _normalize_text(submitted.get(k)) == _normalize_text(v)
                for k, v in expected.items()
            )

    if is_correct:
        awarded = points
    else:
        awarded = -float(negative_mark_value) if negative_marking else 0.0

    return is_correct, False, round(awarded, 2), correct_summary
