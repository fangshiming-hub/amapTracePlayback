import { AMapTracePlayer } from "/dist/index.js";

const scenarios = {
  distance: {
    label: "按距离示例",
    options: {
      mode: "distance",
      durationMs: 12000,
      points: [
        [116.397428, 39.90923],
        [116.398521, 39.909985],
        [116.400102, 39.910651],
        [116.401933, 39.911245],
        [116.403618, 39.912166],
        [116.405202, 39.913017]
      ]
    }
  },
  time: {
    label: "按时长示例",
    options: {
      mode: "time",
      singleDuration: 1200,
      points: [
        { lng: 116.397428, lat: 39.90923, duration: 800 },
        { lng: 116.398521, lat: 39.909985 },
        { lng: 116.400102, lat: 39.910651, duration: 1800 },
        { lng: 116.401933, lat: 39.911245 },
        { lng: 116.403618, lat: 39.912166, duration: 900 },
        { lng: 116.405202, lat: 39.913017 }
      ]
    }
  }
};

const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");
const eventLogEl = document.getElementById("event-log");
const clearLogEl = document.getElementById("clear-log");
const scenarioDistanceEl = document.getElementById("scenario-distance");
const scenarioTimeEl = document.getElementById("scenario-time");
const eventLogs = [];

const AMap = await loadAMap(window.__AMAP_JSAPI_KEY__);
const initialPath = normalizePath(scenarios.distance.options.points);

const map = new AMap.Map("map", {
  zoom: 16,
  center: initialPath[0],
  viewMode: "3D"
});

const remainingPolyline = new AMap.Polyline({
  path: initialPath,
  strokeColor: "#86a896",
  strokeOpacity: 0.55,
  strokeWeight: 10,
  lineJoin: "round"
});

const passedPolyline = new AMap.Polyline({
  path: [initialPath[0]],
  strokeColor: "#0f6d4f",
  strokeWeight: 10,
  lineJoin: "round",
  showDir: true
});

const marker = new AMap.Marker({
  position: initialPath[0],
  anchor: "center",
  icon: "https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png",
  offset: new AMap.Pixel(-6, -16)
});

map.add([remainingPolyline, passedPolyline, marker]);
map.setFitView([remainingPolyline]);

let currentScenarioKey = "distance";
let player = createPlayer(currentScenarioKey);

scenarioDistanceEl.addEventListener("click", () => switchScenario("distance"));
scenarioTimeEl.addEventListener("click", () => switchScenario("time"));

document.getElementById("play").addEventListener("click", () => player.play());
document.getElementById("pause").addEventListener("click", () => player.pause());
document.getElementById("resume").addEventListener("click", () => player.resume());
document.getElementById("reset").addEventListener("click", () => player.reset());
document.getElementById("stop").addEventListener("click", () => player.stop());
clearLogEl.addEventListener("click", () => {
  eventLogs.length = 0;
  renderLog();
});

for (const button of document.querySelectorAll("[data-rate]")) {
  button.addEventListener("click", () => {
    player.setPlaybackRate(Number(button.dataset.rate));
    appendLog(`rate:${player.getPlaybackRate()}x`, player.getSnapshot());
    renderStatus(player.getSnapshot(), `rate -> ${player.getPlaybackRate()}x`);
  });
}

progressEl.addEventListener("input", () => {
  player.seek(Number(progressEl.value) / 1000);
});

renderStatus(player.getSnapshot(), "ready");
renderLog();
updateScenarioButtons();

function switchScenario(nextScenarioKey) {
  if (nextScenarioKey === currentScenarioKey) {
    return;
  }

  player.destroy();
  currentScenarioKey = nextScenarioKey;
  player = createPlayer(currentScenarioKey);
  appendLog(`scenario:${scenarios[currentScenarioKey].label}`, player.getSnapshot());
  renderStatus(player.getSnapshot(), `切换到${scenarios[currentScenarioKey].label}`);
  updateScenarioButtons();
}

function createPlayer(scenarioKey) {
  const scenario = scenarios[scenarioKey];
  const path = normalizePath(scenario.options.points);

  remainingPolyline.setPath(path);
  passedPolyline.setPath([path[0]]);
  marker.setPosition(path[0]);
  map.setCenter(path[0]);
  map.setFitView([remainingPolyline]);

  const nextPlayer = new AMapTracePlayer({
    map,
    marker,
    follow: true,
    passedPolyline,
    remainingPolyline,
    playbackRate: 1,
    autoRotate: false,
    ...scenario.options
  });

  nextPlayer.on("tick", (snapshot) => {
    renderStatus(snapshot);
  });

  for (const eventName of ["play", "pause", "resume", "reset", "stop"]) {
    nextPlayer.on(eventName, (snapshot) => {
      appendLog(eventName, snapshot);
      renderStatus(snapshot, eventName);
    });
  }

  nextPlayer.on("finish", (snapshot) => {
    appendLog("finish", snapshot);
    renderStatus(snapshot, "finish");
  });

  nextPlayer.on("point", ({ index, snapshot }) => {
    appendLog(`point:${index}`, snapshot);
    renderStatus(snapshot, `passed point ${index}`);
  });

  return nextPlayer;
}

function renderStatus(snapshot, note = "") {
  progressEl.value = String(Math.round(snapshot.progress * 1000));
  statusEl.textContent = [
    `scenario: ${scenarios[currentScenarioKey].label}`,
    `mode: ${scenarios[currentScenarioKey].options.mode}`,
    `state: ${player.getState()}`,
    `progress: ${(snapshot.progress * 100).toFixed(1)}%`,
    `elapsed: ${Math.round(snapshot.elapsedMs)}ms / ${snapshot.durationMs}ms`,
    `rate: ${player.getPlaybackRate()}x`,
    `position: ${snapshot.lng.toFixed(6)}, ${snapshot.lat.toFixed(6)}`,
    note ? `event: ${note}` : "event: -"
  ].join("\n");
}

function appendLog(name, snapshot) {
  const line = [
    formatTime(),
    scenarios[currentScenarioKey].label,
    name,
    `state=${player.getState()}`,
    `progress=${(snapshot.progress * 100).toFixed(1)}%`,
    `point=${snapshot.pointIndex}`
  ].join(" | ");
  eventLogs.unshift(line);
  if (eventLogs.length > 12) {
    eventLogs.length = 12;
  }
  renderLog();
}

function renderLog() {
  eventLogEl.textContent = eventLogs.length > 0 ? eventLogs.join("\n") : "waiting for events...";
}

function updateScenarioButtons() {
  scenarioDistanceEl.classList.toggle("active", currentScenarioKey === "distance");
  scenarioDistanceEl.classList.toggle("ghost", currentScenarioKey !== "distance");
  scenarioTimeEl.classList.toggle("active", currentScenarioKey === "time");
  scenarioTimeEl.classList.toggle("ghost", currentScenarioKey !== "time");
}

function normalizePath(points) {
  return points.map((point) => Array.isArray(point) ? point : [point.lng, point.lat]);
}

function formatTime() {
  const now = new Date();
  return now.toLocaleTimeString("zh-CN", { hour12: false });
}

function loadAMap(key) {
  if (!key) {
    throw new Error("Missing AMAP_JSAPI_KEY.");
  }

  if (window.AMap) {
    return Promise.resolve(window.AMap);
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
    script.async = true;
    script.onload = () => resolve(window.AMap);
    script.onerror = () => reject(new Error("Failed to load AMap JSAPI."));
    document.head.appendChild(script);
  });
}
