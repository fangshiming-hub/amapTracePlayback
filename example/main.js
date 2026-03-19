import { AMapTracePlayer } from "/dist/index.js";

const tracePoints = [
  [116.397428, 39.90923],
  [116.398521, 39.909985],
  [116.400102, 39.910651],
  [116.401933, 39.911245],
  [116.403618, 39.912166],
  [116.405202, 39.913017]
];

const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");
const eventLogEl = document.getElementById("event-log");
const clearLogEl = document.getElementById("clear-log");
const eventLogs = [];

const AMap = await loadAMap(window.__AMAP_JSAPI_KEY__);

const map = new AMap.Map("map", {
  zoom: 16,
  center: tracePoints[0],
  viewMode: "3D"
});

const remainingPolyline = new AMap.Polyline({
  path: tracePoints,
  strokeColor: "#86a896",
  strokeOpacity: 0.55,
  strokeWeight: 10,
  lineJoin: "round"
});

const passedPolyline = new AMap.Polyline({
  path: [tracePoints[0]],
  strokeColor: "#0f6d4f",
  strokeWeight: 10,
  lineJoin: "round",
  showDir: true
});

const marker = new AMap.Marker({
  position: tracePoints[0],
  anchor: "center",
  icon: "https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png",
  offset: new AMap.Pixel(-6, -16)
});

map.add([remainingPolyline, passedPolyline, marker]);
map.setFitView([remainingPolyline]);

const player = new AMapTracePlayer({
  map,
  marker,
  follow: true,
  passedPolyline,
  remainingPolyline,
  points: tracePoints,
  mode: "distance",
  durationMs: 12000,
  playbackRate: 1,
  autoRotate: false
});

player.on("tick", (snapshot) => {
  renderStatus(snapshot);
});

for (const eventName of ["play", "pause", "resume", "reset", "stop"]) {
  player.on(eventName, (snapshot) => {
    appendLog(eventName, snapshot);
    renderStatus(snapshot, eventName);
  });
}

player.on("finish", (snapshot) => {
  appendLog("finish", snapshot);
  renderStatus(snapshot, "finish");
});

player.on("point", ({ index, snapshot }) => {
  appendLog(`point:${index}`, snapshot);
  renderStatus(snapshot, `passed point ${index}`);
});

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

function renderStatus(snapshot, note = "") {
  progressEl.value = String(Math.round(snapshot.progress * 1000));
  statusEl.textContent = [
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
