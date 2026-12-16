
const CLIMATE_API = "/api/climate";
const LOCATION_API = "/api/location";
const EARTHQUAKE_API = "/api/earthquakes";
const SEARCH_API = "https://nominatim.openstreetmap.org/search";

let selectedCoordinates = null;
let earthquakeMap = null;
let earthquakeLayer = null;
let climateTimer = null;
let earthquakeTimer = null;


// ---------------- LOCATION SEARCH ----------------

async function searchLocation() {
    const input = document.getElementById("locationSearch");
    const results = document.getElementById("searchResults");
    const query = input.value.trim();

    if (!query) {
        showError("Enter a location first.");
        return;
    }

    results.replaceChildren();
    results.textContent = "Searching...";

    try {
        const url = new URL(SEARCH_API);
        url.searchParams.set("q", query);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("limit", "5");

        const response = await fetch(url);
        if (!response.ok) throw new Error("Location search unavailable");

        const locations = await response.json();
        results.replaceChildren();

        if (!locations.length) {
            results.textContent = "No matching locations found.";
            return;
        }

        const resultBox = document.createElement("div");
        resultBox.className = "search-results";

        locations.forEach(location => {
            const button = document.createElement("button");
            button.className = "location-result";
            button.textContent = location.display_name;

            button.addEventListener("click", () => {
                selectLocation(location);
                results.replaceChildren();
            });

            resultBox.appendChild(button);
        });

        results.appendChild(resultBox);

    } catch (error) {
        results.textContent = "";
        showError(error.message);
    }
}


function selectLocation(location) {
    selectedCoordinates = {
        latitude: Number(location.lat),
        longitude: Number(location.lon)
    };

    document.getElementById("locationName").textContent =
        location.display_name || "Selected location";

    document.getElementById("selectedLocation").textContent =
        "Selected: " + (location.display_name || "Location");

    document.getElementById("coordinates").textContent =
        `${selectedCoordinates.latitude.toFixed(4)}, ${selectedCoordinates.longitude.toFixed(4)}`;

    showError("");

    loadClimate();
    startAutoRefresh();
}


async function useMyLocation() {
    if (!navigator.geolocation) {
        showError("GPS location is not supported by this browser.");
        return;
    }

    showError("Requesting GPS permission...");

    navigator.geolocation.getCurrentPosition(
        async position => {
            const location = {
                lat: position.coords.latitude,
                lon: position.coords.longitude,
                display_name: "Your GPS location"
            };

            selectLocation(location);
            await identifyLocation();
        },
        error => {
            showError("Unable to access GPS. Please allow location permission.");
        },
        {
            enableHighAccuracy: true,
            timeout: 15000
        }
    );
}


async function identifyLocation() {
    if (!selectedCoordinates) return;

    try {
        const params = new URLSearchParams({
            lat: selectedCoordinates.latitude,
            lon: selectedCoordinates.longitude
        });

        const response = await fetch(`${LOCATION_API}?${params}`);
        if (!response.ok) throw new Error("Location identification failed");

        const data = await response.json();

        if (data.success) {
            document.getElementById("locationName").textContent =
                data.display_name;

            document.getElementById("selectedLocation").textContent =
                "Selected: " + data.display_name;
        }
    } catch (error) {
        console.error(error);
    }
}


// ---------------- CLIMATE DATA ----------------

async function loadClimate() {
    if (!selectedCoordinates) return;

    try {
        const params = new URLSearchParams({
            lat: selectedCoordinates.latitude,
            lon: selectedCoordinates.longitude
        });

        const response = await fetch(`${CLIMATE_API}?${params}`);

        if (!response.ok) throw new Error("Climate data unavailable");

        const data = await response.json();

        updateDashboard(data);
        showError("");

    } catch (error) {
        showError(error.message);
    }
}


function displayValue(id, value, unit = "") {
    const element = document.getElementById(id);

    if (!element) return;

    if (value === null || value === undefined) {
        element.textContent = "--";
    } else {
        element.textContent = `${value}${unit}`;
    }
}


