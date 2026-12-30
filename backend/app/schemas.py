from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    username: Optional[str] = Field(default=None, min_length=3, max_length=60)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(default="learner")
    preferred_subjects: List[str] = Field(default_factory=list)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=2, max_length=160)  # email or username
    password: str = Field(min_length=1, max_length=128)


class SocialAuthRequest(BaseModel):
    provider: str = "google"
    email: str
    name: str


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=6, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    bio: Optional[str] = None
    avatar_emoji: Optional[str] = None
    profile_image: Optional[str] = None
    preferred_subjects: Optional[List[str]] = None
    preferred_difficulty: Optional[str] = None
    theme: Optional[str] = None
    reminder_frequency: Optional[str] = None
    notification_preferences: Optional[Dict[str, Any]] = None
    ai_provider_override: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=128)


class OptionInput(BaseModel):
    option_text: str
    is_correct: bool = False
    match_pair_text: Optional[str] = None


class QuestionInput(BaseModel):
    question_text: str
    question_type: str = "mcq"
    difficulty: str = "intermediate"
    explanation: Optional[str] = ""
    points: float = 1.0
    media_url: Optional[str] = None
    code_snippet: Optional[str] = None
    code_language: Optional[str] = None
    topic_tag: Optional[str] = None
    metadata_json: Dict[str, Any] = Field(default_factory=dict)
    options: List[OptionInput] = Field(default_factory=list)


class QuizCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = ""
    category_id: Optional[int] = None
    topic: str = "General"
    difficulty: str = "intermediate"
    visibility: str = "public"
    is_published: bool = True
    is_ai_generated: bool = False
    source_document_id: Optional[int] = None
    time_limit_minutes: int = 15
    per_question_seconds: Optional[int] = None
    randomize_questions: bool = False
    randomize_options: bool = False
    negative_marking: bool = False
    negative_mark_value: float = 0.25
    allow_review: bool = True
    pass_percentage: float = 60.0
    questions: List[QuestionInput] = Field(default_factory=list)


class QuizSubmitAnswer(BaseModel):
    question_id: int
    answer: Any = None
    response_time_seconds: float = 10.0


class QuizSubmitRequest(BaseModel):
    answers: List[QuizSubmitAnswer]
    time_taken_seconds: int = 0


class QuizRatingRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    review_text: Optional[str] = ""


class ContentReportRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=120)
    details: Optional[str] = ""


class AIGenerateRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    difficulty: str = "intermediate"
    question_count: int = Field(default=5, ge=1, le=30)
    question_types: List[str] = Field(default_factory=lambda: ["mcq", "true_false", "multiple_select", "fill_blank"])
    language: str = "English"
    time_limit_minutes: int = 15
    include_explanations: bool = True
    document_id: Optional[int] = None


class RegenerateQuestionRequest(BaseModel):
    topic: str
    difficulty: str = "intermediate"
    question_type: str = "mcq"
    document_id: Optional[int] = None


class AITutorRequest(BaseModel):
    question_id: Optional[int] = None
    question_text: str
    explanation: str = ""
    user_message: str = "Explain this concept clearly"
    level: str = "intermediate"  # beginner, intermediate, advanced
    mode: str = "explain"  # explain, example, revision
    quiz_id: Optional[int] = None


class BookmarkRequest(BaseModel):
    question_id: int
    note: Optional[str] = ""


class MultiplayerCreateRequest(BaseModel):
    quiz_id: int
    title: Optional[str] = None
    max_players: int = Field(default=15, ge=2, le=50)
    is_private: bool = False
    seconds_per_question: int = Field(default=25, ge=10, le=120)


class MultiplayerJoinRequest(BaseModel):
    display_name: Optional[str] = None
    avatar_emoji: Optional[str] = None


class CategoryInput(BaseModel):
    name: str
    description: Optional[str] = ""
    icon: str = "BookOpen"
    color: str = "#8B5CF6"


class AchievementInput(BaseModel):
    code: str
    title: str
    description: str
    category: str = "milestone"
    icon: str = "Trophy"
    xp_reward: int = 100
    max_rank: int = 1


class SettingUpdateInput(BaseModel):
    value_json: Any
    description: Optional[str] = None
