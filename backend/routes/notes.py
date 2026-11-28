"""Notes endpoints."""

from fastapi import APIRouter, HTTPException

from database.db import add_activity_log, create_note, delete_note, list_notes
from models.schemas import NoteCreate

router = APIRouter(prefix="/api/notes", tags=["notes"])


@router.get("")
def get_notes():
    return {"notes": list_notes()}


@router.post("", status_code=201)
def add_note(req: NoteCreate):
    note = create_note(req.title, req.content)
    add_activity_log("Note Created", note["title"])
    return {"note": note}


@router.delete("/{note_id}")
def remove_note(note_id: int):
    ok = delete_note(note_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Note not found")
    add_activity_log("Note Deleted", f"ID {note_id}")
    return {"deleted": True, "id": note_id}

