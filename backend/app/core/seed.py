from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ..models import (
    Achievement,
    AnswerOption,
    Bookmark,
    Category,
    Challenge,
    Friendship,
    Notification,
    PlatformSetting,
    Question,
    Quiz,
    QuizAttempt,
    QuizRating,
    User,
    UserAchievement,
    UserAnswer,
    UserPreference,
    XPTransaction,
)
from .security import hash_password

CATEGORIES = [
    ("Science", "science", "Physics, chemistry, biology, and scientific discovery.", "Atom", "#22D3EE"),
    ("Mathematics", "mathematics", "Algebra, calculus, probability, and discrete math.", "Sigma", "#8B5CF6"),
    ("Computer Science", "computer-science", "Algorithms, data structures, systems, and architecture.", "Cpu", "#6366F1"),
    ("Programming", "programming", "Python, TypeScript, Rust, and software engineering.", "Code2", "#22C55E"),
    ("Artificial Intelligence", "artificial-intelligence", "Machine learning, neural networks, LLMs, and RAG.", "Brain", "#EC4899"),
    ("History", "history", "World civilizations, modern history, and primary sources.", "Landmark", "#F59E0B"),
    ("Geography", "geography", "Physical geography, geopolitics, and cartography.", "Globe", "#14B8A6"),
    ("General Knowledge", "general-knowledge", "Cross-disciplinary trivia and critical thinking.", "Sparkles", "#A855F7"),
    ("Language", "language", "Vocabulary, grammar, rhetoric, and linguistics.", "Languages", "#3B82F6"),
    ("Business", "business", "Strategy, economics, finance, and leadership.", "Briefcase", "#F97316"),
    ("Technology", "technology", "Cloud computing, cybersecurity, and emerging tech.", "Zap", "#06B6D4"),
]

ACHIEVEMENTS = [
    ("first_quiz", "First Steps", "Complete your very first quiz on QuizFlow.", "milestone", "Sparkles", 50, 1, {"attempts": 1}),
    ("perfect_score", "Flawless Mastery", "Achieve 100% accuracy on any quiz.", "accuracy", "Crown", 150, 3, {"accuracy": 100}),
    ("ten_quizzes", "Quiz Enthusiast", "Complete 10 quizzes across any categories.", "volume", "Award", 200, 5, {"attempts": 10}),
    ("seven_day_streak", "Streak Guardian", "Maintain a 7-day consecutive learning streak.", "streak", "Flame", 250, 3, {"streak_days": 7}),
    ("subject_master", "Subject Master", "Score 85%+ across 3 quizzes in a single subject.", "mastery", "GraduationCap", 300, 3, {"subject_mastery": 3}),
    ("multiplayer_champ", "Arena Champion", "Win or place top 3 in a live multiplayer session.", "multiplayer", "Trophy", 200, 5, {"multiplayer_wins": 1}),
    ("ai_explorer", "AI Architect", "Generate a custom quiz using the AI Quiz Studio.", "ai", "Brain", 100, 3, {"ai_generated": 1}),
    ("revision_pro", "Sharp Recall", "Practice questions in Revision Mode.", "revision", "BookmarkCheck", 80, 3, {"revisions": 1}),
]

CHALLENGES = [
    ("daily_quiz_sprint", "Daily Sprint", "Complete 1 quiz today with at least 60% accuracy.", "daily", 1, 75, "quizzes_completed"),
    ("daily_ai_gen", "AI Explorer Daily", "Generate or practice 5 questions today.", "daily", 5, 60, "questions_answered"),
    ("weekly_mastery", "Weekly Scholar", "Complete 5 quizzes this week across any domain.", "weekly", 5, 250, "quizzes_completed"),
    ("weekly_accuracy", "Precision Streak", "Answer 20 questions correctly this week.", "weekly", 20, 200, "correct_answers"),
]

