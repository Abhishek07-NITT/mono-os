import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

import models

DEFAULT_MODEL = "gemini-3.5-flash-lite"
AVAILABLE_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-helium",
    "gemini-4-hydrogen",
    "gemma-4-31b-it",
    "gemma-4-26b-a4b-it",
]

# Adaptive Multi-Call Plan Mode JSON schema (1 call for normal tasks, 2-3 calls when deeper data or self-correction is needed)
PLAN_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {
        "reply": {
            "type": "string",
            "description": "Concise response to the user in dd/mm/yyyy date format summarizing what was done or answering their question. Leave empty if requesting fetch_data first.",
        },
        "fetch_data": {
            "type": "array",
            "description": "Optional read-only data requests to load full details (e.g. full note content, all events across years, archived todos, full daily logs) BEFORE executing actions or answering. Leave empty [] if the snapshot already has everything needed.",
            "items": {
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                    "args_json": {"type": "string"},
                },
                "required": ["query", "args_json"],
            },
        },
        "actions": {
            "type": "array",
            "description": "Ordered list of workspace write actions to execute immediately. Leave empty [] when requesting fetch_data or answering a read-only question.",
            "items": {
                "type": "object",
                "properties": {
                    "tool": {"type": "string"},
                    "args_json": {
                        "type": "string",
                        "description": "Valid JSON object string of arguments for this tool.",
                    },
                },
                "required": ["tool", "args_json"],
            },
        },
    },
    "required": ["reply", "fetch_data", "actions"],
}

FETCH_DATA_CATALOG_PROMPT = """Available `fetch_data` read queries (use when you need full data not in the compact snapshot; returns data in a second call before acting):
- note_content: {"note_id"?: int, "title"?: str} -> full Markdown content of a note
- all_events: {"start_date"?: "YYYY-MM-DD", "end_date"?: "YYYY-MM-DD", "calendar_name"?: str} -> all calendar events across any years
- all_todos: {"include_archived"?: bool} -> complete list of all todos including soft-deleted/archived history
- all_daily_logs: {"start_date"?: "YYYY-MM-DD", "end_date"?: "YYYY-MM-DD"} -> all daily mood/energy/focus/reflection logs
- all_focus_sessions: {"start_date"?: "YYYY-MM-DD", "end_date"?: "YYYY-MM-DD"} -> all Focus Forest planted trees & durations
- full_scratchpad: {} -> full untruncated scratchpad text
"""

TOOL_CATALOG_PROMPT = """Available actions (pass arguments as a JSON object string in `args_json`; dates in args MUST be YYYY-MM-DD):
- create_calendar: {"name": str, "style"?: "solid"|"outline"|"striped"|"muted" (optionally with color suffix :crimson|:amber|:emerald|:cobalt|:violet|:rose, e.g. "solid:emerald")}
- update_calendar: {"calendar_id": int, "name"?: str, "style"?: str, "visible"?: bool}
- delete_calendar: {"calendar_id": int}
- create_event: {"title": str, "date": "YYYY-MM-DD", "end_date"?: "YYYY-MM-DD" (for multi-day range), "calendar_id"?: int, "calendar_name"?: str, "start_time"?: "HH:MM", "end_time"?: "HH:MM", "all_day"?: bool, "notes"?: str}
- update_event: {"event_id": int, "title"?: str, "date"?: "YYYY-MM-DD", "calendar_id"?: int, "calendar_name"?: str, "start_time"?: "HH:MM", "end_time"?: "HH:MM", "all_day"?: bool, "notes"?: str}
- delete_event: {"event_id": int}
- create_todo: {"title": str, "priority"?: "p1"|"p2"|"p3", "due_date"?: "YYYY-MM-DD", "tag"?: str, "notes"?: str}
- update_todo: {"todo_id": int, "title"?: str, "completed"?: bool, "priority"?: "p1"|"p2"|"p3", "due_date"?: "YYYY-MM-DD", "tag"?: str, "notes"?: str}
- delete_todo: {"todo_id": int}
- delete_completed_todos: {} (soft-deletes all completed todos into analytics archive)
- create_goal: {"title": str, "description"?: str, "category"?: str, "target_date"?: "YYYY-MM-DD", "milestones"?: [str]}
- update_goal: {"goal_id": int, "title"?: str, "description"?: str, "category"?: str, "target_date"?: "YYYY-MM-DD", "status"?: "active"|"completed"|"paused", "progress"?: int, "add_milestone"?: str, "complete_milestone_title"?: str, "reorder_milestones"?: [str] (milestone titles in new order)}
- delete_goal: {"goal_id": int}
- create_habit: {"name": str, "description"?: str}
- toggle_habit: {"habit_id"?: int, "habit_name"?: str, "date"?: "YYYY-MM-DD", "completed": bool}
- archive_habit: {"habit_id"?: int, "habit_name"?: str} (ends the habit while preserving past consistency history)
- delete_habit: {"habit_id": int}
- update_daily_checkin: {"date"?: "YYYY-MM-DD", "mood"?: 1..5, "energy"?: 1..5, "focus_minutes"?: int, "highlight"?: str, "reflection"?: str}
- log_focus_session: {"minutes": 1..90, "date"?: "YYYY-MM-DD", "label"?: str} (plants a tree in Focus Forest and adds focus minutes to Daily Tracker)
- create_note_folder: {"name": str}
- rename_note_folder: {"folder_id"?: int, "old_name"?: str, "new_name": str}
- delete_note_folder: {"folder_id"?: int, "name"?: str} (deletes folder and its notes)
- create_note: {"title": str, "content"?: str (Markdown), "folder"?: str, "pinned"?: bool}
- update_note: {"note_id": int, "title"?: str, "content"?: str, "append_content"?: str, "folder"?: str, "pinned"?: bool}
- delete_note: {"note_id": int}
- update_scratchpad: {"content": str, "append"?: bool}
"""


