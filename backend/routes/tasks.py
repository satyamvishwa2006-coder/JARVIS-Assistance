"""Task manager endpoints."""

from fastapi import APIRouter, HTTPException

from database.db import add_activity_log, create_task, delete_task, list_tasks, update_task
from models.schemas import TaskCreate, TaskUpdate

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("")
def get_tasks():
    return {"tasks": list_tasks()}


@router.post("", status_code=201)
def add_task(req: TaskCreate):
    task = create_task(req.title, req.priority)
    add_activity_log("Task Created", task["title"])
    return {"task": task}


@router.patch("/{task_id}")
def patch_task(task_id: int, req: TaskUpdate):
    task = update_task(task_id, completed=req.completed, title=req.title)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    add_activity_log("Task Updated", f"{task['title']} ({'done' if task['completed'] else 'active'})")
    return {"task": task}


@router.delete("/{task_id}")
def remove_task(task_id: int):
    ok = delete_task(task_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Task not found")
    add_activity_log("Task Deleted", f"ID {task_id}")
    return {"deleted": True, "id": task_id}

