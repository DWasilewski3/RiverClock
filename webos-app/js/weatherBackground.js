// Atmospheric background from the current Open-Meteo code and day/night flag.
// A low-opacity gradient only; the dark stage still carries the text.

// Each gradient fades back to the stage color. The lightest forecast and
// footer text sits low on the screen, and a bright stop there drops it
// below the flat theme's contrast.
var RC_WEATHER_GRADIENTS = {
  clear: {
    day: "linear-gradient(180deg, #14304c 0%, #1c5278 32%, #3a3424 56%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #101428 0%, #1c2868 42%, #241c58 64%, #0b0f14 82%)"
  },
  partlyCloudy: {
    day: "linear-gradient(180deg, #1e3a4e 0%, #34566e 36%, #3c4650 58%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #121624 0%, #243868 48%, #0b0f14 80%)"
  },
  overcast: {
    day: "linear-gradient(180deg, #323a42 0%, #46505a 42%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #14181e 0%, #4a525c 48%, #0b0f14 80%)"
  },
  fog: {
    day: "linear-gradient(180deg, #3a444c 0%, #4a565f 40%, #0b0f14 76%)",
    night: "linear-gradient(180deg, #1a1e24 0%, #525a64 46%, #0b0f14 78%)"
  },
  drizzle: {
    day: "linear-gradient(180deg, #1a3040 0%, #2a4456 40%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #10161e 0%, #2c4458 48%, #0b0f14 80%)"
  },
  rain: {
    day: "linear-gradient(180deg, #152838 0%, #264858 40%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #0e141c 0%, #1e4460 48%, #0b0f14 80%)"
  },
  freezingRain: {
    day: "linear-gradient(180deg, #1c3040 0%, #2c4454 34%, #3a4c5c 56%, #0b0f14 78%)",
    night: "linear-gradient(180deg, #101820 0%, #244860 48%, #0b0f14 80%)"
  },
  snow: {
    day: "linear-gradient(180deg, #2c3a48 0%, #455868 40%, #0b0f14 76%)",
    night: "linear-gradient(180deg, #161c24 0%, #3a4c60 48%, #0b0f14 80%)"
  },
  thunderstorm: {
    day: "linear-gradient(180deg, #1a1020 0%, #4a3060 42%, #301828 64%, #0b0f14 82%)",
    night: "linear-gradient(180deg, #180c16 0%, #502050 50%, #0b0f14 82%)"
  }
};

function rcWeatherGroup(code) {
  if (code === undefined || code === null || code === "") return "";
  var n = Number(code);
  if (!isFinite(n) || n < 0) return "";
  if (n <= 1) return "clear";
  if (n === 2) return "partlyCloudy";
  if (n === 3) return "overcast";
  if (n === 45 || n === 48) return "fog";
  if (n >= 51 && n <= 57) return "drizzle";
  if (n >= 61 && n <= 65) return "rain";
  if (n === 66 || n === 67) return "freezingRain";
  if ((n >= 71 && n <= 77) || n === 85 || n === 86) return "snow";
  if (n >= 80 && n <= 82) return "rain";
  if (n >= 95 && n <= 99) return "thunderstorm";
  return "";
}

// Summer a little stronger, winter a little quieter. 0.16 is the floor:
// below that the tint disappears into the stage color.
function rcSeasonalOpacity(month) {
  if (month === 10 || month === 11 || month === 0 || month === 1) return 0.16;
  if (month >= 4 && month <= 7) return 0.22;
  return 0.19;
}

function rcDetroitMonthIndex(ms) {
  var zone = (typeof RC_CONFIG !== "undefined" && RC_CONFIG.timeZone) || "America/Detroit";
  try {
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      month: "numeric"
    }).formatToParts(new Date(ms));
    var i;
    for (i = 0; i < parts.length; i += 1) {
      if (parts[i].type === "month") return Number(parts[i].value) - 1;
    }
  } catch (err) {
    // Fall through to the runtime clock if the TV rejects the time zone.
  }
  return new Date(ms).getMonth();
}

function rcUpdateWeatherBackground(data) {
  var el = document.getElementById("weather-bg");
  if (!el) return;
  var group = data ? rcWeatherGroup(data.code) : "";
  var palette = group ? RC_WEATHER_GRADIENTS[group] : null;
  if (!palette) {
    el.style.background = "";
    el.style.opacity = "0";
    return;
  }
  var daytime = Number(data.isDay) === 1;
  el.style.background = daytime ? palette.day : palette.night;
  el.style.opacity = String(rcSeasonalOpacity(rcDetroitMonthIndex(Date.now())));
}
