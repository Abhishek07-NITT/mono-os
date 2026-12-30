from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# --- Calendars ---
class CalendarBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    style: str = Field(default="solid")  # solid | striped | outline | muted
    visible: bool = True


class CalendarCreate(CalendarBase):
    pass


class CalendarUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    style: Optional[str] = None
    visible: Optional[bool] = None


class CalendarOut(CalendarBase):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Calendar Events ---
class EventBase(BaseModel):
    calendar_id: int
    title: str = Field(..., min_length=1, max_length=200)
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    all_day: bool = False
    notes: str = ""


class EventCreate(EventBase):
    pass


class EventUpdate(BaseModel):
    calendar_id: Optional[int] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    all_day: Optional[bool] = None
    notes: Optional[str] = None


class EventOut(EventBase):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Todos ---
class TodoBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    completed: bool = False
    priority: str = "p2"  # p1 | p2 | p3
    due_date: Optional[str] = None
    tag: str = ""
    notes: str = ""


class TodoCreate(TodoBase):
    pass


class TodoUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    completed: Optional[bool] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
    tag: Optional[str] = None
    notes: Optional[str] = None


class TodoOut(TodoBase):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Goals ---
class Milestone(BaseModel):
    id: str
    title: str
    done: bool = False


class GoalBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    category: str = "Personal"
    target_date: Optional[str] = None
    status: str = "active"  # active | completed | paused
    progress: int = Field(default=0, ge=0, le=100)
    milestones: List[Milestone] = Field(default_factory=list)


class GoalCreate(GoalBase):
    pass


class GoalUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = None
    target_date: Optional[str] = None
    status: Optional[str] = None
    progress: Optional[int] = Field(default=None, ge=0, le=100)
    milestones: Optional[List[Milestone]] = None


class GoalOut(GoalBase):
    id: int
    created_at: datetime


# --- Habits & Daily Tracker ---
class HabitCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    description: str = ""


class HabitUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    description: Optional[str] = None
    archived: Optional[bool] = None


class HabitOut(BaseModel):
    id: int
    name: str
    description: str
    archived: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class HabitToggle(BaseModel):
    habit_id: int
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    completed: bool


class HabitLogOut(BaseModel):
    id: int
    habit_id: int
    date: str
    completed: bool

    model_config = {"from_attributes": True}


class DailyLogUpsert(BaseModel):
    mood: Optional[int] = Field(default=None, ge=1, le=5)
    energy: Optional[int] = Field(default=None, ge=1, le=5)
    focus_minutes: Optional[int] = Field(default=None, ge=0)
    highlight: Optional[str] = None
    reflection: Optional[str] = None


class DailyLogOut(BaseModel):
    date: str
    mood: Optional[int] = None
    energy: Optional[int] = None
    focus_minutes: int = 0
    highlight: str = ""
    reflection: str = ""

    model_config = {"from_attributes": True}


class FocusSessionLog(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    minutes: int = Field(..., ge=1, le=90)
    plant_type: Optional[str] = None
    label: str = ""


class FocusSessionOut(BaseModel):
    id: int
    date: str
    duration_minutes: int
    plant_type: str
    label: str
    completed_at: datetime

    model_config = {"from_attributes": True}


class TodoAnalyticsOut(BaseModel):
    total_created: int
    active_open: int
    active_completed: int
    archived_completed: int
    archived_incomplete: int
    total_completed_ever: int


# --- Notes & Folders (Obsidian-style) ---
class NoteFolderCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)


class NoteFolderUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)


class NoteFolderOut(BaseModel):
    id: int
    name: str
    created_at: datetime

    model_config = {"from_attributes": True}


class NoteCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=240)
    content: str = ""
    folder: str = "Inbox"
    tags: str = ""
    pinned: bool = False


class NoteUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    content: Optional[str] = None
    folder: Optional[str] = None
    tags: Optional[str] = None
    pinned: Optional[bool] = None


class NoteOut(BaseModel):
    id: int
    title: str
    content: str
    folder: str
    tags: str
    pinned: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# --- Scratchpad ---
class ScratchpadUpdate(BaseModel):
    content: str


class ScratchpadOut(BaseModel):
    content: str
    updated_at: datetime

    model_config = {"from_attributes": True}


# --- AI Chat & Settings ---
class AISettingsOut(BaseModel):
    has_api_key: bool
    key_source: str  # "env" | "saved" | "none"
    model: str
    available_models: List[str]


class AISettingsUpdate(BaseModel):
    api_key: Optional[str] = None
    model: Optional[str] = None


class ChatHistoryItem(BaseModel):
    role: str  # "user" | "assistant"
    text: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    previous_interaction_id: Optional[str] = None
    history: List[ChatHistoryItem] = Field(default_factory=list)


class ExecutedAction(BaseModel):
    tool: str
    summary: str
    ok: bool = True


class ChatResponse(BaseModel):
    reply: str
    interaction_id: Optional[str] = None
    actions: List[ExecutedAction] = Field(default_factory=list)
    model: str
    api_calls: int = 1
    total_tokens: Optional[int] = None


class TranscribeRequest(BaseModel):
    audio_base64: str = Field(..., min_length=10)
    mime_type: str = Field(default="audio/webm", max_length=64)


class TranscribeResponse(BaseModel):
    text: str
    model: str = "gemini-transcribe-1"


# --- Google Auth ---
class GoogleLoginRequest(BaseModel):
    credential: str = Field(..., min_length=10)


class AuthUserOut(BaseModel):
    email: str
    name: str
    picture: str = ""


class AuthStatusOut(BaseModel):
    authenticated: bool
    google_client_id: str
    allowed_email: str
    user: Optional[AuthUserOut] = None
