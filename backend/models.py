from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Calendar(Base):
    __tablename__ = "calendars"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    style = Column(String(32), default="solid", nullable=False)  # solid | striped | outline | muted
    visible = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    events = relationship(
        "CalendarEvent", back_populates="calendar", cascade="all, delete-orphan"
    )


class CalendarEvent(Base):
    __tablename__ = "calendar_events"

    id = Column(Integer, primary_key=True, index=True)
    calendar_id = Column(Integer, ForeignKey("calendars.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(200), nullable=False)
    date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    start_time = Column(String(5), nullable=True)  # HH:MM
    end_time = Column(String(5), nullable=True)  # HH:MM
    all_day = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    calendar = relationship("Calendar", back_populates="events")


class Todo(Base):
    __tablename__ = "todos"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(300), nullable=False)
    completed = Column(Boolean, default=False, nullable=False)
    priority = Column(String(8), default="p2", nullable=False)  # p1 | p2 | p3
    due_date = Column(String(10), nullable=True, index=True)  # YYYY-MM-DD
    tag = Column(String(64), default="", nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    deleted_at = Column(DateTime, nullable=True, index=True)


class Goal(Base):
    __tablename__ = "goals"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="", nullable=False)
    category = Column(String(64), default="Personal", nullable=False)
    target_date = Column(String(10), nullable=True)  # YYYY-MM-DD
    status = Column(String(24), default="active", nullable=False)  # active | completed | paused
    progress = Column(Integer, default=0, nullable=False)  # 0-100
    milestones_json = Column(Text, default="[]", nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Habit(Base):
    __tablename__ = "habits"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    description = Column(String(300), default="", nullable=False)
    archived = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    logs = relationship("HabitLog", back_populates="habit", cascade="all, delete-orphan")


class HabitLog(Base):
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "date", name="uq_habit_date"),)

    id = Column(Integer, primary_key=True, index=True)
    habit_id = Column(Integer, ForeignKey("habits.id", ondelete="CASCADE"), nullable=False)
    date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    completed = Column(Boolean, default=True, nullable=False)

    habit = relationship("Habit", back_populates="logs")


class DailyLog(Base):
    __tablename__ = "daily_logs"

    date = Column(String(10), primary_key=True, index=True)  # YYYY-MM-DD
    mood = Column(Integer, nullable=True)  # 1-5
    energy = Column(Integer, nullable=True)  # 1-5
    focus_minutes = Column(Integer, default=0, nullable=False)
    highlight = Column(String(300), default="", nullable=False)
    reflection = Column(Text, default="", nullable=False)


class NoteFolder(Base):
    __tablename__ = "note_folders"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), nullable=False, unique=True, index=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(240), nullable=False)
    content = Column(Text, default="", nullable=False)
    folder = Column(String(80), default="Inbox", nullable=False)
    tags = Column(String(240), default="", nullable=False)
    pinned = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class Scratchpad(Base):
    __tablename__ = "scratchpad"

    id = Column(Integer, primary_key=True)
    content = Column(Text, default="", nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(64), primary_key=True)
    value = Column(Text, default="", nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class FocusSession(Base):
    __tablename__ = "focus_sessions"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    duration_minutes = Column(Integer, nullable=False)  # 1..90
    plant_type = Column(String(32), nullable=False)  # sprout | pine | bonsai | cypress | oak
    label = Column(String(160), default="", nullable=False)
    completed_at = Column(DateTime, default=utcnow, nullable=False)
