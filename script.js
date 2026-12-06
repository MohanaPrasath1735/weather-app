// ---------- Settings ----------
const API_KEY = "81d59afc3357ac51a4c85430f08e74e5";
const BASE_URL = "https://api.openweathermap.org/data/2.5";

// ---------- Page elements ----------
const form = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const suggestionsList = document.getElementById("suggestions");
const errorBox = document.getElementById("error");
const currentSection = document.getElementById("current");
const cityName = document.getElementById("city-name");
const temperature = document.getElementById("temperature");
const description = document.getElementById("description");
const feels = document.getElementById("feels");
const humidity = document.getElementById("humidity");
const humidityFill = document.getElementById("humidity-fill");
const forecastSection = document.getElementById("forecast-section");
const forecastBox = document.getElementById("forecast");
const scaleMin = document.getElementById("scale-min");
const scaleMax = document.getElementById("scale-max");
const recentSection = document.getElementById("recent");
const recentList = document.getElementById("recent-list");

let debounceTimer;
let activeIndex = -1;
// the place the user picked from the suggestions (has exact coordinates)
let selectedPlace = null;

// ---------- Helpers ----------
function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.hidden = true;
}

// Temperature -> page colour (cold = blue/violet, hot = orange/red)
function setPageColor(temp) {
  const t = Math.max(-10, Math.min(40, temp));
  const hue = 240 - (t + 10) * 4.4;
  const root = document.documentElement;
  root.style.setProperty("--hue", Math.round(hue));
  root.style.setProperty("--sat", "75%");
}

// ---------- Last 5 searches (saved in the browser) ----------
const RECENT_KEY = "hue-recent-searches-v2";

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
}

function saveRecent(place) {
  // remove the same place if it was searched before, then put it first
  const list = loadRecent().filter((item) => item.query !== place.query);
  list.unshift(place);

  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
  } catch {
    // storage blocked: the app still works, it just won't remember
  }
  renderRecent();
}

function renderRecent() {
  const list = loadRecent();
  recentList.innerHTML = "";
  recentSection.hidden = list.length === 0;

  list.forEach((entry) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = entry.query;
    button.addEventListener("click", () => {
      selectedPlace = entry;
      cityInput.value = entry.query;
      form.requestSubmit();
    });
    li.appendChild(button);
    recentList.appendChild(li);
  });
}

