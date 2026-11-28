"""Live weather service using Open-Meteo (real-time API, no fake data)."""

from typing import Any, Dict
import httpx

WMO_CODES = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


async def fetch_weather(city: str) -> Dict[str, Any]:
    """Fetch real-time weather for a city using Open-Meteo geocoding and forecast APIs."""
    clean_city = city.strip()
    if not clean_city:
        return {"ok": False, "error": "Please provide a city name."}

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            geo_resp = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": clean_city, "count": 1, "language": "en", "format": "json"},
            )
            geo_resp.raise_for_status()
            geo_data = geo_resp.json()

            results = geo_data.get("results") or []
            if not results:
                return {"ok": False, "error": f"City '{clean_city}' was not found."}

            loc = results[0]
            lat = loc["latitude"]
            lon = loc["longitude"]
            resolved_name = loc.get("name", clean_city)
            country = loc.get("country", "")

            weather_resp = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,apparent_temperature",
                    "timezone": "auto",
                },
            )
            weather_resp.raise_for_status()
            w_data = weather_resp.json()
            current = w_data.get("current", {})

            code = current.get("weather_code", 0)
            condition = WMO_CODES.get(code, "Variable conditions")

            return {
                "ok": True,
                "city": resolved_name,
                "country": country,
                "temperature_c": current.get("temperature_2m"),
                "feels_like_c": current.get("apparent_temperature"),
                "humidity_percent": current.get("relative_humidity_2m"),
                "wind_speed_kmh": current.get("wind_speed_10m"),
                "condition": condition,
                "weather_code": code,
                "source": "Open-Meteo Live API",
            }
    except httpx.TimeoutException:
        return {"ok": False, "error": "Weather service timed out. Please check your internet connection."}
    except httpx.HTTPError as exc:
        return {"ok": False, "error": f"Unable to reach weather service: {exc}"}
    except Exception as exc:
        return {"ok": False, "error": f"Unexpected weather error: {exc}"}