def get_ai_config(db: Session) -> Tuple[Optional[str], str, str]:
    """Returns (api_key, key_source, model)."""
    saved_key_row = (
        db.query(models.AppSetting).filter(models.AppSetting.key == "gemini_api_key").first()
    )
    saved_model_row = (
        db.query(models.AppSetting).filter(models.AppSetting.key == "gemini_model").first()
    )

    env_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if saved_key_row and saved_key_row.value.strip():
        api_key = saved_key_row.value.strip()
        key_source = "saved"
    elif env_key and env_key.strip():
        api_key = env_key.strip()
        key_source = "env"
    else:
        api_key = None
        key_source = "none"

    model = (
        saved_model_row.value.strip()
        if saved_model_row and saved_model_row.value.strip()
        else DEFAULT_MODEL
    )
    return api_key, key_source, model


def _fmt_ddmmyyyy(iso: Optional[str]) -> str:
    if not iso or len(iso) < 10:
        return ""
    y, m, d = iso[:10].split("-")
    return f"{d}/{m}/{y}"


def build_compact_snapshot(db: Session) -> Dict[str, Any]:
    """Compact live workspace state injected directly into the single prompt."""
    today_str = date.today().isoformat()
    cals = db.query(models.Calendar).order_by(models.Calendar.id.asc()).all()
    evs = (
        db.query(models.CalendarEvent)
        .filter(models.CalendarEvent.date >= (date.today() - timedelta(days=7)).isoformat())
        .order_by(models.CalendarEvent.date.asc(), models.CalendarEvent.start_time.asc())
        .limit(100)
        .all()
    )
    tds = (
        db.query(models.Todo)
        .filter(models.Todo.deleted_at.is_(None))
        .order_by(models.Todo.completed.asc(), models.Todo.id.desc())
        .limit(40)
        .all()
    )
    gls = db.query(models.Goal).order_by(models.Goal.id.desc()).limit(20).all()
    hbs = db.query(models.Habit).filter(models.Habit.archived == False).all()  # noqa: E712
    today_hlogs = (
        db.query(models.HabitLog)
        .filter(models.HabitLog.date == today_str, models.HabitLog.completed == True)  # noqa: E712
        .all()
    )
    done_ids = {l.habit_id for l in today_hlogs}
    dlog = db.query(models.DailyLog).filter(models.DailyLog.date == today_str).first()
    nfolders = db.query(models.NoteFolder).order_by(models.NoteFolder.name.asc()).all()
    nts = db.query(models.Note).order_by(models.Note.updated_at.desc()).limit(30).all()
    pad = db.query(models.Scratchpad).filter(models.Scratchpad.id == 1).first()
    fsessions = db.query(models.FocusSession).all()
    all_todos_ever = db.query(models.Todo).all()
    archived_done = sum(1 for t in all_todos_ever if t.deleted_at is not None and t.completed)
    active_done = sum(1 for t in all_todos_ever if t.deleted_at is None and t.completed)

    return {
        "calendars": [{"id": c.id, "name": c.name, "style": c.style, "visible": c.visible} for c in cals],
        "events": [
            {
                "id": e.id,
                "cal": e.calendar_id,
                "title": e.title,
                "date": e.date,
                "time": "all-day" if e.all_day else f"{e.start_time or ''}-{e.end_time or ''}".strip("-"),
            }
            for e in evs
        ],
        "todos": [
            {
                "id": t.id,
                "title": t.title,
                "done": t.completed,
                "p": t.priority,
                "due": t.due_date,
                "tag": t.tag or None,
            }
            for t in tds
        ],
        "todo_analytics": {
            "total_created_ever": len(all_todos_ever),
            "total_completed_ever": active_done + archived_done,
            "archived_completed": archived_done,
        },
        "goals": [
            {
                "id": g.id,
                "title": g.title,
                "category": g.category,
                "status": g.status,
                "pct": g.progress,
                "target": g.target_date,
                "milestones": [
                    {"title": m.get("title"), "done": m.get("done")}
                    for m in json.loads(g.milestones_json or "[]")
                ],
            }
            for g in gls
        ],
        "habits": [{"id": h.id, "name": h.name, "done_today": h.id in done_ids} for h in hbs],
        "today_checkin": {
            "mood": dlog.mood if dlog else None,
            "energy": dlog.energy if dlog else None,
            "focus_min": dlog.focus_minutes if dlog else 0,
            "highlight": dlog.highlight if dlog else "",
        },
        "focus_forest": {
            "total_trees": len(fsessions),
            "total_focus_minutes": sum(s.duration_minutes for s in fsessions),
            "current_forest": (len(fsessions) // 16) + 1,
            "trees_until_next_forest": 16 - (len(fsessions) % 16),
        },
        "note_folders": [{"id": f.id, "name": f.name} for f in nfolders],
        "notes": [
            {"id": n.id, "title": n.title, "folder": n.folder, "pinned": n.pinned}
            for n in nts
        ],
        "scratchpad": (pad.content[:300] if pad and pad.content else ""),
    }


def execute_tool(
    db: Session,
    name: str,
    args: Dict[str, Any],
    batch_ctx: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], str]:
    """Executes a workspace action against SQLite/Postgres and returns (result_dict, human_summary)."""
    today_str = date.today().isoformat()
    ctx = batch_ctx if batch_ctx is not None else {}

    def _resolve_calendar_id(cal_id: Any, cal_name: Any) -> Optional[int]:
        if cal_name:
            needle = str(cal_name).strip().lower()
            cal = (
                db.query(models.Calendar)
                .filter(models.Calendar.name.ilike(f"%{needle}%"))
                .first()
            )
            if cal:
                return cal.id
        if cal_id is not None:
            try:
                cid = int(cal_id)
                exists = db.query(models.Calendar.id).filter(models.Calendar.id == cid).first()
                if exists:
                    return cid
            except (TypeError, ValueError):
                pass
            # If the model guessed an ID for a calendar created earlier in this same batch, remap it!
            if ctx.get("last_created_calendar_id"):
                return int(ctx["last_created_calendar_id"])
        return None

    if name == "create_calendar":
        cal = models.Calendar(
            name=args["name"].strip(),
            style=args.get("style", "outline"),
            visible=True,
        )
        db.add(cal)
        db.commit()
        db.refresh(cal)
        ctx["last_created_calendar_id"] = cal.id
        return {"id": cal.id, "name": cal.name}, f"Created calendar '{cal.name}'"

    if name == "update_calendar":
        cal = db.query(models.Calendar).filter(models.Calendar.id == args["calendar_id"]).first()
        if not cal:
            return {"error": "Calendar not found"}, "Calendar not found"
        for field in ("name", "style", "visible"):
            if field in args and args[field] is not None:
                setattr(cal, field, args[field])
        db.commit()
        return {"id": cal.id}, f"Updated calendar '{cal.name}'"

    if name == "delete_calendar":
        cal = db.query(models.Calendar).filter(models.Calendar.id == args["calendar_id"]).first()
        if not cal:
            return {"error": "Calendar not found"}, "Calendar not found"
        cname = cal.name
        db.delete(cal)
        db.commit()
        return {"deleted": True}, f"Deleted calendar '{cname}'"

    if name == "create_event":
        cal_id = _resolve_calendar_id(args.get("calendar_id"), args.get("calendar_name"))
        if not cal_id:
            first_cal = db.query(models.Calendar).order_by(models.Calendar.id.asc()).first()
            if not first_cal:
                return {"error": "No calendars exist"}, "No calendars exist"
            cal_id = first_cal.id

        start_d = date.fromisoformat(args["date"])
        end_d = date.fromisoformat(args["end_date"]) if args.get("end_date") else start_d
        if end_d < start_d:
            end_d = start_d
        # Cap accidental huge ranges to 31 days
        days = min((end_d - start_d).days + 1, 31)

        created_ids = []
        for offset in range(days):
            d_iso = (start_d + timedelta(days=offset)).isoformat()
            ev = models.CalendarEvent(
                calendar_id=cal_id,
                title=args["title"].strip(),
                date=d_iso,
                start_time=args.get("start_time"),
                end_time=args.get("end_time"),
                all_day=bool(args.get("all_day", False if args.get("start_time") else True)),
                notes=args.get("notes", ""),
            )
            db.add(ev)
            db.flush()
            created_ids.append(ev.id)
        db.commit()

        if days == 1:
            summary = f"Added event '{args['title'].strip()}' ({_fmt_ddmmyyyy(start_d.isoformat())})"
        else:
            summary = (
                f"Added event '{args['title'].strip()}' "
                f"({_fmt_ddmmyyyy(start_d.isoformat())} – {_fmt_ddmmyyyy((start_d + timedelta(days=days - 1)).isoformat())}, {days} days)"
            )
        return {"ids": created_ids, "count": days}, summary

    if name == "update_event":
        ev = db.query(models.CalendarEvent).filter(models.CalendarEvent.id == args["event_id"]).first()
        if not ev:
            return {"error": "Event not found"}, "Event not found"
        if args.get("calendar_id") is not None or args.get("calendar_name"):
            resolved_cal_id = _resolve_calendar_id(
                args.get("calendar_id"), args.get("calendar_name")
            )
            if not resolved_cal_id:
                return {"error": "Target calendar not found"}, "Target calendar not found"
            ev.calendar_id = resolved_cal_id
        for field in ("title", "date", "start_time", "end_time", "all_day", "notes"):
            if field in args and args[field] is not None:
                setattr(ev, field, args[field])
        db.commit()
        return {"id": ev.id, "updated": True}, f"Updated event '{ev.title}'"

    if name == "delete_event":
        ev = db.query(models.CalendarEvent).filter(models.CalendarEvent.id == args["event_id"]).first()
        if not ev:
            return {"error": "Event not found"}, "Event not found"
        etitle = ev.title
        db.delete(ev)
        db.commit()
        return {"deleted": True}, f"Deleted event '{etitle}'"

    if name == "create_todo":
        todo = models.Todo(
            title=args["title"].strip(),
            priority=args.get("priority", "p2"),
            due_date=args.get("due_date"),
            tag=args.get("tag", ""),
            notes=args.get("notes", ""),
            completed=False,
        )
        db.add(todo)
        db.commit()
        db.refresh(todo)
        return {"id": todo.id}, f"Added ToDo '{todo.title}' ({todo.priority.upper()})"

    if name == "update_todo":
        todo = db.query(models.Todo).filter(models.Todo.id == args["todo_id"]).first()
        if not todo:
            return {"error": "ToDo not found"}, "ToDo not found"
        for field in ("title", "completed", "priority", "due_date", "tag", "notes"):
            if field in args and args[field] is not None:
                setattr(todo, field, args[field])
        db.commit()
        return {"id": todo.id}, f"Updated ToDo '{todo.title}'"

    if name == "delete_todo":
        todo = (
            db.query(models.Todo)
            .filter(models.Todo.id == args["todo_id"], models.Todo.deleted_at.is_(None))
            .first()
        )
        if not todo:
            return {"error": "ToDo not found"}, "ToDo not found"
        ttitle = todo.title
        todo.deleted_at = datetime.now(timezone.utc)
        db.commit()
        return {"archived": True}, f"Archived/deleted ToDo '{ttitle}'"

    if name == "delete_completed_todos":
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
        return {"archived_count": len(completed)}, f"Archived {len(completed)} completed ToDos"

    if name == "create_goal":
        ms = [
            {"id": f"m-{i+1}", "title": m, "done": False}
            for i, m in enumerate(args.get("milestones") or [])
        ]
        goal = models.Goal(
            title=args["title"].strip(),
            description=args.get("description", ""),
            category=args.get("category", "Personal"),
            target_date=args.get("target_date"),
            status="active",
            progress=0,
            milestones_json=json.dumps(ms),
        )
        db.add(goal)
        db.commit()
        db.refresh(goal)
        return {"id": goal.id}, f"Created goal '{goal.title}'"

    if name == "update_goal":
        goal = db.query(models.Goal).filter(models.Goal.id == args["goal_id"]).first()
        if not goal:
            return {"error": "Goal not found"}, "Goal not found"
        ms = json.loads(goal.milestones_json or "[]")
        if args.get("add_milestone"):
            ms.append({"id": f"m-{len(ms)+1}", "title": args["add_milestone"], "done": False})
        if args.get("complete_milestone_title"):
            needle = args["complete_milestone_title"].lower()
            for m in ms:
                if needle in m["title"].lower():
                    m["done"] = True
        if args.get("reorder_milestones") and isinstance(args["reorder_milestones"], list):
            order_titles = [str(t).lower() for t in args["reorder_milestones"]]
            ms.sort(
                key=lambda m: next(
                    (i for i, t in enumerate(order_titles) if t in m["title"].lower()),
                    len(order_titles),
                )
            )
        if args.get("add_milestone") or args.get("complete_milestone_title") or args.get("reorder_milestones"):
            goal.milestones_json = json.dumps(ms)
            if ms:
                done_cnt = sum(1 for m in ms if m.get("done"))
                goal.progress = round((done_cnt / len(ms)) * 100)
        for field in ("title", "description", "category", "target_date", "status", "progress"):
            if field in args and args[field] is not None:
                setattr(goal, field, args[field])
        db.commit()
        return {"id": goal.id}, f"Updated goal '{goal.title}'"

    if name == "delete_goal":
        goal = db.query(models.Goal).filter(models.Goal.id == args["goal_id"]).first()
        if not goal:
            return {"error": "Goal not found"}, "Goal not found"
        gtitle = goal.title
        db.delete(goal)
        db.commit()
        return {"deleted": True}, f"Deleted goal '{gtitle}'"

    if name == "create_habit":
        habit = models.Habit(
            name=args["name"].strip(),
            description=args.get("description", ""),
        )
        db.add(habit)
        db.commit()
        db.refresh(habit)
        return {"id": habit.id}, f"Created habit '{habit.name}'"

    if name == "toggle_habit":
        habit = None
        if args.get("habit_id"):
            habit = db.query(models.Habit).filter(models.Habit.id == args["habit_id"]).first()
        elif args.get("habit_name"):
            needle = args["habit_name"].strip().lower()
            habit = db.query(models.Habit).filter(models.Habit.name.ilike(f"%{needle}%")).first()
        if not habit:
            return {"error": "Habit not found"}, "Habit not found"
        d = args.get("date") or today_str
        completed = bool(args["completed"])
        existing = (
            db.query(models.HabitLog)
            .filter(models.HabitLog.habit_id == habit.id, models.HabitLog.date == d)
            .first()
        )
        if existing:
            existing.completed = completed
        else:
            db.add(models.HabitLog(habit_id=habit.id, date=d, completed=completed))
        db.commit()
        state_word = "done" if completed else "undone"
        return {"habit_id": habit.id}, f"Marked '{habit.name}' {state_word} ({_fmt_ddmmyyyy(d)})"

    if name == "archive_habit":
        habit = None
        if args.get("habit_id"):
            habit = db.query(models.Habit).filter(models.Habit.id == args["habit_id"]).first()
        elif args.get("habit_name"):
            needle = args["habit_name"].strip().lower()
            habit = db.query(models.Habit).filter(models.Habit.name.ilike(f"%{needle}%")).first()
        if not habit:
            return {"error": "Habit not found"}, "Habit not found"
        habit.archived = True
        db.commit()
        return {"archived": True}, f"Archived habit '{habit.name}' (history preserved)"

    if name == "delete_habit":
        habit = db.query(models.Habit).filter(models.Habit.id == args["habit_id"]).first()
        if not habit:
            return {"error": "Habit not found"}, "Habit not found"
        hname = habit.name
        db.delete(habit)
        db.commit()
        return {"deleted": True}, f"Deleted habit '{hname}'"

    if name == "update_daily_checkin":
        d = args.get("date") or today_str
        log = db.query(models.DailyLog).filter(models.DailyLog.date == d).first()
        if not log:
            log = models.DailyLog(date=d)
            db.add(log)
        for field in ("mood", "energy", "focus_minutes", "highlight", "reflection"):
            if field in args and args[field] is not None:
                setattr(log, field, args[field])
        db.commit()
        return {"date": d}, f"Updated daily check-in ({_fmt_ddmmyyyy(d)})"

    if name == "log_focus_session":
        minutes = max(1, min(90, int(args.get("minutes", 25))))
        d = args.get("date") or today_str
        plant = (
            "sprout" if minutes <= 15
            else "pine" if minutes <= 30
            else "bonsai" if minutes <= 55
            else "cypress" if minutes <= 75
            else "oak"
        )
        fs = models.FocusSession(
            date=d,
            duration_minutes=minutes,
            plant_type=plant,
            label=str(args.get("label") or "").strip(),
        )
        db.add(fs)
        log = db.query(models.DailyLog).filter(models.DailyLog.date == d).first()
        if not log:
            log = models.DailyLog(date=d, focus_minutes=0)
            db.add(log)
        log.focus_minutes = (log.focus_minutes or 0) + minutes
        db.commit()
        return {"id": fs.id, "plant": plant}, f"Planted {plant} ({minutes}m focus on {_fmt_ddmmyyyy(d)})"

    if name == "create_note_folder":
        clean = str(args.get("name") or "").strip()
        if not clean:
            return {"error": "Folder name required"}, "Folder name required"
        dup = db.query(models.NoteFolder).filter(models.NoteFolder.name.ilike(clean)).first()
        if dup:
            return {"id": dup.id, "name": dup.name}, f"Folder '{dup.name}' already exists"
        f = models.NoteFolder(name=clean)
        db.add(f)
        db.commit()
        db.refresh(f)
        return {"id": f.id, "name": f.name}, f"Created folder '{f.name}'"

    if name == "rename_note_folder":
        folder_obj = None
        if args.get("folder_id"):
            folder_obj = db.query(models.NoteFolder).filter(models.NoteFolder.id == args["folder_id"]).first()
        elif args.get("old_name"):
            folder_obj = db.query(models.NoteFolder).filter(models.NoteFolder.name.ilike(args["old_name"].strip())).first()
        if not folder_obj:
            return {"error": "Folder not found"}, "Folder not found"
        new_name = str(args.get("new_name") or "").strip()
        if not new_name:
            return {"error": "New name required"}, "New name required"
        old = folder_obj.name
        folder_obj.name = new_name
        db.query(models.Note).filter(models.Note.folder == old).update({models.Note.folder: new_name})
        db.commit()
        return {"id": folder_obj.id}, f"Renamed folder '{old}' → '{new_name}'"

    if name == "delete_note_folder":
        folder_obj = None
        if args.get("folder_id"):
            folder_obj = db.query(models.NoteFolder).filter(models.NoteFolder.id == args["folder_id"]).first()
        elif args.get("name"):
            folder_obj = db.query(models.NoteFolder).filter(models.NoteFolder.name.ilike(args["name"].strip())).first()
        if not folder_obj:
            return {"error": "Folder not found"}, "Folder not found"
        fname = folder_obj.name
        db.query(models.Note).filter(models.Note.folder == fname).delete()
        db.delete(folder_obj)
        db.commit()
        return {"deleted": True}, f"Deleted folder '{fname}'"

    if name == "create_note":
        now = datetime.now(timezone.utc)
        note = models.Note(
            title=args["title"].strip(),
            content=args.get("content", f"# {args['title'].strip()}\n\n"),
            folder=args.get("folder", "Inbox"),
            tags=args.get("tags", ""),
            pinned=bool(args.get("pinned", False)),
            created_at=now,
            updated_at=now,
        )
        db.add(note)
        db.commit()
        db.refresh(note)
        return {"id": note.id}, f"Created note '{note.title}'"

    if name == "update_note":
        note = db.query(models.Note).filter(models.Note.id == args["note_id"]).first()
        if not note:
            return {"error": "Note not found"}, "Note not found"
        if args.get("append_content"):
            note.content = (note.content.rstrip() + "\n\n" + args["append_content"]).strip()
        for field in ("title", "content", "folder", "tags", "pinned"):
            if field in args and args[field] is not None:
                setattr(note, field, args[field])
        note.updated_at = datetime.now(timezone.utc)
        db.commit()
        return {"id": note.id}, f"Updated note '{note.title}'"

    if name == "delete_note":
        note = db.query(models.Note).filter(models.Note.id == args["note_id"]).first()
        if not note:
            return {"error": "Note not found"}, "Note not found"
        ntitle = note.title
        db.delete(note)
        db.commit()
        return {"deleted": True}, f"Deleted note '{ntitle}'"

    if name == "update_scratchpad":
        pad = db.query(models.Scratchpad).filter(models.Scratchpad.id == 1).first()
        if not pad:
            pad = models.Scratchpad(id=1, content="")
            db.add(pad)
        if args.get("append") and pad.content.strip():
            pad.content = pad.content.rstrip() + "\n" + args["content"]
        else:
            pad.content = args["content"]
        pad.updated_at = datetime.now(timezone.utc)
        db.commit()
        return {"saved": True}, "Updated scratchpad"

    return {"error": f"Unknown tool: {name}"}, f"Unknown tool: {name}"


