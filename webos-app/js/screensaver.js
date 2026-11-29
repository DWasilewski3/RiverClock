// Blocks the LG system screensaver while RiverClock is in front.
// WebOSServiceBridge exists only inside a webOS app. A desktop browser no-ops.

var rcScreenBridge = null;

function rcLunaCall(uri, payload) {
  var Bridge = window.WebOSServiceBridge || window.PalmServiceBridge;
  if (!Bridge) return;
  try {
    var oneShot = new Bridge();
    oneShot.onservicecallback = function () {};
    oneShot.call(uri, JSON.stringify(payload));
  } catch (err) {
    // A refused Luna call leaves the stock screensaver in place.
  }
}

function rcBlockScreenSaver() {
  var Bridge = window.WebOSServiceBridge || window.PalmServiceBridge;
  if (!Bridge) return;
  try {
    rcScreenBridge = new Bridge();
    rcScreenBridge.onservicecallback = function (msg) {
      var data = {};
      try {
        data = JSON.parse(msg);
      } catch (err) {
        return;
      }
      if (!data.timestamp) return;
      if (data.state && data.state !== "Active") return;
      rcLunaCall("luna://com.webos.service.tvpower/power/responseScreenSaverRequest", {
        clientName: "RiverClock",
        ack: false,
        timestamp: data.timestamp
      });
    };
    rcScreenBridge.call(
      "luna://com.webos.service.tvpower/power/registerScreenSaverRequest",
      JSON.stringify({ subscribe: true, clientName: "RiverClock" })
    );
  } catch (err) {
    rcScreenBridge = null;
  }
}