function getWindDirection(degrees) {
    if (degrees === null || degrees === undefined) return "--";

    const directions = [
        "N", "NE", "E", "SE",
        "S", "SW", "W", "NW"
    ];

    return directions[Math.round(degrees / 45) % 8];
}


function getAQILabel(aqi) {
    if (aqi === null || aqi === undefined) return "Unavailable";
    if (aqi <= 50) return "Good";
    if (aqi <= 100) return "Moderate";
    if (aqi <= 150) return "Unhealthy for sensitive groups";
    if (aqi <= 200) return "Unhealthy";
    if (aqi <= 300) return "Very unhealthy";
    return "Hazardous";
}


function updateDashboard(data) {
    const weather = data.weather || {};
    const air = data.air_quality || {};
    const daily = data.forecast || {};

    displayValue("temperature", weather.temperature_2m, " °C");
    displayValue("feelsLike", weather.apparent_temperature, " °C");
    displayValue("humidity", weather.relative_humidity_2m, " %");
    displayValue("wind", weather.wind_speed_10m, " km/h");
    displayValue("windDirection",
        getWindDirection(weather.wind_direction_10m));
    displayValue("rain", weather.precipitation, " mm");
    displayValue("pressure", weather.surface_pressure, " hPa");

    const uv = daily.uv_index_max?.[0];
    displayValue("uv", uv);

    displayValue("aqi", air.us_aqi);
    displayValue("pm25", air.pm2_5, " µg/m³");
    displayValue("pm10", air.pm10, " µg/m³");
    displayValue("ozone", air.ozone, " µg/m³");

    document.getElementById("aqiLabel").textContent =
        getAQILabel(air.us_aqi);

    document.getElementById("timezone").textContent =
        data.location?.timezone || "--";

    document.getElementById("lastUpdated").textContent =
        new Date(data.updated_at).toLocaleString();

    document.getElementById("sourceInfo").textContent =
        (data.sources || []).join(", ");

    updateForecast(daily);
}


function updateForecast(daily) {
    const container = document.getElementById("forecast");
    container.replaceChildren();

    if (!daily.time) {
        container.textContent = "Forecast unavailable.";
        return;
    }

    daily.time.forEach((date, index) => {
        const card = document.createElement("article");
        card.className = "forecast-card";

        const day = document.createElement("p");
        day.textContent = new Date(date + "T12:00:00")
            .toLocaleDateString(undefined, { weekday: "short" });

        const high = document.createElement("strong");
        high.textContent =
            `${daily.temperature_2m_max?.[index] ?? "--"}°`;

        const low = document.createElement("p");
        low.textContent =
            `Low: ${daily.temperature_2m_min?.[index] ?? "--"}°`;

        const rain = document.createElement("p");
        rain.textContent =
            `Rain: ${daily.precipitation_sum?.[index] ?? "--"} mm`;

        card.append(day, high, low, rain);
        container.appendChild(card);
    });
}


// ---------------- EARTHQUAKE MAP ----------------

function initializeEarthquakeMap() {
    if (typeof L === "undefined") {
        console.error("Leaflet map library could not be loaded.");
        return;
    }

    if (earthquakeMap) return;

    earthquakeMap = L.map("earthquakeMap").setView([20, 0], 2);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(earthquakeMap);

    earthquakeLayer = L.layerGroup().addTo(earthquakeMap);
}


async function loadEarthquakes() {
    const list = document.getElementById("earthquakeList");
    list.textContent = "Loading earthquake data...";

    try {
        const response = await fetch(EARTHQUAKE_API);

        if (!response.ok) {
            throw new Error("Earthquake service unavailable.");
        }

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || "Unable to load earthquake data.");
        }

        updateEarthquakeDashboard(data);

    } catch (error) {
        list.textContent = error.message;
    }
}