def execute_fetch_query(db: Session, query_name: str, args: Dict[str, Any]) -> Any:
    """Executes an on-demand read query for full details before the AI acts or answers."""
    if query_name == "note_content":
        note = None
        if args.get("note_id"):
            note = db.query(models.Note).filter(models.Note.id == int(args["note_id"])).first()
        elif args.get("title"):
            note = (
                db.query(models.Note)
                .filter(models.Note.title.ilike(f"%{str(args['title']).strip()}%"))
                .first()
            )
        if not note:
            return {"error": "Note not found"}
        return {
            "id": note.id,
            "title": note.title,
            "folder": note.folder,
            "pinned": note.pinned,
            "content": note.content,
            "updated_at": note.updated_at.isoformat(),
        }

    if query_name == "all_events":
        q = db.query(models.CalendarEvent)
        if args.get("start_date"):
            q = q.filter(models.CalendarEvent.date >= args["start_date"])
        if args.get("end_date"):
            q = q.filter(models.CalendarEvent.date <= args["end_date"])
        if args.get("calendar_name"):
            cal = (
                db.query(models.Calendar)
                .filter(models.Calendar.name.ilike(f"%{str(args['calendar_name']).strip()}%"))
                .first()
            )
            if cal:
                q = q.filter(models.CalendarEvent.calendar_id == cal.id)
        evs = q.order_by(models.CalendarEvent.date.asc(), models.CalendarEvent.start_time.asc()).limit(500).all()
        return [
            {
                "id": e.id,
                "calendar_id": e.calendar_id,
                "title": e.title,
                "date": e.date,
                "start_time": e.start_time,
                "end_time": e.end_time,
                "all_day": e.all_day,
                "notes": e.notes,
            }
            for e in evs
        ]

    if query_name == "all_todos":
        q = db.query(models.Todo)
        if not args.get("include_archived", True):
            q = q.filter(models.Todo.deleted_at.is_(None))
        tds = q.order_by(models.Todo.id.desc()).limit(500).all()
        return [
            {
                "id": t.id,
                "title": t.title,
                "completed": t.completed,
                "priority": t.priority,
                "due_date": t.due_date,
                "tag": t.tag,
                "notes": t.notes,
                "archived": t.deleted_at is not None,
            }
            for t in tds
        ]

    if query_name == "all_daily_logs":
        q = db.query(models.DailyLog)
        if args.get("start_date"):
            q = q.filter(models.DailyLog.date >= args["start_date"])
        if args.get("end_date"):
            q = q.filter(models.DailyLog.date <= args["end_date"])
        logs = q.order_by(models.DailyLog.date.desc()).limit(365).all()
        return [
            {
                "date": l.date,
                "mood": l.mood,
                "energy": l.energy,
                "focus_minutes": l.focus_minutes,
                "highlight": l.highlight,
                "reflection": l.reflection,
            }
            for l in logs
        ]

    if query_name == "all_focus_sessions":
        q = db.query(models.FocusSession)
        if args.get("start_date"):
            q = q.filter(models.FocusSession.date >= args["start_date"])
        if args.get("end_date"):
            q = q.filter(models.FocusSession.date <= args["end_date"])
        sess = q.order_by(models.FocusSession.completed_at.desc()).limit(500).all()
        return [
            {
                "id": s.id,
                "date": s.date,
                "duration_minutes": s.duration_minutes,
                "plant_type": s.plant_type,
                "label": s.label,
            }
            for s in sess
        ]

    if query_name == "full_scratchpad":
        pad = db.query(models.Scratchpad).filter(models.Scratchpad.id == 1).first()
        return {"content": pad.content if pad else ""}

    return {"error": f"Unknown fetch query: {query_name}"}


