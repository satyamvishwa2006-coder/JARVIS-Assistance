"""Live weather endpoint."""

from fastapi import APIRouter, Query

from database.db import add_activity_log
from services.weather_service import fetch_weather

router = APIRouter(prefix="/api", tags=["weather"])


@router.get("/weather")
async def get_weather(city: str = Query(..., min_length=1, max_length=120)):
    result = await fetch_weather(city)
    if result.get("ok"):
        add_activity_log("Weather Lookup", f"{result['city']}, {result['country']}")
    return result

