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
        precip: daily.precipitation_probability_max[i],
        sunrise: daily.sunrise ? daily.sunrise[i] : null,
        sunset: daily.sunset ? daily.sunset[i] : null
      });
    }
  }
  var hourly = [];
  var hours = parsed.hourly;
  if (hours && hours.time && hours.time.length) {
    var limit = hours.time.length > 24 ? 24 : hours.time.length;
    for (var h = 0; h < limit; h += 1) {
      hourly.push({
        time: hours.time[h],
        rain: hours.rain ? hours.rain[h] : 0,
        showers: hours.showers ? hours.showers[h] : 0,
        snow: hours.snowfall ? hours.snowfall[h] : 0,
        precip: hours.precipitation ? hours.precipitation[h] : null,
        temp: hours.temperature_2m ? hours.temperature_2m[h] : null,
        wind: hours.wind_speed_10m ? hours.wind_speed_10m[h] : null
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
      uv: current.uv_index,
      observedAt: current.time,
      forecast: forecast,
      hourly: hourly
    }
  };
}

function rcPrecipSeries(data) {
  if (data && data.hourly && data.hourly.length) {
    var series = [];
    for (var i = 0; i < data.hourly.length; i += 1) {
      var row = data.hourly[i];
      var type = rcPrecipType(row.rain, row.showers, row.snow);
      var amount = Number(row.precip);
      if (!isFinite(amount) || amount < 0) {
        amount = (Number(row.rain) || 0) + (Number(row.showers) || 0) + (Number(row.snow) || 0);
      }
      series.push({
        time: row.time,
        amount: amount,
        type: type,
        temp: row.temp,
        wind: row.wind
      });
    }
    return { mode: "hourly", series: series };
  }
  var daily = [];
  var days = (data && data.forecast) || [];
  var count = days.length > 5 ? 5 : days.length;
  for (var d = 0; d < count; d += 1) {
    var day = days[d];
    var dayType = rcCodePrecipType(day.code);
    var chance = Number(day.precip);
    if (!isFinite(chance) || chance < 0) chance = dayType === "none" ? 0 : 15;
    daily.push({ time: day.date, amount: chance, type: dayType });
  }
  return { mode: "daily", series: daily };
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
    rcRenderPrecip(null);
    if (typeof rcRenderMoon === "function") rcRenderMoon(Date.now());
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
  rcRenderPrecip(data);
  if (typeof rcRenderMoon === "function") rcRenderMoon(Date.now());
}

function rcRenderPrecip(data) {
  var chart = document.getElementById("precip-chart");
  var legend = document.getElementById("precip-legend");
  var built = rcPrecipSeries(data);
  rcRenderPrecipChart(chart, legend, built.series, built.mode);
}