function updateEarthquakeDashboard(data) {
    const events = data.earthquakes || [];

    displayValue("earthquakeCount", data.count);

    const largest = events.reduce((max, event) => {
        return Math.max(max, Number(event.magnitude) || 0);
    }, 0);

    displayValue("largestMagnitude",
        events.length ? largest.toFixed(1) : "--");

    const latest = events.length ? events[0] : null;

    displayValue("latestEarthquake",
        latest?.time
            ? new Date(latest.time).toLocaleTimeString()
            : "--");

    document.getElementById("earthquakeUpdated").textContent =
        data.feed_updated
            ? "USGS feed updated: " + new Date(data.feed_updated).toLocaleString()
            : "Retrieved: " + new Date(data.retrieved_at).toLocaleString();

    updateEarthquakeList(events);
    updateEarthquakeMap(events);
}


function updateEarthquakeList(events) {
    const container = document.getElementById("earthquakeList");
    container.replaceChildren();

    if (!events.length) {
        container.textContent = "No earthquake events in this feed.";
        return;
    }

    events.slice(0, 30).forEach(event => {
        const item = document.createElement("article");
        item.className = "earthquake-item";

        const magnitude = document.createElement("div");
        magnitude.className = "magnitude";
        magnitude.textContent =
            event.magnitude === null ? "N/A" :
            "M " + Number(event.magnitude).toFixed(1);

        const details = document.createElement("div");
        details.className = "earthquake-details";

        const place = document.createElement("strong");
        place.textContent = event.place || "Unknown location";

        const time = document.createElement("div");
        time.textContent = event.time
            ? new Date(event.time).toLocaleString()
            : "Time unavailable";

        const depth = document.createElement("div");
        depth.textContent =
            `Depth: ${Number(event.depth_km).toFixed(1)} km`;

        const coordinates = document.createElement("div");
        coordinates.textContent =
            `Coordinates: ${Number(event.latitude).toFixed(3)}, ${Number(event.longitude).toFixed(3)}`;

        details.append(place, time, depth, coordinates);

        if (event.url) {
            const link = document.createElement("a");
            link.href = event.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "USGS event details";
            details.appendChild(link);
        }

        item.append(magnitude, details);
        container.appendChild(item);
    });
}


function updateEarthquakeMap(events) {
    if (!earthquakeMap) initializeEarthquakeMap();
    if (!earthquakeMap || !earthquakeLayer) return;

    earthquakeLayer.clearLayers();

    events.forEach(event => {
        const lat = Number(event.latitude);
        const lon = Number(event.longitude);
        const magnitude = Number(event.magnitude);

        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

        const marker = L.circleMarker([lat, lon], {
            radius: Math.max(4, Math.min(16, 4 + (magnitude || 0) * 1.5)),
            color: "#35d9ed",
            fillColor: "#398cff",
            fillOpacity: 0.7,
            weight: 2
        });

        marker.bindPopup(`
            <strong>${escapeHTML(event.place || "Earthquake")}</strong><br>
            Magnitude: ${Number.isFinite(magnitude) ? magnitude : "Unknown"}<br>
            Depth: ${Number(event.depth_km).toFixed(1)} km<br>
            ${event.time ? new Date(event.time).toLocaleString() : "Time unavailable"}
        `);

        marker.addTo(earthquakeLayer);
    });
}


function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}


// ---------------- AUTOMATIC REFRESH ----------------

function startAutoRefresh() {
    if (climateTimer) clearInterval(climateTimer);

    climateTimer = setInterval(() => {
        if (selectedCoordinates) loadClimate();
    }, 5 * 60 * 1000);
}


function startEarthquakeRefresh() {
    if (earthquakeTimer) clearInterval(earthquakeTimer);

    earthquakeTimer = setInterval(() => {
        loadEarthquakes();
    }, 60 * 1000);
}


function showError(message) {
    document.getElementById("errorMessage").textContent = message;
}


// ---------------- START SYSTEM ----------------

document.addEventListener("DOMContentLoaded", () => {
    initializeEarthquakeMap();
    loadEarthquakes();
    startEarthquakeRefresh();
    startAutoRefresh();

    document.getElementById("locationSearch")
        .addEventListener("keydown", event => {
            if (event.key === "Enter") searchLocation();
        });
});
