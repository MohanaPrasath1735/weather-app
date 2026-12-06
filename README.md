# Hue | Weather by colour

A weather app built with plain JavaScript. Search a city to see its temperature,
humidity and a 5-day forecast. One side of the page changes colour to match the
temperature: cold places turn blue, warm places turn orange.

**Live site:** https://mohanaprasath1735.github.io/weather-app/

## Features
- City search with suggestions as you type
- Current temperature, "feels like" and humidity (with a humidity bar)
- 5-day forecast shown as a temperature ruler
- Clear error message for a wrong city name
- Last 5 searches saved in the browser (click one to search again)
- Split-screen layout where one side changes colour with the temperature
- Responsive layout for mobile and desktop
- Keyboard support for suggestions (arrow keys, Enter, Esc)

## How the API calls work

The app uses the free [OpenWeatherMap](https://openweathermap.org/api) API.
When the user searches, the app sends two requests at the same time using
`fetch()` and `Promise.all()`, so the page loads faster.

**1. Current weather**
```
GET https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={API_KEY}&units=metric
```
Returns the temperature (`main.temp`), feels-like (`main.feels_like`),
humidity (`main.humidity`) and a short description (`weather[0].description`).

**2. 5-day forecast**
```
GET https://api.openweathermap.org/data/2.5/forecast?lat={lat}&lon={lon}&appid={API_KEY}&units=metric
```
Returns a reading every 3 hours (40 readings). The app keeps one reading per day,
the one closest to noon in the city's local time, and draws it on the ruler.

**Parameters**
- `lat`, `lon`: the location's coordinates
- `q`: the city name (used only if coordinates are not available)
- `appid`: the API key
- `units=metric`: temperature in Celsius

**Error handling**
- `404`: city not found, so the app shows "Could not find ..."
- `401`: invalid or inactive API key
- Any other failure: a general error message
- Errors are caught with `try/catch` and shown in a red message box

## City suggestions

Suggestions come from the free Open-Meteo geocoding API
(`geocoding-api.open-meteo.com`), which needs no key. It returns the place name,
state, country and coordinates.

When a place is picked (or typed and searched), its coordinates are sent to
OpenWeatherMap, so small towns work too. Requests are debounced (the app waits
200 ms after the last key press) to avoid calling the API on every letter.

## Recent searches

The last 5 searches are stored in the browser with `localStorage`. Searching the
same place again moves it to the top instead of adding a duplicate.

## Page colour

The temperature is converted to a colour hue (cold = blue/violet, hot = orange/red)
and saved in the CSS variable `--hue`. The side panel, text colours and forecast
dots all use that variable, so they change together.

## Built with
- HTML5, CSS3 (custom properties, Grid, Flexbox), JavaScript (async/await, fetch)
- OpenWeatherMap API, Open-Meteo Geocoding API
- GitHub Pages

## Run locally
1. Clone the repo
2. Get a free API key from OpenWeatherMap
3. Put the key in `script.js` (`API_KEY`)
4. Open the folder in VS Code and start Live Server

## Note on the API key
This is a front-end only project, so the API key is visible in `script.js`.
It is a free key. For a real product the key should be kept on a server.