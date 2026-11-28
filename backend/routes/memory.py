"""User-approved memory endpoints."""

from fastapi import APIRouter, HTTPException

from database.db import add_activity_log, clear_memories, create_memory, delete_memory, list_memories
from models.schemas import MemoryCreate

router = APIRouter(prefix="/api/memory", tags=["memory"])


@router.get("")
def get_memories():
    return {"memories": list_memories()}


@router.post("", status_code=201)
def add_memory(req: MemoryCreate):
    if any(s in req.content.lower() for s in ["api key", "password", "secret", "token"]):
        raise HTTPException(status_code=400, detail="Sensitive credentials cannot be stored in memory.")
    mem = create_memory(req.content, req.category)
    add_activity_log("Memory Saved", req.content[:60])
    return {"memory": mem}


@router.delete("/{memory_id}")
def remove_memory(memory_id: int):
    ok = delete_memory(memory_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Memory not found")
    add_activity_log("Memory Deleted", f"ID {memory_id}")
    return {"deleted": True, "id": memory_id}


@router.delete("")
def wipe_memories():
    count = clear_memories()
    add_activity_log("Memory Cleared", f"Removed {count} items")
    return {"cleared": count}

