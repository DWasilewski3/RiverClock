function rcParseWeather(body) {
  if (body === undefined || body === null || body === "") {
    return { ok: false, error: "Empty body" };
  }
  var parsed = body;
  if (typeof body === "string") {
    try {
      parsed = JSON.parse(body);
    } catch (err) {
      return { ok: false, error: "Malformed JSON" };
    }
  }
  if (!parsed || typeof parsed !== "object" || !parsed.current) {
    return { ok: false, error: "Missing current weather" };
  }
  var current = parsed.current;
  var forecast = [];
  var daily = parsed.daily;
  if (daily && daily.time && daily.time.length) {
    for (var i = 0; i < daily.time.length; i += 1) {
      forecast.push({
        date: daily.time[i],
        code: daily.weather_code[i],
        high: daily.temperature_2m_max[i],
        low: daily.temperature_2m_min[i],
        precip: daily.precipitation_probability_max[i]
      });
    }
  }
  return {
    ok: true,
    error: "",
    data: {
      temperature: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      code: current.weather_code,
      condition: rcWeatherText(current.weather_code),
      wind: current.wind_speed_10m,
      isDay: current.is_day,
      observedAt: current.time,
      forecast: forecast
    }
  };
}

function rcRenderWeather(data, stale) {
  var temp = document.getElementById("weather-temp");
  var feels = document.getElementById("weather-feels");
  var condition = document.getElementById("weather-condition");
  var wind = document.getElementById("weather-wind");
  var staleEl = document.getElementById("weather-stale");
  var forecast = document.getElementById("forecast");
  if (stale) staleEl.removeAttribute("hidden");
  else staleEl.setAttribute("hidden", "");
  if (!data) {
    temp.textContent = "--";
    feels.textContent = "";
    condition.textContent = "No weather data";
    wind.textContent = "";
    forecast.textContent = "";
    return;
  }
  temp.textContent = rcFormatNumber(data.temperature, 0) + "°";
  feels.textContent = "Feels " + rcFormatNumber(data.feelsLike, 0) + "°";
  condition.textContent = data.condition || "";
  wind.textContent = "Wind " + rcFormatNumber(data.wind, 0) + " mph";
  forecast.textContent = "";
  var days = data.forecast || [];
  var count = days.length > 5 ? 5 : days.length;
  for (var i = 0; i < count; i += 1) {
    var day = days[i];
    var col = document.createElement("div");
    var title = document.createElement("div");
    title.className = "day-title";
    title.textContent = rcShortWeekdayFromIsoDate(day.date);
    var temps = document.createElement("div");
    temps.className = "day-temps";
    temps.textContent = rcFormatNumber(day.high, 0) + "° / " + rcFormatNumber(day.low, 0) + "°";
    var precip = document.createElement("div");
    precip.className = "day-precip";
    precip.textContent = rcFormatNumber(day.precip, 0) + "%";
    col.appendChild(title);
    col.appendChild(temps);
    col.appendChild(precip);
    forecast.appendChild(col);
  }
}