DEFAULT_SETTINGS = [
    ("xp_per_correct_answer", 15, "Base XP awarded per correct answer"),
    ("xp_completion_bonus", 30, "Bonus XP for completing a quiz"),
    ("daily_xp_cap", 2000, "Maximum XP a learner can earn per day (anti-abuse)"),
    ("ai_daily_generation_limit", 50, "Daily AI quiz generations allowed per user"),
    ("max_upload_size_mb", 10, "Maximum document upload size in MB"),
]


def xp_for_level(level: int) -> int:
    return int(100 * (level ** 1.6))


def compute_level(xp: int) -> int:
    lvl = 1
    while xp >= xp_for_level(lvl + 1):
        lvl += 1
    return lvl


def seed_database(db: Session) -> None:
    if db.query(Category).count() > 0:
        return

    # 1. Categories
    cat_map = {}
    for name, slug, desc, icon, color in CATEGORIES:
        cat = Category(name=name, slug=slug, description=desc, icon=icon, color=color)
        db.add(cat)
        db.flush()
        cat_map[slug] = cat

    # 2. Platform settings
    for key, val, desc in DEFAULT_SETTINGS:
        db.add(PlatformSetting(key=key, value_json=val, description=desc))

    # 3. Achievements & Challenges
    ach_map = {}
    for code, title, desc, category, icon, xp_reward, max_rank, criteria in ACHIEVEMENTS:
        ach = Achievement(
            code=code,
            title=title,
            description=desc,
            category=category,
            icon=icon,
            xp_reward=xp_reward,
            max_rank=max_rank,
            criteria_json=criteria,
        )
        db.add(ach)
        db.flush()
        ach_map[code] = ach

    for code, title, desc, ctype, target, xp_reward, metric in CHALLENGES:
        db.add(
            Challenge(
                code=code,
                title=title,
                description=desc,
                challenge_type=ctype,
                target_count=target,
                xp_reward=xp_reward,
                metric_type=metric,
            )
        )

    # 4. Users
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    admin = User(
        name="Elena Vance",
        username="admin",
        email="admin@quizflow.ai",
        password_hash=hash_password("admin123"),
        avatar_emoji="🛡️",
        bio="Platform Administrator & Curriculum Director.",
        role="admin",
        xp=1250,
        level=compute_level(1250),
        streak_days=12,
        last_active_date=today_str,
    )
    educator = User(
        name="Prof. Marcus Sterling",
        username="msterling",
        email="educator@quizflow.ai",
        password_hash=hash_password("educator123"),
        avatar_emoji="🦉",
        bio="Computer Science & AI Educator designing adaptive assessments.",
        role="educator",
        xp=940,
        level=compute_level(940),
        streak_days=6,
        last_active_date=today_str,
    )
    alex = User(
        name="Alex Rivera",
        username="alex_rivera",
        email="alex@quizflow.ai",
        password_hash=hash_password("learner123"),
        avatar_emoji="🦊",
        bio="Full-stack engineer sharpening AI, algorithms, and system design.",
        role="learner",
        xp=420,
        level=compute_level(420),
        streak_days=4,
        last_active_date=today_str,
    )
    maya = User(
        name="Maya Lin",
        username="mayalin",
        email="maya@quizflow.ai",
        password_hash=hash_password("learner123"),
        avatar_emoji="🦋",
        bio="Data scientist exploring deep learning & quantitative methods.",
        role="learner",
        xp=680,
        level=compute_level(680),
        streak_days=7,
        last_active_date=today_str,
    )
    liam = User(
        name="Liam Patel",
        username="liamp",
        email="liam@quizflow.ai",
        password_hash=hash_password("learner123"),
        avatar_emoji="🦁",
        bio="Competitive programmer & math Olympiad enthusiast.",
        role="learner",
        xp=530,
        level=compute_level(530),
        streak_days=5,
        last_active_date=today_str,
    )
    db.add_all([admin, educator, alex, maya, liam])
    db.flush()

    for u, subs in [
        (admin, ["Artificial Intelligence", "Computer Science"]),
        (educator, ["Artificial Intelligence", "Programming"]),
        (alex, ["Artificial Intelligence", "Programming", "Mathematics"]),
        (maya, ["Artificial Intelligence", "Science"]),
        (liam, ["Mathematics", "Computer Science"]),
    ]:
        db.add(UserPreference(user_id=u.id, preferred_subjects=subs, theme="dark"))

    # Friendships for Alex
    db.add_all([
        Friendship(requester_id=alex.id, addressee_id=maya.id, status="accepted"),
        Friendship(requester_id=liam.id, addressee_id=alex.id, status="accepted"),
    ])

    # 5. Seed Quizzes covering all 8 question formats
    q1 = Quiz(
        creator_id=educator.id,
        category_id=cat_map["artificial-intelligence"].id,
        title="Transformers, Attention & Modern LLMs",
        description="Evaluate your mastery of self-attention, positional encoding, tokenization, and RAG architectures.",
        topic="Large Language Models",
        difficulty="intermediate",
        visibility="public",
        is_published=True,
        is_ai_generated=True,
        time_limit_minutes=12,
        play_count=142,
        avg_rating=4.8,
        rating_count=18,
    )
    db.add(q1)
    db.flush()

    q1_questions = [
        {
            "question_text": "What is the time complexity of standard scaled dot-product self-attention with respect to sequence length n?",
            "question_type": "mcq",
            "difficulty": "intermediate",
            "topic_tag": "Self-Attention",
            "explanation": "Each of the n tokens attends to all n tokens via QK^T, yielding O(n^2) time and memory complexity.",
            "options": [("O(n)", False), ("O(n log n)", False), ("O(n^2)", True), ("O(2^n)", False)],
        },
        {
            "question_text": "Which of the following are valid techniques used to mitigate hallucinations in LLM systems? (Select all that apply)",
            "question_type": "multiple_select",
            "difficulty": "intermediate",
            "topic_tag": "RAG & Grounding",
            "explanation": "Retrieval-Augmented Generation (RAG), grounded citations, and lower sampling temperature reduce hallucination rates.",
            "options": [
                ("Retrieval-Augmented Generation (RAG)", True),
                ("Increasing sampling temperature to 2.0", False),
                ("Source citation grounding", True),
                ("Removing system prompts", False),
            ],
        },
        {
            "question_text": "Positional encodings are required in Transformer encoders because self-attention is inherently permutation-equivariant.",
            "question_type": "true_false",
            "difficulty": "beginner",
            "topic_tag": "Transformer Architecture",
            "explanation": "Without positional encodings or RoPE, self-attention treats input tokens as an unordered set.",
            "options": [("True", True), ("False", False)],
        },
        {
            "question_text": "In the scaled dot-product attention formula softmax((QK^T) / sqrt(d_k))V, the scaling factor divides by the square root of ____.",
            "question_type": "fill_blank",
            "difficulty": "intermediate",
            "topic_tag": "Self-Attention",
            "explanation": "Dividing by sqrt(d_k) prevents large dot products from pushing softmax into regions with vanishingly small gradients.",
            "metadata_json": {"accepted_answers": ["d_k", "dk", "key dimension", "head dimension"]},
            "options": [],
        },
        {
            "question_text": "Match each LLM training/adaptation stage with its primary purpose.",
            "question_type": "matching",
            "difficulty": "advanced",
            "topic_tag": "LLM Training",
            "explanation": "Pre-training learns next-token distribution, SFT teaches instruction following, and RLHF/DPO aligns with human preferences.",
            "options": [
                ("Pre-training", True, "Next-token prediction on large corpora"),
                ("Supervised Fine-Tuning", True, "Instruction-response demonstration learning"),
                ("DPO / RLHF", True, "Preference alignment and safety tuning"),
            ],
        },
    ]

    for idx, qd in enumerate(q1_questions):
        ques = Question(
            quiz_id=q1.id,
            question_text=qd["question_text"],
            question_type=qd["question_type"],
            difficulty=qd["difficulty"],
            topic_tag=qd["topic_tag"],
            explanation=qd["explanation"],
            points=2.0 if qd["difficulty"] == "advanced" else 1.0,
            question_order=idx,
            metadata_json=qd.get("metadata_json", {}),
        )
        db.add(ques)
        db.flush()
        for oidx, opt in enumerate(qd["options"]):
            if len(opt) == 3:
                db.add(AnswerOption(question_id=ques.id, option_text=opt[0], is_correct=opt[1], match_pair_text=opt[2], option_order=oidx))
            else:
                db.add(AnswerOption(question_id=ques.id, option_text=opt[0], is_correct=opt[1], option_order=oidx))

    # Quiz 2: Python & Algorithms (includes Code-Based & Short Answer)
    q2 = Quiz(
        creator_id=educator.id,
        category_id=cat_map["programming"].id,
        title="Python Internals & Algorithmic Thinking",
        description="Test your intuition on Python generators, closures, time complexity, and output prediction.",
        topic="Python & Algorithms",
        difficulty="intermediate",
        visibility="public",
        is_published=True,
        is_ai_generated=False,
        time_limit_minutes=15,
        negative_marking=True,
        negative_mark_value=0.25,
        play_count=98,
        avg_rating=4.6,
        rating_count=12,
    )
    db.add(q2)
    db.flush()

    q2_items = [
        Question(
            quiz_id=q2.id,
            question_text="What is the exact output printed by the following Python snippet?",
            question_type="code_based",
            difficulty="intermediate",
            topic_tag="Python Scopes",
            code_language="python",
            code_snippet="funcs = [lambda x, i=i: x + i for i in range(3)]\nprint([f(10) for f in funcs])",
            explanation="Default argument i=i binds the loop variable eagerly at definition time, producing [10, 11, 12].",
            points=2.0,
            question_order=0,
        ),
        Question(
            quiz_id=q2.id,
            question_text="Briefly state the average-case lookup time complexity of a Python dict (hash table) using Big-O notation.",
            question_type="short_answer",
            difficulty="beginner",
            topic_tag="Hash Tables",
            explanation="Hash tables provide O(1) amortized average-case lookup.",
            points=1.0,
            question_order=1,
            metadata_json={"accepted_answers": ["o(1)", "constant", "o(1) amortized"]},
        ),
    ]
    # Clean creation for q2
    db.add(q2_items[0])
    db.flush()
    for oidx, (txt, corr) in enumerate([("[12, 12, 12]", False), ("[10, 11, 12]", True), ("[10, 10, 10]", False), ("TypeError", False)]):
        db.add(AnswerOption(question_id=q2_items[0].id, option_text=txt, is_correct=corr, option_order=oidx))

    db.add(q2_items[1])

    q2_q3 = Question(
        quiz_id=q2.id,
        question_text="Which Python standard library module provides `deque` for O(1) double-ended queue operations?",
        question_type="mcq",
        difficulty="beginner",
        topic_tag="Data Structures",
        explanation="`collections.deque` is implemented as a doubly-linked list of blocks with O(1) append/popleft.",
        points=1.0,
        question_order=2,
    )
    db.add(q2_q3)
    db.flush()
    for oidx, (txt, corr) in enumerate([("itertools", False), ("collections", True), ("functools", False), ("heapq", False)]):
        db.add(AnswerOption(question_id=q2_q3.id, option_text=txt, is_correct=corr, option_order=oidx))

    q2_q4 = Question(
        quiz_id=q2.id,
        question_text="In Python, a generator function uses the `yield` keyword and evaluates elements lazily on demand.",
        question_type="true_false",
        difficulty="beginner",
        topic_tag="Generators",
        explanation="Generators suspend state between `yield` expressions and produce values lazily.",
        points=1.0,
        question_order=3,
    )
    db.add(q2_q4)
    db.flush()
    for oidx, (txt, corr) in enumerate([("True", True), ("False", False)]):
        db.add(AnswerOption(question_id=q2_q4.id, option_text=txt, is_correct=corr, option_order=oidx))

    # Quiz 3: Science & Astrophysics (includes Image-Based SVG data-URI / media question!)
    q3 = Quiz(
        creator_id=educator.id,
        category_id=cat_map["science"].id,
        title="Quantum Mechanics & Orbital Physics",
        description="Explore wave-particle duality, Kepler's laws, and thermodynamic principles.",
        topic="Physics",
        difficulty="beginner",
        visibility="public",
        is_published=True,
        is_ai_generated=True,
        time_limit_minutes=10,
        play_count=76,
        avg_rating=4.9,
        rating_count=9,
    )
    db.add(q3)
    db.flush()

    svg_diagram = (
        "data:image/svg+xml;utf8,"
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 180' style='background:%230B1020'>"
        "<ellipse cx='210' cy='90' rx='150' ry='62' fill='none' stroke='%2322D3EE' stroke-width='2.5' stroke-dasharray='6 4'/>"
        "<circle cx='135' cy='90' r='18' fill='%23F59E0B'/>"
        "<text x='135' y='125' fill='%23E2E8F0' font-size='12' text-anchor='middle'>Star (Focus F1)</text>"
        "<circle cx='345' cy='62' r='9' fill='%238B5CF6'/>"
        "<text x='345' y='45' fill='%23E2E8F0' font-size='12' text-anchor='middle'>Planet</text>"
        "<text x='210' y='168' fill='%2394A3B8' font-size='11' text-anchor='middle'>Keplerian Elliptical Orbit</text>"
        "</svg>"
    )
    q3_questions = [
        Question(
            quiz_id=q3.id,
            question_text="Inspect the orbital diagram above. According to Kepler's Second Law, when the planet is closest to the star (perihelion), how does its orbital speed compare to aphelion?",
            question_type="image_based",
            difficulty="beginner",
            topic_tag="Orbital Mechanics",
            media_url=svg_diagram,
            explanation="By conservation of angular momentum (equal areas in equal times), a planet moves fastest at perihelion.",
            points=1.0,
            question_order=0,
        ),
        Question(
            quiz_id=q3.id,
            question_text="Which constant relates a photon's energy E to its frequency f in E = hf?",
            question_type="mcq",
            difficulty="beginner",
            topic_tag="Quantum Physics",
            explanation="Planck's constant h (~6.626e-34 J*s) relates photon energy to frequency.",
            points=1.0,
            question_order=1,
        ),
        Question(
            quiz_id=q3.id,
            question_text="The Second Law of Thermodynamics states that the total entropy of an isolated system never ____ over time.",
            question_type="fill_blank",
            difficulty="beginner",
            topic_tag="Thermodynamics",
            explanation="Entropy in an isolated system either increases or remains constant in reversible processes.",
            points=1.0,
            question_order=2,
            metadata_json={"accepted_answers": ["decreases", "declines", "shrinks"]},
        ),
    ]
    for qobj in q3_questions:
        db.add(qobj)
    db.flush()
    for oidx, (txt, corr) in enumerate([("It moves faster at perihelion", True), ("It moves slower at perihelion", False), ("Orbital speed is constant everywhere", False), ("It stops briefly at perihelion", False)]):
        db.add(AnswerOption(question_id=q3_questions[0].id, option_text=txt, is_correct=corr, option_order=oidx))
    for oidx, (txt, corr) in enumerate([("Boltzmann constant", False), ("Planck's constant", True), ("Avogadro's number", False), ("Gravitational constant", False)]):
        db.add(AnswerOption(question_id=q3_questions[1].id, option_text=txt, is_correct=corr, option_order=oidx))

    # Quiz 4: Mathematics (Calculus & Probability)
    q4 = Quiz(
        creator_id=educator.id,
        category_id=cat_map["mathematics"].id,
        title="Probability, Linear Algebra & Calculus",
        description="Core mathematical foundations for machine learning and quantitative reasoning.",
        topic="Applied Mathematics",
        difficulty="advanced",
        visibility="public",
        is_published=True,
        is_ai_generated=False,
        time_limit_minutes=15,
        play_count=61,
        avg_rating=4.7,
        rating_count=7,
    )
    db.add(q4)
    db.flush()
    q4_q1 = Question(
        quiz_id=q4.id,
        question_text="If A and B are independent events with P(A) = 0.5 and P(B) = 0.4, what is P(A and B)?",
        question_type="mcq",
        difficulty="beginner",
        topic_tag="Probability",
        explanation="For independent events, P(A and B) = P(A) * P(B) = 0.5 * 0.4 = 0.20.",
        points=1.0,
        question_order=0,
    )
    q4_q2 = Question(
        quiz_id=q4.id,
        question_text="The eigenvalues of a real symmetric matrix are always real numbers.",
        question_type="true_false",
        difficulty="intermediate",
        topic_tag="Linear Algebra",
        explanation="By the Spectral Theorem, every real symmetric matrix is orthogonally diagonalizable with real eigenvalues.",
        points=1.0,
        question_order=1,
    )
    q4_q3 = Question(
        quiz_id=q4.id,
        question_text="What is the derivative of f(x) = e^(3x) with respect to x?",
        question_type="mcq",
        difficulty="intermediate",
        topic_tag="Calculus",
        explanation="Using the chain rule, d/dx(e^(3x)) = 3e^(3x).",
        points=1.0,
        question_order=2,
    )
    db.add_all([q4_q1, q4_q2, q4_q3])
    db.flush()
    for oidx, (txt, corr) in enumerate([("0.90", False), ("0.20", True), ("0.10", False), ("0.45", False)]):
        db.add(AnswerOption(question_id=q4_q1.id, option_text=txt, is_correct=corr, option_order=oidx))
    for oidx, (txt, corr) in enumerate([("True", True), ("False", False)]):
        db.add(AnswerOption(question_id=q4_q2.id, option_text=txt, is_correct=corr, option_order=oidx))
    for oidx, (txt, corr) in enumerate([("e^(3x)", False), ("3e^(3x)", True), ("3xe^(3x-1)", False), ("e^(3x)/3", False)]):
        db.add(AnswerOption(question_id=q4_q3.id, option_text=txt, is_correct=corr, option_order=oidx))

    # Quiz 5: System Design & Cloud Architecture
    q5 = Quiz(
        creator_id=alex.id,
        category_id=cat_map["computer-science"].id,
        title="Distributed Systems & API Architecture",
        description="Caching, CAP theorem, rate limiting, and WebSocket scaling strategies.",
        topic="Distributed Systems",
        difficulty="intermediate",
        visibility="public",
        is_published=True,
        is_ai_generated=True,
        time_limit_minutes=10,
        play_count=54,
        avg_rating=4.5,
        rating_count=6,
    )
    db.add(q5)
    db.flush()
    q5_q1 = Question(
        quiz_id=q5.id,
        question_text="Which properties are part of the CAP theorem?",
        question_type="multiple_select",
        difficulty="intermediate",
        topic_tag="CAP Theorem",
        explanation="CAP stands for Consistency, Availability, and Partition Tolerance.",
        points=1.0,
        question_order=0,
    )
    q5_q2 = Question(
        quiz_id=q5.id,
        question_text="HTTP status code 429 indicates Too Many Requests (rate limiting).",
        question_type="true_false",
        difficulty="beginner",
        topic_tag="HTTP & REST",
        explanation="429 Too Many Requests is the standard status returned when a client exceeds rate limits.",
        points=1.0,
        question_order=1,
    )
    db.add_all([q5_q1, q5_q2])
    db.flush()
    for oidx, (txt, corr) in enumerate([("Consistency", True), ("Availability", True), ("Concurrency", False), ("Partition Tolerance", True)]):
        db.add(AnswerOption(question_id=q5_q1.id, option_text=txt, is_correct=corr, option_order=oidx))
    for oidx, (txt, corr) in enumerate([("True", True), ("False", False)]):
        db.add(AnswerOption(question_id=q5_q2.id, option_text=txt, is_correct=corr, option_order=oidx))

    # 6. Sample Attempts for Alex so Dashboard & Analytics are rich from day 1
    now = datetime.now(timezone.utc)
    sample_attempts = [
        (q1, 4.0, 6.0, 66.7, 3, 1, 0, 260, 95, now - timedelta(days=5)),
        (q3, 3.0, 3.0, 100.0, 3, 0, 0, 140, 120, now - timedelta(days=3)),
        (q4, 1.0, 3.0, 33.3, 1, 2, 0, 310, 45, now - timedelta(days=2)),
        (q2, 4.0, 5.0, 80.0, 3, 1, 0, 220, 110, now - timedelta(days=1)),
        (q1, 5.0, 6.0, 83.3, 4, 1, 0, 195, 115, now - timedelta(hours=6)),
    ]
    for quiz_obj, sc, msc, acc, corr, inc, unans, secs, xpe, dt in sample_attempts:
        att = QuizAttempt(
            user_id=alex.id,
            quiz_id=quiz_obj.id,
            score=sc,
            max_score=msc,
            accuracy=acc,
            correct_count=corr,
            incorrect_count=inc,
            unanswered_count=unans,
            time_taken_seconds=secs,
            xp_earned=xpe,
            status="completed",
            started_at=dt - timedelta(seconds=secs),
            completed_at=dt,
        )
        db.add(att)
        db.flush()
        # Add individual answer records for weak-topic / smart-revision analytics
        for q_item in quiz_obj.questions:
            is_c = corr > 0
            if not is_c or (quiz_obj.id == q4.id and q_item.topic_tag in ("Linear Algebra", "Calculus")):
                ans_ok = False
            else:
                ans_ok = True
            db.add(
                UserAnswer(
                    attempt_id=att.id,
                    question_id=q_item.id,
                    selected_answer_json={"seeded": True},
                    is_correct=ans_ok,
                    is_unanswered=False,
                    points_awarded=q_item.points if ans_ok else 0.0,
                    response_time_seconds=22.0,
                )
            )
            if not ans_ok and quiz_obj.id == q4.id:
                corr = max(0, corr - 1)

    # Achievements unlocked for Alex
    db.add_all([
        UserAchievement(user_id=alex.id, achievement_id=ach_map["first_quiz"].id, current_rank=1, progress_value=1),
        UserAchievement(user_id=alex.id, achievement_id=ach_map["perfect_score"].id, current_rank=1, progress_value=1),
        UserAchievement(user_id=alex.id, achievement_id=ach_map["ai_explorer"].id, current_rank=1, progress_value=1),
    ])

    # XP transactions
    db.add_all([
        XPTransaction(user_id=alex.id, xp_amount=95, activity_type="quiz_completion", reference_id=str(q1.id), description="Completed Transformers, Attention & Modern LLMs"),
        XPTransaction(user_id=alex.id, xp_amount=120, activity_type="quiz_completion", reference_id=str(q3.id), description="Perfect score in Quantum Mechanics & Orbital Physics"),
        XPTransaction(user_id=alex.id, xp_amount=110, activity_type="quiz_completion", reference_id=str(q2.id), description="Completed Python Internals & Algorithmic Thinking"),
        XPTransaction(user_id=alex.id, xp_amount=95, activity_type="achievement_unlock", reference_id="first_quiz", description="Unlocked achievement badges"),
    ])

    # Bookmark & Rating & Notification
    db.add(Bookmark(user_id=alex.id, question_id=q4_q2.id, note="Review Spectral Theorem proof before Friday."))
    db.add(QuizRating(quiz_id=q1.id, user_id=alex.id, rating=5, review_text="Super crisp questions on attention complexity and DPO!"))
    db.add_all([
        Notification(
            user_id=alex.id,
            notification_type="achievement",
            title="Badge Unlocked: Flawless Mastery",
            message="You achieved 100% accuracy in Quantum Mechanics & Orbital Physics!",
            link="/badges",
        ),
        Notification(
            user_id=alex.id,
            notification_type="challenge",
            title="Daily Sprint Available",
            message="Complete 1 quiz today with 60%+ accuracy to earn +75 XP.",
            link="/badges",
        ),
    ])

    db.commit()