// ---------- Search suggestions (Open-Meteo, no key needed) ----------
async function fetchSuggestions(text) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(text)}&count=5&language=en&format=json`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = await response.json();
  return data.results || [];
}

function hideSuggestions() {
  suggestionsList.hidden = true;
  suggestionsList.innerHTML = "";
  activeIndex = -1;
  cityInput.setAttribute("aria-expanded", "false");
}

function chooseSuggestion(item) {
  selectedPlace = {
    query: item.dataset.query,
    name: item.dataset.name,
    country_code: item.dataset.cc,
    lat: Number(item.dataset.lat),
    lon: Number(item.dataset.lon),
  };
  cityInput.value = item.dataset.query;
  hideSuggestions();
  form.requestSubmit();
}

function renderSuggestions(places) {
  suggestionsList.innerHTML = "";
  if (places.length === 0) {
    hideSuggestions();
    return;
  }

  places.forEach((place) => {
    const item = document.createElement("li");
    item.setAttribute("role", "option");
    item.textContent = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
    item.dataset.query = [place.name, place.country_code].filter(Boolean).join(", ");
    item.dataset.name = place.name;
    item.dataset.cc = place.country_code || "";
    item.dataset.lat = place.latitude;
    item.dataset.lon = place.longitude;
    item.addEventListener("mousedown", (event) => {
      event.preventDefault();
      chooseSuggestion(item);
    });
    suggestionsList.appendChild(item);
  });

  suggestionsList.hidden = false;
  cityInput.setAttribute("aria-expanded", "true");
  activeIndex = -1;
}

// ---------- Weather API calls ----------
// "place" has either lat/lon (picked from suggestions) or just a typed query.
// One helper for both endpoints: "weather" (now) and "forecast" (5 days)
async function callApi(endpoint, place) {
  let location;
  if (place.lat !== undefined) {
    location = `lat=${place.lat}&lon=${place.lon}`;
  } else {
    const query = place.query.replace(/\s*,\s*/g, ",");
    location = `q=${encodeURIComponent(query)}`;
  }

  const url = `${BASE_URL}/${endpoint}?${location}&appid=${API_KEY}&units=metric`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`Could not find "${place.query}". Check the spelling or pick a city from the suggestions.`);
    }
    if (response.status === 401) {
      throw new Error("The API key is not active yet. Wait a little and try again.");
    }
    throw new Error("Something went wrong. Please try again.");
  }

  return response.json();
}

// ---------- Show current weather ----------
function showCurrentWeather(data, place) {
  const name = place.name || data.name;
  const country = place.country_code || data.sys.country;

  cityName.textContent = [name, country].filter(Boolean).join(", ");
  temperature.textContent = `${Math.round(data.main.temp)}°C`;
  description.textContent = data.weather[0].description;
  feels.textContent = `Feels like ${Math.round(data.main.feels_like)}°C`;
  humidity.textContent = `${data.main.humidity}%`;
  humidityFill.style.width = `${data.main.humidity}%`;

  setPageColor(data.main.temp);
  currentSection.hidden = false;
}

// ---------- Forecast ----------
// The API sends a reading every 3 hours (40 readings).
// We keep ONE reading per day: the one closest to noon in the city's own time.
function pickDailyReadings(forecast) {
  const offset = forecast.city.timezone; // seconds from UTC
  const days = {};

  forecast.list.forEach((reading) => {
    const local = new Date((reading.dt + offset) * 1000);
    const dateKey = local.toISOString().slice(0, 10); // e.g. "2026-12-08"
    const distanceFromNoon = Math.abs(local.getUTCHours() - 12);

    if (!days[dateKey] || distanceFromNoon < days[dateKey].distance) {
      days[dateKey] = { dateKey, distance: distanceFromNoon, reading };
    }
  });

  return Object.values(days).slice(0, 5);
}

function dayLabel(dateKey, todayKey) {
  if (dateKey === todayKey) return "Today";
  const date = new Date(`${dateKey}T00:00:00Z`);
  return date.toLocaleDateString("en-US", { weekday: "short", day: "numeric", timeZone: "UTC" });
}

function showForecast(forecast) {
  const days = pickDailyReadings(forecast);
  const temps = days.map((day) => day.reading.main.temp);
  const min = Math.min(...temps);
  const max = Math.max(...temps);

  const todayKey = new Date(Date.now() + forecast.city.timezone * 1000)
    .toISOString()
    .slice(0, 10);

  scaleMin.textContent = `${Math.round(min)}°`;
  scaleMax.textContent = `${Math.round(max)}°`;
  forecastBox.innerHTML = "";

  days.forEach((day) => {
    const temp = day.reading.main.temp;
    // position on the ruler: 5% (coldest) to 95% (hottest)
    const ratio = max === min ? 0.5 : (temp - min) / (max - min);
    const position = 5 + ratio * 90;

    const row = document.createElement("div");
    row.className = "day-row";

    const name = document.createElement("div");
    name.className = "day-name";
    name.textContent = dayLabel(day.dateKey, todayKey);

    const desc = document.createElement("span");
    desc.className = "day-desc";
    desc.textContent = day.reading.weather[0].description;
    name.appendChild(desc);

    const track = document.createElement("div");
    track.className = "track";
    const dot = document.createElement("div");
    dot.className = "dot";
    dot.style.left = `${position}%`;
    track.appendChild(dot);

    const tempText = document.createElement("div");
    tempText.className = "day-temp";
    tempText.textContent = `${Math.round(temp)}°`;

    row.append(name, track, tempText);
    forecastBox.appendChild(row);
  });

  forecastSection.hidden = false;
}

// ---------- Events ----------
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const typed = cityInput.value.trim();
  if (!typed) return;

  hideSuggestions();
  clearError();

  try {
    let place;

    if (selectedPlace && selectedPlace.query === typed) {
      // user picked a suggestion: we already have exact coordinates
      place = selectedPlace;
    } else {
      // user typed and pressed Search: look the place up first
      const matches = await fetchSuggestions(typed);
      if (matches.length > 0) {
        const m = matches[0];
        place = {
          query: [m.name, m.country_code].filter(Boolean).join(", "),
          name: m.name,
          country_code: m.country_code,
          lat: m.latitude,
          lon: m.longitude,
        };
      } else {
        // not found there: let OpenWeatherMap try the plain name
        place = { query: typed };
      }
    }

    // both calls run together, so the page loads faster
    const [current, forecast] = await Promise.all([
      callApi("weather", place),
      callApi("forecast", place),
    ]);
    showCurrentWeather(current, place);
    showForecast(forecast);

    // remember this search (with coordinates, so clicking it works later)
    saveRecent({
      query: place.lat !== undefined
        ? place.query
        : `${current.name}, ${current.sys.country}`,
      name: place.name || current.name,
      country_code: place.country_code || current.sys.country,
      lat: place.lat !== undefined ? place.lat : current.coord.lat,
      lon: place.lon !== undefined ? place.lon : current.coord.lon,
    });
  } catch (error) {
    currentSection.hidden = true;
    forecastSection.hidden = true;
    showError(error.message);
  }
});

cityInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  const text = cityInput.value.trim();

  if (text.length < 2) {
    hideSuggestions();
    return;
  }

  debounceTimer = setTimeout(async () => {
    try {
      const places = await fetchSuggestions(text);
      if (text === cityInput.value.trim()) {
        renderSuggestions(places);
      }
    } catch {
      hideSuggestions();
    }
  }, 200);
});

cityInput.addEventListener("keydown", (event) => {
  const items = suggestionsList.querySelectorAll("li");
  if (suggestionsList.hidden || items.length === 0) return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeIndex = (activeIndex + 1) % items.length;
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeIndex = (activeIndex - 1 + items.length) % items.length;
  } else if (event.key === "Enter" && activeIndex >= 0) {
    event.preventDefault();
    chooseSuggestion(items[activeIndex]);
    return;
  } else if (event.key === "Escape") {
    hideSuggestions();
    return;
  } else {
    return;
  }

  items.forEach((item, index) => {
    item.classList.toggle("active", index === activeIndex);
  });
});

// show earlier searches when the page opens
renderRecent();