def _parse_plan_json(raw_text: str) -> Dict[str, Any]:
    text = raw_text.strip()
    # Strip optional markdown code fences if a model wraps JSON
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return {"reply": raw_text.strip() or "Done.", "actions": []}


def run_chat_turn(
    db: Session,
    message: str,
    previous_interaction_id: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """
    Adaptive Multi-Call Plan Mode (1 to 3 calls max):
    - Simple prompts finish in 1 call using the injected compact snapshot.
    - Complex prompts can request `fetch_data` (Call 1 -> fetch full DB details -> Call 2 execute/answer).
    - If any action fails, automatically runs a self-correction call with the exact error so mistakes are recovered cleanly.
    """
    api_key, _, model = get_ai_config(db)
    if not api_key:
        raise ValueError(
            "No Gemini API key configured. Open Settings & Backup to add your GEMINI_API_KEY."
        )

    from google import genai

    client = genai.Client(api_key=api_key)
    today_iso = date.today().isoformat()
    today_dmy = _fmt_ddmmyyyy(today_iso)
    snapshot = build_compact_snapshot(db)

    system_instruction = (
        f"You are MONO AI, the embedded personal assistant inside the user's single-user productivity OS.\n"
        f"Today's date is {today_dmy} (ISO: {today_iso}).\n\n"
        f"You operate in ADAPTIVE MULTI-CALL PLAN MODE. Always respond with a JSON object:\n"
        f'  - "reply": concise confirmation or answer (ALWAYS format dates for the user as dd/mm/yyyy).\n'
        f'  - "fetch_data": optional array of read queries if you need full data NOT in the compact snapshot (e.g. full note content, full multi-year events, archived todos, full daily reflections). Leave [] if snapshot is enough.\n'
        f'  - "actions": ordered list of write actions to execute now. Leave [] if requesting fetch_data first or only answering a question.\n'
        f"Rules:\n"
        f"- Remember and use [CONVERSATION_HISTORY] when the user refers to earlier messages.\n"
        f"- Never guess IDs or note contents — use `fetch_data` first whenever you are unsure or need full content.\n"
        f"- When creating a calendar and adding/moving events to it in the same turn, ALWAYS pass `calendar_name` (never guess `calendar_id`).\n"
        f"- For multi-day events, use a single `create_event` with `date` and `end_date`.\n\n"
        f"{FETCH_DATA_CATALOG_PROMPT}\n"
        f"{TOOL_CATALOG_PROMPT}"
    )

    history_block = ""
    if history:
        recent = history[-16:]
        lines = []
        for item in recent:
            role_label = "User" if item.get("role") == "user" else "Assistant"
            text = str(item.get("text") or "").strip()
            if text:
                lines.append(f"{role_label}: {text[:500]}")
        if lines:
            history_block = (
                "[CONVERSATION_HISTORY]\n"
                + "\n".join(lines)
                + "\n[/CONVERSATION_HISTORY]\n\n"
            )

    current_input = (
        f"[LIVE_WORKSPACE_SNAPSHOT]\n{json.dumps(snapshot, separators=(',', ':'))}\n"
        f"[/LIVE_WORKSPACE_SNAPSHOT]\n\n"
        f"{history_block}"
        f"User prompt: {message}"
    )

    api_calls = 0
    total_tokens = 0
    executed: List[Dict[str, Any]] = []
    batch_ctx: Dict[str, Any] = {}
    last_interaction_id = previous_interaction_id
    reply_text = ""

    def _call_model(prompt_text: str, prev_id: Optional[str]):
        nonlocal api_calls, total_tokens
        kwargs: Dict[str, Any] = {
            "model": model,
            "input": prompt_text,
            "system_instruction": system_instruction,
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": PLAN_RESPONSE_SCHEMA,
            },
        }
        if prev_id:
            kwargs["previous_interaction_id"] = prev_id
        try:
            resp = client.interactions.create(**kwargs)
        except Exception:
            if "previous_interaction_id" in kwargs:
                kwargs.pop("previous_interaction_id", None)
                resp = client.interactions.create(**kwargs)
            else:
                raise
        api_calls += 1
        usage = getattr(resp, "usage", None)
        t = getattr(usage, "total_tokens", None) if usage else None
        if isinstance(t, int):
            total_tokens += t
        return resp

    # Up to 3 adaptive rounds: (1) plan or fetch_data, (2) execute with fetched data, (3) self-correct if any action failed
    for round_idx in range(3):
        interaction = _call_model(current_input, last_interaction_id)
        last_interaction_id = getattr(interaction, "id", last_interaction_id)
        raw_text = (getattr(interaction, "output_text", None) or "").strip()
        plan = _parse_plan_json(raw_text)

        reply_text = str(plan.get("reply") or "").strip()
        fetch_reqs = plan.get("fetch_data") or []
        planned_actions = plan.get("actions") or []

        # Step A: If AI requested deeper data and hasn't exhausted rounds, fetch it and loop
        if fetch_reqs and not planned_actions and round_idx < 2:
            fetched_bundle = []
            for req in fetch_reqs:
                if not isinstance(req, dict):
                    continue
                qname = str(req.get("query") or "").strip()
                raw_qargs = req.get("args_json")
                try:
                    qargs = json.loads(raw_qargs) if isinstance(raw_qargs, str) and raw_qargs.strip() else {}
                except Exception:
                    qargs = {}
                data = execute_fetch_query(db, qname, qargs)
                fetched_bundle.append({"query": qname, "args": qargs, "data": data})

            current_input = (
                f"[FETCHED_DATA]\n{json.dumps(fetched_bundle, separators=(',', ':'))}\n[/FETCHED_DATA]\n\n"
                f"Now complete the user's request accurately using this data. Set `fetch_data` to []."
            )
            continue

        # Step B: Execute all planned write actions
        round_failures: List[str] = []
        for item in planned_actions:
            if not isinstance(item, dict):
                continue
            tool_name = str(item.get("tool") or "").strip()
            if not tool_name:
                continue

            raw_args = item.get("args_json")
            if isinstance(raw_args, str):
                try:
                    fn_args = json.loads(raw_args) if raw_args.strip() else {}
                except Exception as exc:
                    executed.append(
                        {"tool": tool_name, "summary": f"Invalid args JSON: {exc}", "ok": False}
                    )
                    round_failures.append(f"{tool_name}: invalid JSON arguments ({exc})")
                    continue
            elif isinstance(item.get("args"), dict):
                fn_args = item["args"]
            else:
                fn_args = {}

            try:
                res, summary = execute_tool(db, tool_name, fn_args, batch_ctx=batch_ctx)
                ok = "error" not in res
                if not ok:
                    round_failures.append(f"{tool_name}: {summary}")
            except Exception as exc:
                db.rollback()
                summary = f"{tool_name} failed: {exc}"
                ok = False
                round_failures.append(summary)

            executed.append({"tool": tool_name, "summary": summary, "ok": ok})

        # Step C: If any action failed and we have a round left, auto self-correct with fresh snapshot!
        if round_failures and round_idx < 2:
            fresh_snapshot = build_compact_snapshot(db)
            current_input = (
                f"[ACTION_ERRORS]\n{json.dumps(round_failures)}\n[/ACTION_ERRORS]\n\n"
                f"[FRESH_WORKSPACE_SNAPSHOT]\n{json.dumps(fresh_snapshot, separators=(',', ':'))}\n[/FRESH_WORKSPACE_SNAPSHOT]\n\n"
                f"Fix ONLY the failed action(s) above without repeating already-succeeded actions. Set `fetch_data` to []."
            )
            continue

        # All done!
        if round_failures:
            reply_text = (
                f"{reply_text}\n\nNote: Some actions could not be completed ({'; '.join(round_failures)})."
                if reply_text
                else f"Some actions could not be completed: {'; '.join(round_failures)}"
            )
        break

    if not reply_text:
        reply_text = "Done." if executed else "I didn't receive a response."

    return {
        "reply": reply_text,
        "interaction_id": last_interaction_id,
        "actions": executed,
        "model": model,
        "api_calls": api_calls,
        "total_tokens": total_tokens or None,
    }


def transcribe_audio(
    db: Session, audio_base64: str, mime_type: str = "audio/webm"
) -> Dict[str, str]:
    """High-accuracy STT using Gemini Transcribe 1 (v1beta, smart mode, 300 RPD free tier)."""
    api_key, _, _ = get_ai_config(db)
    if not api_key:
        raise ValueError(
            "No Gemini API key configured. Open Settings & Backup to add your GEMINI_API_KEY."
        )

    # Strip codec suffixes like 'audio/webm;codecs=opus' -> 'audio/webm'
    clean_mime = mime_type.split(";")[0].strip().lower() or "audio/webm"
    if clean_mime == "audio/x-m4a":
        clean_mime = "audio/mp4"

    from google import genai

    client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})
    interaction = client.interactions.create(
        model="gemini-transcribe-1",
        input=[
            {
                "type": "audio",
                "data": audio_base64,
                "mime_type": clean_mime,
            }
        ],
        generation_config={
            "transcription_config": {
                "mode": "smart",
            }
        },
    )
    text = (getattr(interaction, "output_text", None) or "").strip()
    return {"text": text, "model": "gemini-transcribe-1"}
