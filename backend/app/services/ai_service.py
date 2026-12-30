from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ..core.config import get_settings


class AIGenerationError(Exception):
    pass


def validate_generated_questions(questions: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    FR-018: Validate generated questions for missing choices, missing correct answers,
    duplicates, incomplete content, and invalid structures.
    """
    valid: List[Dict[str, Any]] = []
    warnings: List[str] = []
    seen_texts = set()

    for idx, q in enumerate(questions):
        qtext = str(q.get("question_text") or "").strip()
        qtype = str(q.get("question_type") or "mcq").strip().lower()
        if len(qtext) < 8:
            warnings.append(f"Skipped item {idx + 1}: incomplete question text.")
            continue

        norm = re.sub(r"\W+", " ", qtext.lower()).strip()
        if norm in seen_texts:
            warnings.append(f"Removed duplicate question: '{qtext[:50]}...'")
            continue

        options = q.get("options") or []
        meta = q.get("metadata_json") or {}

        if qtype in ("mcq", "multiple_select", "true_false", "image_based", "code_based"):
            if len(options) < 2:
                warnings.append(f"Skipped question '{qtext[:40]}': insufficient answer choices.")
                continue
            has_correct = any(bool(o.get("is_correct")) for o in options)
            if not has_correct:
                warnings.append(f"Skipped question '{qtext[:40]}': missing correct answer.")
                continue
            if qtype == "mcq" and sum(1 for o in options if o.get("is_correct")) > 1:
                # Normalize to single correct answer for MCQ
                found = False
                for o in options:
                    if o.get("is_correct"):
                        if not found:
                            found = True
                        else:
                            o["is_correct"] = False
        elif qtype in ("fill_blank", "short_answer"):
            accepted = meta.get("accepted_answers") or []
            if not accepted:
                warnings.append(f"Skipped question '{qtext[:40]}': missing accepted answer key.")
                continue
        elif qtype == "matching":
            if len(options) < 2 or not all(o.get("match_pair_text") for o in options):
                warnings.append(f"Skipped matching question '{qtext[:40]}': incomplete pairs.")
                continue
        else:
            warnings.append(f"Skipped question '{qtext[:40]}': unsupported type '{qtype}'.")
            continue

        if not q.get("explanation"):
            q["explanation"] = f"Correct answer derived from core principles of {q.get('topic_tag') or 'this topic'}."

        seen_texts.add(norm)
        valid.append(q)

    return valid, warnings


def _extract_sentences(text: str) -> List[str]:
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    raw = re.split(r"(?<=[.!?])\s+", cleaned)
    return [s.strip() for s in raw if 35 <= len(s.strip()) <= 320]


def _pick_key_term(sentence: str) -> Optional[str]:
    # Prefer capitalized multi/single terms or longest meaningful technical word
    candidates = re.findall(r"\b[A-Za-z][A-Za-z0-9_-]{4,}\b", sentence)
    stop = {
        "which", "their", "there", "these", "those", "about", "because", "through",
        "between", "during", "where", "while", "using", "called", "known", "system",
        "model", "models", "process", "method", "example", "allows", "provides",
    }
    filtered = [c for c in candidates if c.lower() not in stop]
    if not filtered:
        return None
    # Sort by capitalization or length
    filtered.sort(key=lambda w: (w[0].isupper(), len(w)), reverse=True)
    return filtered[0]


def _build_local_questions(
    topic: str,
    difficulty: str,
    count: int,
    question_types: List[str],
    language: str = "English",
    source_text: Optional[str] = None,
    include_explanations: bool = True,
) -> List[Dict[str, Any]]:
    """
    Deterministic, grounded NLP synthesis engine used when no external LLM key is configured.
    When source_text is supplied, questions & explanations are strictly grounded in extracted sentences.
    """
    allowed_types = [t for t in question_types if t in {"mcq", "multiple_select", "true_false", "fill_blank", "short_answer", "matching", "code_based"}]
    if not allowed_types:
        allowed_types = ["mcq", "true_false", "fill_blank"]

    questions: List[Dict[str, Any]] = []
    sentences = _extract_sentences(source_text) if source_text else []

    if sentences:
        # Collect vocabulary pool from document for plausible distractors
        vocab_pool: List[str] = []
        for s in sentences:
            term = _pick_key_term(s)
            if term and term not in vocab_pool:
                vocab_pool.append(term)
        fallback_terms = ["Entropy", "Gradient", "Protocol", "Abstraction", "Latency", "Optimization", "Synthesis"]
        for ft in fallback_terms:
            if ft not in vocab_pool:
                vocab_pool.append(ft)

        for i in range(count):
            sent = sentences[i % len(sentences)]
            term = _pick_key_term(sent) or topic.split()[0]
            qtype = allowed_types[i % len(allowed_types)]
            distractors = [v for v in vocab_pool if v.lower() != term.lower()][:3]
            while len(distractors) < 3:
                distractors.append(f"Concept {len(distractors) + 1}")

            grounded_expl = (
                f"Grounded in uploaded source material: \"{sent}\""
                if include_explanations
                else ""
            )

            if qtype == "true_false":
                questions.append({
                    "question_text": f"According to the uploaded material on {topic}: {sent}",
                    "question_type": "true_false",
                    "difficulty": difficulty,
                    "topic_tag": topic,
                    "explanation": grounded_expl,
                    "points": 1.0,
                    "options": [
                        {"option_text": "True", "is_correct": True},
                        {"option_text": "False", "is_correct": False},
                    ],
                })
            elif qtype == "fill_blank":
                masked = re.sub(rf"\b{re.escape(term)}\b", "____", sent, count=1)
                if "____" not in masked:
                    masked = f"In {topic}, the key term described here is ____: {sent}"
                questions.append({
                    "question_text": f"Complete the statement from the source text: {masked}",
                    "question_type": "fill_blank",
                    "difficulty": difficulty,
                    "topic_tag": topic,
                    "explanation": grounded_expl,
                    "points": 1.0,
                    "metadata_json": {"accepted_answers": [term, term.lower()]},
                    "options": [],
                })
            elif qtype == "short_answer":
                questions.append({
                    "question_text": f"Based on the uploaded document, which key concept completes this context: \"{re.sub(rf'\\b{re.escape(term)}\\b', '[?]', sent, count=1)}\"?",
                    "question_type": "short_answer",
                    "difficulty": difficulty,
                    "topic_tag": topic,
                    "explanation": grounded_expl,
                    "points": 1.0,
                    "metadata_json": {"accepted_answers": [term, term.lower()]},
                    "options": [],
                })
            elif qtype == "multiple_select":
                questions.append({
                    "question_text": f"Based on the source material ({topic}), identify valid concept(s) highlighted in this passage: \"{sent[:110]}...\"",
                    "question_type": "multiple_select",
                    "difficulty": difficulty,
                    "topic_tag": topic,
                    "explanation": grounded_expl,
                    "points": 1.5,
                    "options": [
                        {"option_text": term, "is_correct": True},
                        {"option_text": f"Core {topic} principles", "is_correct": True},
                        {"option_text": f"Unrelated {distractors[0]} noise", "is_correct": False},
                        {"option_text": f"Deprecated {distractors[1]} heuristic", "is_correct": False},
                    ],
                })
            else:
                masked = re.sub(rf"\b{re.escape(term)}\b", "[____]", sent, count=1)
                questions.append({
                    "question_text": f"In the context of {topic}, which term best fills [____] in: \"{masked}\"?",
                    "question_type": "mcq",
                    "difficulty": difficulty,
                    "topic_tag": topic,
                    "explanation": grounded_expl,
                    "points": 1.0,
                    "options": [
                        {"option_text": term, "is_correct": True},
                        {"option_text": distractors[0], "is_correct": False},
                        {"option_text": distractors[1], "is_correct": False},
                        {"option_text": distractors[2], "is_correct": False},
                    ],
                })
        return questions

    # Topic-based rich bank + structured synthesis
    topic_clean = topic.strip() or "Computer Science"
    templates = [
        (
            "mcq",
            f"Which fundamental principle best characterizes {topic_clean} at an {difficulty} level?",
            [
                (f"Systematic decomposition, empirical validation, and iterative refinement in {topic_clean}", True),
                ("Relying solely on unverified assumptions without feedback loops", False),
                ("Ignoring boundary conditions and edge-case constraints", False),
                ("Avoiding structured evaluation metrics altogether", False),
            ],
            f"{topic_clean} relies on measurable models, structured reasoning, and continuous validation.",
        ),
        (
            "true_false",
            f"In {topic_clean}, evaluating performance across diverse edge cases reduces systematic bias and improves generalization.",
            [("True", True), ("False", False)],
            f"Testing diverse edge cases is essential in {topic_clean} to verify robustness beyond trivial examples.",
        ),
        (
            "multiple_select",
            f"Which practices directly strengthen mastery and reliability in {topic_clean}? (Select all that apply)",
            [
                ("Active recall and spaced validation", True),
                ("Benchmarking against clear baselines", True),
                ("Skipping root-cause analysis on failures", False),
                ("Documenting assumptions and constraints", True),
            ],
            "Active recall, baseline benchmarking, and explicit constraint analysis are proven pillars of technical mastery.",
        ),
        (
            "fill_blank",
            f"In {topic_clean}, breaking a complex problem into smaller, reusable sub-problems is known as ____.",
            [],
            "Decomposition (or modularity) makes complex systems tractable and testable.",
        ),
        (
            "matching",
            f"Match each core workflow phase in {topic_clean} with its primary outcome.",
            [
                ("Exploration", True, "Define scope, constraints, and key variables"),
                ("Execution", True, "Apply methods or models to solve the problem"),
                ("Evaluation", True, "Measure accuracy, latency, and failure modes"),
            ],
            "A disciplined workflow moves from scoped exploration to execution and rigorous evaluation.",
        ),
        (
            "code_based",
            f"Consider this diagnostic scoring helper used in a {topic_clean} benchmark. What value does it return?",
            [
                ("80.0", True),
                ("75.0", False),
                ("100.0", False),
                ("4.0", False),
            ],
            "Four out of five passing checks equals (4 / 5) * 100 = 80.0.",
        ),
        (
            "short_answer",
            f"Name one primary benefit of iterative feedback loops in {topic_clean}.",
            [],
            "Feedback loops catch errors early, calibrate accuracy, and accelerate targeted improvement.",
        ),
    ]

    focus_angles = [
        "core architecture",
        "practical application",
        "performance trade-offs",
        "edge-case behavior",
        "evaluation methodology",
        "design constraints",
        "error diagnosis",
        "scalability principles",
    ]
    for i in range(count):
        desired = allowed_types[i % len(allowed_types)]
        chosen = next((t for t in templates if t[0] == desired), templates[i % len(templates)])
        qtype, qtext, opts, expl = chosen
        angle = focus_angles[i % len(focus_angles)]
        if i >= len(allowed_types) or i >= len(templates):
            qtext = f"Focusing on {angle} ({language}): {qtext}"
        item: Dict[str, Any] = {
            "question_text": qtext,
            "question_type": qtype,
            "difficulty": difficulty,
            "topic_tag": topic_clean,
            "explanation": expl if include_explanations else "",
            "points": 2.0 if difficulty == "advanced" else 1.0,
            "options": [],
        }
        if qtype == "matching":
            item["options"] = [
                {"option_text": o[0], "is_correct": o[1], "match_pair_text": o[2]} for o in opts
            ]
        elif qtype in ("fill_blank", "short_answer"):
            if qtype == "fill_blank":
                item["metadata_json"] = {"accepted_answers": ["decomposition", "modularity", "modularization"]}
            else:
                item["metadata_json"] = {"accepted_answers": ["accuracy", "improvement", "error detection", "feedback", "calibration"]}
        else:
            item["options"] = [{"option_text": o[0], "is_correct": o[1]} for o in opts]
        if qtype == "code_based":
            item["code_language"] = "python"
            item["code_snippet"] = "results = [True, True, False, True, True]\nscore = (sum(results) / len(results)) * 100\nprint(round(score, 1))"
        questions.append(item)

    return questions


def _parse_json_array(raw_text: str) -> List[Dict[str, Any]]:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?", "", cleaned).strip()
        cleaned = re.sub(r"```$", "", cleaned).strip()
    match = re.search(r"\[.*\]", cleaned, flags=re.DOTALL)
    if match:
        cleaned = match.group(0)
    data = json.loads(cleaned)
    if not isinstance(data, list):
        raise ValueError("LLM response was not a JSON array.")
    return data


async def generate_quiz_questions(
    topic: str,
    difficulty: str = "intermediate",
    question_count: int = 5,
    question_types: Optional[List[str]] = None,
    language: str = "English",
    source_text: Optional[str] = None,
    include_explanations: bool = True,
    provider_override: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], str, List[str]]:
    """
    Generate and validate quiz questions using configured LLM (Gemini / OpenAI / Groq)
    or grounded NLP synthesis fallback.
    Returns (validated_questions, provider_used, validation_warnings).
    """
    settings = get_settings()
    qtypes = question_types or ["mcq", "multiple_select", "true_false", "fill_blank"]
    provider = (provider_override or settings.AI_PROVIDER or "auto").lower()

    use_gemini = bool(settings.GEMINI_API_KEY) and provider in ("auto", "gemini")
    use_openai = bool(settings.OPENAI_API_KEY) and provider in ("auto", "openai")
    use_groq = bool(settings.GROQ_API_KEY) and provider in ("auto", "groq")

    prompt = (
        f"Generate exactly {question_count} educational quiz questions in {language} on topic '{topic}' "
        f"at '{difficulty}' difficulty. Allowed question_type values: {', '.join(qtypes)}.\n"
        "Return ONLY a valid JSON array where each object has keys:\n"
        "- question_text (string)\n"
        "- question_type (one of mcq, multiple_select, true_false, fill_blank, short_answer, matching, code_based)\n"
        "- difficulty (beginner|intermediate|advanced)\n"
        "- topic_tag (string)\n"
        "- explanation (string)\n"
        "- points (number)\n"
        "- options (array of {option_text, is_correct, match_pair_text?}; empty for fill_blank/short_answer)\n"
        "- metadata_json ({accepted_answers: [...]} for fill_blank/short_answer)\n"
    )
    if source_text:
        prompt += f"\nStrictly ground questions in this source material:\n{source_text[:6500]}"

    raw_questions: Optional[List[Dict[str, Any]]] = None
    provider_used = "quizflow-nlp-engine"

    try:
        if use_openai:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.4,
                    },
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                raw_questions = _parse_json_array(content)
                provider_used = "openai:gpt-4o-mini"
        elif use_gemini:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={settings.GEMINI_API_KEY}",
                    json={"contents": [{"parts": [{"text": prompt}]}]},
                )
                resp.raise_for_status()
                content = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                raw_questions = _parse_json_array(content)
                provider_used = "google:gemini-2.0-flash"
        elif use_groq:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json={
                        "model": "llama-3.3-70b-versatile",
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.4,
                    },
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                raw_questions = _parse_json_array(content)
                provider_used = "groq:llama-3.3-70b"
    except Exception:
        raw_questions = None

    if raw_questions is None:
        raw_questions = _build_local_questions(
            topic=topic,
            difficulty=difficulty,
            count=question_count,
            question_types=qtypes,
            language=language,
            source_text=source_text,
            include_explanations=include_explanations,
        )
        provider_used = "quizflow-grounded-engine" if source_text else "quizflow-synthesis-engine"

    validated, warnings = validate_generated_questions(raw_questions)
    if not validated:
        raise AIGenerationError("AI output failed structural validation. Please retry with a clearer topic or document.")
    return validated[:question_count], provider_used, warnings


async def ask_ai_tutor(
    question_text: str,
    explanation: str,
    user_message: str,
    level: str = "intermediate",
    mode: str = "explain",
    source_text: Optional[str] = None,
    weak_topics: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    FR-046..FR-051: Contextual AI Tutor supporting Beginner/Intermediate/Advanced levels,
    examples, revision advice, and source-material grounding.
    """
    settings = get_settings()
    grounded = False
    grounding_note = ""

    if source_text:
        # Check keyword overlap with source document (FR-051)
        keywords = [w.lower() for w in re.findall(r"\b[a-zA-Z]{4,}\b", user_message + " " + question_text)]
        matched_sentences = [
            s for s in _extract_sentences(source_text)
            if any(k in s.lower() for k in keywords[:8])
        ]
        if matched_sentences:
            grounded = True
            grounding_note = f"\n\n**Source Grounding:** Found directly in your uploaded material: _\"{matched_sentences[0]}\"_"
        else:
            grounding_note = "\n\n**Note:** This follow-up goes beyond what is explicitly stated in your uploaded document, so the explanation below draws on general domain knowledge."

    system_prompt = (
        f"You are QuizFlow's AI Tutor. Respond at a {level} comprehension level. "
        f"Question context: {question_text}. Official explanation: {explanation}. "
        f"Mode: {mode}."
    )
    if source_text:
        system_prompt += f" Prioritize this uploaded source text and state if something isn't covered: {source_text[:3000]}"

    reply_text: Optional[str] = None
    provider_used = "quizflow-tutor"

    try:
        if settings.OPENAI_API_KEY:
            async with httpx.AsyncClient(timeout=20.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_message},
                        ],
                    },
                )
                r.raise_for_status()
                reply_text = r.json()["choices"][0]["message"]["content"]
                provider_used = "openai:gpt-4o-mini"
        elif settings.GEMINI_API_KEY:
            async with httpx.AsyncClient(timeout=20.0) as client:
                r = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={settings.GEMINI_API_KEY}",
                    json={"contents": [{"parts": [{"text": system_prompt + "\nUser: " + user_message}]}]},
                )
                r.raise_for_status()
                reply_text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
                provider_used = "google:gemini-2.0-flash"
    except Exception:
        reply_text = None

    if not reply_text:
        if mode == "example":
            reply_text = (
                f"**Concrete Example ({level.title()} Level):**\n"
                f"Imagine applying this concept step by step: starting from the core rule — _{explanation or question_text}_ — "
                f"test one small input first, observe the output, and contrast it with an edge case. "
                f"For example, if you double the input size or flip the constraint, you immediately see why the correct answer holds."
            )
        elif mode == "revision":
            topics_str = ", ".join(weak_topics[:3]) if weak_topics else "this core concept"
            reply_text = (
                f"**Targeted Revision Plan ({level.title()} Level):**\n"
                f"1. Re-read the key takeaway: {explanation}\n"
                f"2. Focus extra practice on: **{topics_str}**.\n"
                f"3. Try 3 rapid-fire questions in Revision Mode after reviewing this card."
            )
        else:
            if level == "beginner":
                reply_text = (
                    f"**Simple Breakdown:**\n"
                    f"Think of it this way: {explanation or 'this question tests the core rule behind the topic.'} "
                    f"Regarding your question (_{user_message}_), focus on the cause-and-effect relationship first before memorizing formulas."
                )
            elif level == "advanced":
                reply_text = (
                    f"**Deep Technical Analysis:**\n"
                    f"{explanation} In practice, notice the boundary assumptions behind _{question_text[:80]}..._ — "
                    f"evaluating complexity, invariance, and failure modes clarifies why alternative options break down."
                )
            else:
                reply_text = (
                    f"**Guided Explanation:**\n"
                    f"{explanation}\n\n"
                    f"To address your question (_{user_message}_): verify each option against the core principle tested here and eliminate distractors that violate edge constraints."
                )
        reply_text = reply_text + grounding_note

    return {
        "reply": reply_text,
        "level": level,
        "grounded_in_source": grounded,
        "provider": provider_used,
    }
