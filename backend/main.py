import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

load_dotenv(Path(__file__).resolve().parent / ".env")

import ai_agent
import auth
import models
import schemas
from database import Base, IS_SQLITE, SessionLocal, engine, get_db
from seed import seed_if_empty

Base.metadata.create_all(bind=engine)


def _run_sqlite_migrations():
    """Safely add new columns to existing local SQLite tables without losing data."""
    if not IS_SQLITE:
        return
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(todos)")).fetchall()}
        if "completed_at" not in cols:
            conn.execute(text("ALTER TABLE todos ADD COLUMN completed_at DATETIME"))
        if "deleted_at" not in cols:
            conn.execute(text("ALTER TABLE todos ADD COLUMN deleted_at DATETIME"))


_run_sqlite_migrations()

app = FastAPI(title="MONO — Personal Productivity OS", version="1.0.0")

_cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://mono.abhishek07.duckdns.org",
    "https://mono-os-three.vercel.app",
    "https://mono-os-abhishekgowtam102007-7827s-projects.vercel.app",
]
import os as _os
if _os.environ.get("VERCEL_URL"):
    _cors_origins.append(f"https://{_os.environ['VERCEL_URL']}")
if _os.environ.get("FRONTEND_ORIGIN"):
    _cors_origins.append(_os.environ["FRONTEND_ORIGIN"].rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def enforce_google_auth(request: Request, call_next):
    path = request.url.path
    if (
        request.method != "OPTIONS"
        and path.startswith("/api/")
        and path != "/api/health"
        and not path.startswith("/api/auth/")
    ):
        db = SessionLocal()
        try:
            user = auth.get_current_user_optional(request, db)
        finally:
            db.close()

        if not user:
            return JSONResponse(status_code=401, content={"detail": "Authentication required."})

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


# ==================== GOOGLE AUTH ====================
@app.get("/api/auth/me", response_model=schemas.AuthStatusOut)
def get_auth_status(request: Request, db: Session = Depends(get_db)):
    user = auth.get_current_user_optional(request, db)
    return schemas.AuthStatusOut(
        authenticated=bool(user),
        google_client_id=auth.get_google_client_id(),
        allowed_email=auth.ALLOWED_EMAIL if user else "",
        user=schemas.AuthUserOut(**user) if user else None,
    )


@app.post("/api/auth/google", response_model=schemas.AuthStatusOut)
def login_with_google(
    payload: schemas.GoogleLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    user = auth.verify_google_credential(payload.credential)
    auth.set_session_cookie(response, user, db)
    return schemas.AuthStatusOut(
        authenticated=True,
        google_client_id=auth.get_google_client_id(),
        allowed_email=auth.ALLOWED_EMAIL,
        user=schemas.AuthUserOut(**user),
    )


@app.post("/api/auth/logout")
def logout(response: Response):
    auth.clear_session_cookie(response)
    return {"ok": True}


def _sync_note_folders(db: Session):
    """Ensure every folder used by existing notes exists in note_folders (deduplicated)."""
    existing = {
        f.name.lower(): f.name for f in db.query(models.NoteFolder).all()
    }
    if not existing:
        db.add(models.NoteFolder(name="Inbox"))
        existing["inbox"] = "Inbox"
    for (fname,) in db.query(models.Note.folder).distinct().all():
        clean = (fname or "Inbox").strip() or "Inbox"
        if clean.lower() not in existing:
            db.add(models.NoteFolder(name=clean))
            existing[clean.lower()] = clean
    db.commit()


@app.on_event("startup")
def on_startup():
    db = SessionLocal()
    try:
        seed_if_empty(db)
        _sync_note_folders(db)
    finally:
        db.close()


def _goal_to_out(goal: models.Goal) -> schemas.GoalOut:
    try:
        raw = json.loads(goal.milestones_json or "[]")
        milestones = [schemas.Milestone(**m) for m in raw]
    except Exception:
        milestones = []
    return schemas.GoalOut(
        id=goal.id,
        title=goal.title,
        description=goal.description,
        category=goal.category,
        target_date=goal.target_date,
        status=goal.status,
        progress=goal.progress,
        milestones=milestones,
        created_at=goal.created_at,
    )


@app.get("/api/health")
def health():
    return {"status": "ok"}


# ==================== CALENDARS ====================
@app.get("/api/calendars", response_model=List[schemas.CalendarOut])
def list_calendars(db: Session = Depends(get_db)):
    return db.query(models.Calendar).order_by(models.Calendar.id.asc()).all()


@app.post("/api/calendars", response_model=schemas.CalendarOut, status_code=201)
def create_calendar(payload: schemas.CalendarCreate, db: Session = Depends(get_db)):
    cal = models.Calendar(**payload.model_dump())
    db.add(cal)
    db.commit()
    db.refresh(cal)
    return cal


@app.patch("/api/calendars/{calendar_id}", response_model=schemas.CalendarOut)
def update_calendar(
    calendar_id: int, payload: schemas.CalendarUpdate, db: Session = Depends(get_db)
):
    cal = db.query(models.Calendar).filter(models.Calendar.id == calendar_id).first()
    if not cal:
        raise HTTPException(status_code=404, detail="Calendar not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cal, k, v)
    db.commit()
    db.refresh(cal)
    return cal


@app.delete("/api/calendars/{calendar_id}", status_code=204)
def delete_calendar(calendar_id: int, db: Session = Depends(get_db)):
    cal = db.query(models.Calendar).filter(models.Calendar.id == calendar_id).first()
    if not cal:
        raise HTTPException(status_code=404, detail="Calendar not found")
    db.delete(cal)
    db.commit()


# ==================== EVENTS ====================
@app.get("/api/events", response_model=List[schemas.EventOut])
def list_events(
    calendar_id: Optional[int] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(models.CalendarEvent)
    if calendar_id is not None:
        q = q.filter(models.CalendarEvent.calendar_id == calendar_id)
    if start_date:
        q = q.filter(models.CalendarEvent.date >= start_date)
    if end_date:
        q = q.filter(models.CalendarEvent.date <= end_date)
    return q.order_by(
        models.CalendarEvent.date.asc(),
        models.CalendarEvent.all_day.desc(),
        models.CalendarEvent.start_time.asc(),
    ).all()


@app.post("/api/events", response_model=schemas.EventOut, status_code=201)
def create_event(payload: schemas.EventCreate, db: Session = Depends(get_db)):
    cal = db.query(models.Calendar).filter(models.Calendar.id == payload.calendar_id).first()
    if not cal:
        raise HTTPException(status_code=404, detail="Calendar not found")
    ev = models.CalendarEvent(**payload.model_dump())
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


@app.patch("/api/events/{event_id}", response_model=schemas.EventOut)
def update_event(
    event_id: int, payload: schemas.EventUpdate, db: Session = Depends(get_db)
):
    ev = db.query(models.CalendarEvent).filter(models.CalendarEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ev, k, v)
    db.commit()
    db.refresh(ev)
    return ev


@app.delete("/api/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    ev = db.query(models.CalendarEvent).filter(models.CalendarEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(ev)
    db.commit()


# ==================== TODOS ====================
@app.get("/api/todos", response_model=List[schemas.TodoOut])
def list_todos(db: Session = Depends(get_db)):
    return (
        db.query(models.Todo)
        .filter(models.Todo.deleted_at.is_(None))
        .order_by(models.Todo.completed.asc(), models.Todo.priority.asc(), models.Todo.id.desc())
        .all()
    )


@app.post("/api/todos", response_model=schemas.TodoOut, status_code=201)
def create_todo(payload: schemas.TodoCreate, db: Session = Depends(get_db)):
    todo = models.Todo(**payload.model_dump())
    if todo.completed:
        todo.completed_at = datetime.now(timezone.utc)
    db.add(todo)
    db.commit()
    db.refresh(todo)
    return todo


@app.patch("/api/todos/{todo_id}", response_model=schemas.TodoOut)
def update_todo(
    todo_id: int, payload: schemas.TodoUpdate, db: Session = Depends(get_db)
):
    todo = (
        db.query(models.Todo)
        .filter(models.Todo.id == todo_id, models.Todo.deleted_at.is_(None))
        .first()
    )
    if not todo:
        raise HTTPException(status_code=404, detail="Todo not found")
    updates = payload.model_dump(exclude_unset=True)
    if "completed" in updates:
        todo.completed_at = datetime.now(timezone.utc) if updates["completed"] else None
    for k, v in updates.items():
        setattr(todo, k, v)
    db.commit()
    db.refresh(todo)
    return todo


@app.delete("/api/todos/completed")
def delete_completed_todos(db: Session = Depends(get_db)):
    """Soft-delete all completed todos so they remain archived for future analytics."""
    now = datetime.now(timezone.utc)
    completed = (
        db.query(models.Todo)
        .filter(models.Todo.completed == True, models.Todo.deleted_at.is_(None))  # noqa: E712
        .all()
    )
    for t in completed:
        t.deleted_at = now
        if not t.completed_at:
            t.completed_at = now
    db.commit()
    return {"archived_count": len(completed)}


@app.delete("/api/todos/{todo_id}", status_code=204)
def delete_todo(todo_id: int, db: Session = Depends(get_db)):
    """Soft-delete todo so history is preserved for analytics."""
    todo = (
        db.query(models.Todo)
        .filter(models.Todo.id == todo_id, models.Todo.deleted_at.is_(None))
        .first()
    )
    if not todo:
        raise HTTPException(status_code=404, detail="Todo not found")
    todo.deleted_at = datetime.now(timezone.utc)
    db.commit()


@app.get("/api/analytics/todos", response_model=schemas.TodoAnalyticsOut)
def get_todo_analytics(db: Session = Depends(get_db)):
    all_todos = db.query(models.Todo).all()
    active_open = sum(1 for t in all_todos if t.deleted_at is None and not t.completed)
    active_completed = sum(1 for t in all_todos if t.deleted_at is None and t.completed)
    archived_completed = sum(1 for t in all_todos if t.deleted_at is not None and t.completed)
    archived_incomplete = sum(1 for t in all_todos if t.deleted_at is not None and not t.completed)
    return schemas.TodoAnalyticsOut(
        total_created=len(all_todos),
        active_open=active_open,
        active_completed=active_completed,
        archived_completed=archived_completed,
        archived_incomplete=archived_incomplete,
        total_completed_ever=active_completed + archived_completed,
    )


# ==================== GOALS ====================
@app.get("/api/goals", response_model=List[schemas.GoalOut])
def list_goals(db: Session = Depends(get_db)):
    goals = db.query(models.Goal).order_by(models.Goal.id.desc()).all()
    return [_goal_to_out(g) for g in goals]


@app.post("/api/goals", response_model=schemas.GoalOut, status_code=201)
def create_goal(payload: schemas.GoalCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    milestones = data.pop("milestones", [])
    goal = models.Goal(**data, milestones_json=json.dumps(milestones))
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_to_out(goal)


@app.patch("/api/goals/{goal_id}", response_model=schemas.GoalOut)
def update_goal(
    goal_id: int, payload: schemas.GoalUpdate, db: Session = Depends(get_db)
):
    goal = db.query(models.Goal).filter(models.Goal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    data = payload.model_dump(exclude_unset=True)
    if "milestones" in data:
        milestones = data.pop("milestones")
        goal.milestones_json = json.dumps(milestones)
    for k, v in data.items():
        setattr(goal, k, v)
    db.commit()
    db.refresh(goal)
    return _goal_to_out(goal)


@app.delete("/api/goals/{goal_id}", status_code=204)
def delete_goal(goal_id: int, db: Session = Depends(get_db)):
    goal = db.query(models.Goal).filter(models.Goal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    db.delete(goal)
    db.commit()


# ==================== HABITS & DAILY TRACKER ====================
@app.get("/api/habits", response_model=List[schemas.HabitOut])
def list_habits(include_archived: bool = Query(default=False), db: Session = Depends(get_db)):
    q = db.query(models.Habit)
    if not include_archived:
        q = q.filter(models.Habit.archived == False)  # noqa: E712
    return q.order_by(models.Habit.archived.asc(), models.Habit.id.asc()).all()


@app.post("/api/habits", response_model=schemas.HabitOut, status_code=201)
def create_habit(payload: schemas.HabitCreate, db: Session = Depends(get_db)):
    habit = models.Habit(**payload.model_dump())
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return habit


@app.patch("/api/habits/{habit_id}", response_model=schemas.HabitOut)
def update_habit(
    habit_id: int, payload: schemas.HabitUpdate, db: Session = Depends(get_db)
):
    habit = db.query(models.Habit).filter(models.Habit.id == habit_id).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(habit, k, v)
    db.commit()
    db.refresh(habit)
    return habit


@app.delete("/api/habits/{habit_id}", status_code=204)
def delete_habit(habit_id: int, db: Session = Depends(get_db)):
    habit = db.query(models.Habit).filter(models.Habit.id == habit_id).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found")
    db.delete(habit)
    db.commit()


@app.get("/api/habit-logs", response_model=List[schemas.HabitLogOut])
def list_habit_logs(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(models.HabitLog)
    if start_date:
        q = q.filter(models.HabitLog.date >= start_date)
    if end_date:
        q = q.filter(models.HabitLog.date <= end_date)
    return q.all()


@app.post("/api/habit-logs/toggle", response_model=schemas.HabitLogOut)
def toggle_habit_log(payload: schemas.HabitToggle, db: Session = Depends(get_db)):
    existing = (
        db.query(models.HabitLog)
        .filter(
            models.HabitLog.habit_id == payload.habit_id,
            models.HabitLog.date == payload.date,
        )
        .first()
    )
    if existing:
        existing.completed = payload.completed
        db.commit()
        db.refresh(existing)
        return existing
    log = models.HabitLog(
        habit_id=payload.habit_id, date=payload.date, completed=payload.completed
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


@app.get("/api/daily-logs", response_model=List[schemas.DailyLogOut])
def list_daily_logs(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(models.DailyLog)
    if start_date:
        q = q.filter(models.DailyLog.date >= start_date)
    if end_date:
        q = q.filter(models.DailyLog.date <= end_date)
    return q.order_by(models.DailyLog.date.desc()).all()


@app.put("/api/daily-logs/{log_date}", response_model=schemas.DailyLogOut)
def upsert_daily_log(
    log_date: str, payload: schemas.DailyLogUpsert, db: Session = Depends(get_db)
):
    log = db.query(models.DailyLog).filter(models.DailyLog.date == log_date).first()
    if not log:
        log = models.DailyLog(date=log_date)
        db.add(log)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(log, k, v)
    db.commit()
    db.refresh(log)
    return log


def _plant_for_minutes(minutes: int) -> str:
    if minutes <= 15:
        return "sprout"
    if minutes <= 30:
        return "pine"
    if minutes <= 55:
        return "bonsai"
    if minutes <= 75:
        return "cypress"
    return "oak"


@app.get("/api/focus/sessions", response_model=List[schemas.FocusSessionOut])
def list_focus_sessions(db: Session = Depends(get_db)):
    return (
        db.query(models.FocusSession)
        .order_by(models.FocusSession.completed_at.desc())
        .all()
    )


@app.post("/api/focus/log", response_model=schemas.FocusSessionOut)
def log_focus_session(payload: schemas.FocusSessionLog, db: Session = Depends(get_db)):
    minutes = max(1, min(90, payload.minutes))
    plant = payload.plant_type or _plant_for_minutes(minutes)
    session = models.FocusSession(
        date=payload.date,
        duration_minutes=minutes,
        plant_type=plant,
        label=payload.label.strip(),
    )
    db.add(session)

    log = db.query(models.DailyLog).filter(models.DailyLog.date == payload.date).first()
    if not log:
        log = models.DailyLog(date=payload.date, focus_minutes=0)
        db.add(log)
    log.focus_minutes = (log.focus_minutes or 0) + minutes
    db.commit()
    db.refresh(session)
    return session


# ==================== NOTE FOLDERS & NOTES (OBSIDIAN-STYLE) ====================
@app.get("/api/note-folders", response_model=List[schemas.NoteFolderOut])
def list_note_folders(db: Session = Depends(get_db)):
    _sync_note_folders(db)
    return db.query(models.NoteFolder).order_by(models.NoteFolder.name.asc()).all()


@app.post("/api/note-folders", response_model=schemas.NoteFolderOut, status_code=201)
def create_note_folder(payload: schemas.NoteFolderCreate, db: Session = Depends(get_db)):
    clean = payload.name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Folder name cannot be empty.")
    dup = (
        db.query(models.NoteFolder)
        .filter(models.NoteFolder.name.ilike(clean))
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail=f"Folder '{dup.name}' already exists.")
    folder = models.NoteFolder(name=clean)
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


@app.patch("/api/note-folders/{folder_id}", response_model=schemas.NoteFolderOut)
def rename_note_folder(
    folder_id: int, payload: schemas.NoteFolderUpdate, db: Session = Depends(get_db)
):
    folder = db.query(models.NoteFolder).filter(models.NoteFolder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found.")
    clean = payload.name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Folder name cannot be empty.")
    dup = (
        db.query(models.NoteFolder)
        .filter(models.NoteFolder.name.ilike(clean), models.NoteFolder.id != folder_id)
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail=f"Folder '{dup.name}' already exists.")
    old_name = folder.name
    folder.name = clean
    db.query(models.Note).filter(models.Note.folder == old_name).update(
        {models.Note.folder: clean}
    )
    db.commit()
    db.refresh(folder)
    return folder


@app.delete("/api/note-folders/{folder_id}", status_code=204)
def delete_note_folder(folder_id: int, db: Session = Depends(get_db)):
    folder = db.query(models.NoteFolder).filter(models.NoteFolder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found.")
    db.query(models.Note).filter(models.Note.folder == folder.name).delete()
    db.delete(folder)
    db.commit()


def _ensure_unique_note_title(
    db: Session, folder: str, title: str, exclude_id: Optional[int] = None
) -> str:
    clean = title.strip() or "Untitled Note"
    q = db.query(models.Note).filter(
        models.Note.folder == folder,
        models.Note.title.ilike(clean),
    )
    if exclude_id is not None:
        q = q.filter(models.Note.id != exclude_id)
    if q.first():
        raise HTTPException(
            status_code=409,
            detail=f"A note named '{clean}' already exists in '{folder}'.",
        )
    return clean


@app.get("/api/notes", response_model=List[schemas.NoteOut])
def list_notes(db: Session = Depends(get_db)):
    return (
        db.query(models.Note)
        .order_by(models.Note.pinned.desc(), models.Note.title.asc())
        .all()
    )


@app.post("/api/notes", response_model=schemas.NoteOut, status_code=201)
def create_note(payload: schemas.NoteCreate, db: Session = Depends(get_db)):
    folder_name = payload.folder.strip() or "Inbox"
    # Ensure folder exists
    existing_folder = (
        db.query(models.NoteFolder)
        .filter(models.NoteFolder.name.ilike(folder_name))
        .first()
    )
    if existing_folder:
        folder_name = existing_folder.name
    else:
        db.add(models.NoteFolder(name=folder_name))

    # Deduplicate auto-generated default titles like "Untitled Note" -> "Untitled Note 2"
    base_title = payload.title.strip() or "Untitled Note"
    candidate = base_title
    suffix = 2
    while (
        db.query(models.Note)
        .filter(models.Note.folder == folder_name, models.Note.title.ilike(candidate))
        .first()
    ):
        candidate = f"{base_title} {suffix}"
        suffix += 1

    now = datetime.now(timezone.utc)
    note = models.Note(
        title=candidate,
        content=payload.content,
        folder=folder_name,
        tags=payload.tags,
        pinned=payload.pinned,
        created_at=now,
        updated_at=now,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@app.patch("/api/notes/{note_id}", response_model=schemas.NoteOut)
def update_note(
    note_id: int, payload: schemas.NoteUpdate, db: Session = Depends(get_db)
):
    note = db.query(models.Note).filter(models.Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    updates = payload.model_dump(exclude_unset=True)
    target_folder = (
        updates["folder"].strip() or "Inbox"
        if "folder" in updates and updates["folder"] is not None
        else note.folder
    )
    if "folder" in updates:
        existing_folder = (
            db.query(models.NoteFolder)
            .filter(models.NoteFolder.name.ilike(target_folder))
            .first()
        )
        if existing_folder:
            target_folder = existing_folder.name
        else:
            db.add(models.NoteFolder(name=target_folder))
        updates["folder"] = target_folder

    target_title = (
        updates["title"].strip() or "Untitled Note"
        if "title" in updates and updates["title"] is not None
        else note.title
    )
    if "title" in updates or "folder" in updates:
        updates["title"] = _ensure_unique_note_title(
            db, target_folder, target_title, exclude_id=note_id
        )

    for k, v in updates.items():
        setattr(note, k, v)
    note.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(note)
    return note


@app.delete("/api/notes/{note_id}", status_code=204)
def delete_note(note_id: int, db: Session = Depends(get_db)):
    note = db.query(models.Note).filter(models.Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    db.delete(note)
    db.commit()


# ==================== SCRATCHPAD ====================
@app.get("/api/scratchpad", response_model=schemas.ScratchpadOut)
def get_scratchpad(db: Session = Depends(get_db)):
    pad = db.query(models.Scratchpad).filter(models.Scratchpad.id == 1).first()
    if not pad:
        pad = models.Scratchpad(id=1, content="")
        db.add(pad)
        db.commit()
        db.refresh(pad)
    return pad


@app.put("/api/scratchpad", response_model=schemas.ScratchpadOut)
def update_scratchpad(payload: schemas.ScratchpadUpdate, db: Session = Depends(get_db)):
    pad = db.query(models.Scratchpad).filter(models.Scratchpad.id == 1).first()
    if not pad:
        pad = models.Scratchpad(id=1, content=payload.content)
        db.add(pad)
    else:
        pad.content = payload.content
        pad.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(pad)
    return pad


# ==================== EXPORT BACKUP ====================
@app.get("/api/export")
def export_all(db: Session = Depends(get_db)):
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "calendars": [
            schemas.CalendarOut.model_validate(c).model_dump(mode="json")
            for c in db.query(models.Calendar).all()
        ],
        "events": [
            schemas.EventOut.model_validate(e).model_dump(mode="json")
            for e in db.query(models.CalendarEvent).all()
        ],
        "todos": [
            schemas.TodoOut.model_validate(t).model_dump(mode="json")
            for t in db.query(models.Todo).all()
        ],
        "goals": [
            _goal_to_out(g).model_dump(mode="json")
            for g in db.query(models.Goal).all()
        ],
        "habits": [
            schemas.HabitOut.model_validate(h).model_dump(mode="json")
            for h in db.query(models.Habit).all()
        ],
        "habit_logs": [
            schemas.HabitLogOut.model_validate(hl).model_dump(mode="json")
            for hl in db.query(models.HabitLog).all()
        ],
        "daily_logs": [
            schemas.DailyLogOut.model_validate(dl).model_dump(mode="json")
            for dl in db.query(models.DailyLog).all()
        ],
        "notes": [
            schemas.NoteOut.model_validate(n).model_dump(mode="json")
            for n in db.query(models.Note).all()
        ],
    }


# ==================== AI SETTINGS & CHAT ====================
@app.get("/api/settings/ai", response_model=schemas.AISettingsOut)
def get_ai_settings(db: Session = Depends(get_db)):
    api_key, key_source, model = ai_agent.get_ai_config(db)
    return schemas.AISettingsOut(
        has_api_key=bool(api_key),
        key_source=key_source,
        model=model,
        available_models=ai_agent.AVAILABLE_MODELS,
    )


@app.put("/api/settings/ai", response_model=schemas.AISettingsOut)
def update_ai_settings(payload: schemas.AISettingsUpdate, db: Session = Depends(get_db)):
    if payload.api_key is not None:
        row = (
            db.query(models.AppSetting)
            .filter(models.AppSetting.key == "gemini_api_key")
            .first()
        )
        if not row:
            row = models.AppSetting(key="gemini_api_key", value=payload.api_key.strip())
            db.add(row)
        else:
            row.value = payload.api_key.strip()
            row.updated_at = datetime.now(timezone.utc)

    if payload.model is not None and payload.model.strip():
        row = (
            db.query(models.AppSetting)
            .filter(models.AppSetting.key == "gemini_model")
            .first()
        )
        if not row:
            row = models.AppSetting(key="gemini_model", value=payload.model.strip())
            db.add(row)
        else:
            row.value = payload.model.strip()
            row.updated_at = datetime.now(timezone.utc)

    db.commit()
    api_key, key_source, model = ai_agent.get_ai_config(db)
    return schemas.AISettingsOut(
        has_api_key=bool(api_key),
        key_source=key_source,
        model=model,
        available_models=ai_agent.AVAILABLE_MODELS,
    )


@app.post("/api/chat", response_model=schemas.ChatResponse)
def chat_with_ai(payload: schemas.ChatRequest, db: Session = Depends(get_db)):
    try:
        result = ai_agent.run_chat_turn(
            db=db,
            message=payload.message,
            previous_interaction_id=payload.previous_interaction_id,
            history=[h.model_dump() for h in payload.history],
        )
        return schemas.ChatResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"AI request failed: {exc}")


@app.post("/api/chat/transcribe", response_model=schemas.TranscribeResponse)
def transcribe_voice(payload: schemas.TranscribeRequest, db: Session = Depends(get_db)):
    if len(payload.audio_base64) > 5_500_000:
        raise HTTPException(status_code=413, detail="Audio clip too long (max ~4 MB).")
    try:
        result = ai_agent.transcribe_audio(
            db=db,
            audio_base64=payload.audio_base64,
            mime_type=payload.mime_type,
        )
        return schemas.TranscribeResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Voice transcription failed: {exc}")


# ==================== STATIC FRONTEND (VERCEL / PRODUCTION) ====================
_PUBLIC_DIR = Path(__file__).resolve().parent / "static"
if _PUBLIC_DIR.is_dir():
    _ASSETS_DIR = _PUBLIC_DIR / "assets"
    if _ASSETS_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="assets")

    _INDEX_FILE = _PUBLIC_DIR / "index.html"
    _INDEX_HTML = _INDEX_FILE.read_text(encoding="utf-8") if _INDEX_FILE.is_file() else ""
    _INDEX_ETAG = f'"{hashlib.sha256(_INDEX_HTML.encode("utf-8")).hexdigest()[:16]}"'

    def _index_response() -> HTMLResponse:
        return HTMLResponse(
            content=_INDEX_HTML,
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate",
                "ETag": _INDEX_ETAG,
            },
        )

    @app.get("/")
    def serve_root():
        return _index_response()

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = _PUBLIC_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return _index_response()
