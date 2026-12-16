
from flask import Flask, render_template, jsonify, request
import requests
from datetime import datetime, timezone

app = Flask(__name__)

WEATHER_API = "https://api.open-meteo.com/v1/forecast"
AIR_API = "https://air-quality-api.open-meteo.com/v1/air-quality"
USGS_API = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/climate")
def climate():
    try:
        lat = float(request.args.get("lat"))
        lon = float(request.args.get("lon"))

        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            return jsonify({"error": "Invalid coordinates"}), 400

        weather_params = {
            "latitude": lat,
            "longitude": lon,
            "current": (
                "temperature_2m,relative_humidity_2m,"
                "apparent_temperature,is_day,precipitation,"
                "weather_code,wind_speed_10m,wind_direction_10m,"
                "surface_pressure"
            ),
            "daily": (
                "temperature_2m_max,temperature_2m_min,"
                "precipitation_sum,uv_index_max"
            ),
            "timezone": "auto",
            "forecast_days": 7
        }

        air_params = {
            "latitude": lat,
            "longitude": lon,
            "current": (
                "pm10,pm2_5,carbon_monoxide,"
                "nitrogen_dioxide,ozone,us_aqi"
            ),
            "timezone": "auto"
        }

        weather_response = requests.get(
            WEATHER_API, params=weather_params, timeout=20
        )
        weather_response.raise_for_status()

        air_response = requests.get(
            AIR_API, params=air_params, timeout=20
        )
        air_response.raise_for_status()

        weather = weather_response.json()
        air = air_response.json()

        return jsonify({
            "success": True,
            "location": {
                "latitude": lat,
                "longitude": lon,
                "timezone": weather.get("timezone")
            },
            "weather": weather.get("current", {}),
            "forecast": weather.get("daily", {}),
            "air_quality": air.get("current", {}),
            "weather_units": weather.get("current_units", {}),
            "air_units": air.get("current_units", {}),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "sources": ["Open-Meteo Weather", "Open-Meteo Air Quality"]
        })

    except (ValueError, TypeError):
        return jsonify({"error": "Please provide valid coordinates"}), 400
    except requests.RequestException:
        return jsonify({"error": "Climate data service unavailable"}), 503


@app.route("/api/location")
def get_location():
    try:
        lat = float(request.args.get("lat"))
        lon = float(request.args.get("lon"))

        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            return jsonify({"error": "Invalid coordinates"}), 400

        response = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={
                "lat": lat,
                "lon": lon,
                "format": "jsonv2"
            },
            headers={"User-Agent": "CLIMATRON-Climate-Monitor/1.0"},
            timeout=15
        )
        response.raise_for_status()
        result = response.json()

        return jsonify({
            "success": True,
            "display_name": result.get("display_name", "Unknown location"),
            "address": result.get("address", {}),
            "latitude": lat,
            "longitude": lon
        })

    except (ValueError, TypeError):
        return jsonify({"error": "Invalid coordinates"}), 400
    except requests.RequestException:
        return jsonify({"error": "Location service unavailable"}), 503


@app.route("/api/earthquakes")
def get_earthquakes():
    try:
        response = requests.get(USGS_API, timeout=20)
        response.raise_for_status()

        data = response.json()
        earthquakes = []

        for event in data.get("features", []):
            properties = event.get("properties", {})
            geometry = event.get("geometry", {})
            coordinates = geometry.get("coordinates", [])

            if len(coordinates) < 3:
                continue

            earthquakes.append({
                "id": event.get("id"),
                "magnitude": properties.get("mag"),
                "place": properties.get("place") or "Unknown location",
                "time": properties.get("time"),
                "depth_km": coordinates[2],
                "latitude": coordinates[1],
                "longitude": coordinates[0],
                "url": properties.get("url")
            })

        return jsonify({
            "success": True,
            "count": len(earthquakes),
            "earthquakes": earthquakes,
            "source": "USGS Earthquake Hazards Program",
            "feed_updated": data.get("metadata", {}).get("generated"),
            "retrieved_at": datetime.now(timezone.utc).isoformat()
        })

    except requests.RequestException:
        return jsonify({
            "success": False,
            "error": "Earthquake data service is unavailable"
        }), 503


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
