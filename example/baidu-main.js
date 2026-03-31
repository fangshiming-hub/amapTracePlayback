import { TracePlayer } from "/dist/index.js";

// 加载百度地图 AK 环境变量
await import("/baidu-env.js");

// ==================== 配置区域 ====================
const BAIDU_MAP_AK = window.__BAIDU_MAP_AK__ || "";

// 示例数据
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

// ==================== DOM 元素 ====================
const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");
const eventLogEl = document.getElementById("event-log");
const clearLogEl = document.getElementById("clear-log");
const scenarioDistanceEl = document.getElementById("scenario-distance");
const scenarioTimeEl = document.getElementById("scenario-time");
const eventLogs = [];

// ==================== 初始化地图 ====================
let map, marker, passedPolyline, remainingPolyline;

async function initMap() {
  if (!BAIDU_MAP_AK) {
    throw new Error(
      "Missing BAIDU_MAP_AK. 请在 .env 文件中设置 BAIDU_MAP_AK，或直接在 baidu-main.js 中填写 AK"
    );
  }

  await loadBaiduMap(BAIDU_MAP_AK);

  // 转换初始路径为百度坐标
  const initialPath = normalizePath(scenarios.distance.options.points).map(
    ([lng, lat]) => new window.BMap.Point(lng, lat)
  );

  // 创建地图
  map = new window.BMap.Map("map");
  map.centerAndZoom(initialPath[0], 16);
  map.enableScrollWheelZoom();

  // 创建覆盖物
  remainingPolyline = new window.BMap.Polyline(initialPath, {
    strokeColor: "#86a896",
    strokeOpacity: 0.55,
    strokeWeight: 10
  });

  passedPolyline = new window.BMap.Polyline([initialPath[0]], {
    strokeColor: "#0f6d4f",
    strokeWeight: 10,
    strokeOpacity: 0.9
  });

  marker = new window.BMap.Marker(initialPath[0], {
    title: "当前位置"
  });

  // 添加覆盖物到地图
  map.addOverlay(remainingPolyline);
  map.addOverlay(passedPolyline);
  map.addOverlay(marker);

  // 自适应视野
  map.setViewport(initialPath);
}

// ==================== 播放器管理 ====================
let currentScenarioKey = "distance";
let player = null;
let unsubscribeFns = [];

function createPlayer(scenarioKey) {
  const scenario = scenarios[scenarioKey];
  const path = normalizePath(scenario.options.points);
  const baiduPath = path.map(([lng, lat]) => new window.BMap.Point(lng, lat));

  // 重置覆盖物状态
  remainingPolyline.setPath(baiduPath);
  passedPolyline.setPath([baiduPath[0]]);
  marker.setPosition(baiduPath[0]);
  map.setViewport(baiduPath);

  // 清理旧的事件订阅
  unsubscribeFns.forEach(fn => fn());
  unsubscribeFns = [];

  // 创建核心播放器（无地图依赖）
  const newPlayer = new TracePlayer({
    playbackRate: 1,
    autoRotate: false,
    ...scenario.options
  });

  // 订阅 tick 事件 - 更新地图
  const unsubscribeTick = newPlayer.on("tick", (snapshot) => {
    const point = new window.BMap.Point(snapshot.lng, snapshot.lat);

    // 更新标记位置
    marker.setPosition(point);

    // 更新方向（百度地图使用 setRotation）
    if (marker.setRotation) {
      marker.setRotation(snapshot.heading);
    }

    // 更新已行驶和剩余路径
    updatePolylines(snapshot, point, baiduPath);

    // 更新 UI
    renderStatus(snapshot);
  });
  unsubscribeFns.push(unsubscribeTick);

  // 订阅其他事件
  for (const eventName of ["play", "pause", "resume", "reset", "stop"]) {
    const unsubscribe = newPlayer.on(eventName, (snapshot) => {
      appendLog(eventName, snapshot);
      renderStatus(snapshot, eventName);
    });
    unsubscribeFns.push(unsubscribe);
  }

  const unsubscribeFinish = newPlayer.on("finish", (snapshot) => {
    appendLog("finish", snapshot);
    renderStatus(snapshot, "finish");
  });
  unsubscribeFns.push(unsubscribeFinish);

  const unsubscribePoint = newPlayer.on("point", ({ index, snapshot }) => {
    appendLog(`point:${index}`, snapshot);
    renderStatus(snapshot, `passed point ${index}`);
  });
  unsubscribeFns.push(unsubscribePoint);

  return newPlayer;
}

function updatePolylines(snapshot, currentPoint, fullPath) {
  const pathCount = fullPath.length;
  if (pathCount === 0) return;

  const clampedIndex = Math.min(Math.max(snapshot.pointIndex, 0), pathCount - 1);

  // 已行驶路径：从开始到当前点
  const passedPath = [
    ...fullPath.slice(0, clampedIndex + 1),
    currentPoint
  ];

  // 剩余路径：从当前点到终点
  const remainingPath = [
    currentPoint,
    ...fullPath.slice(clampedIndex + 1)
  ];

  passedPolyline.setPath(dedupePath(passedPath));
  remainingPolyline.setPath(dedupePath(remainingPath));
}

// ==================== 事件绑定 ====================
async function init() {
  try {
    await initMap();

    player = createPlayer(currentScenarioKey);

    // 场景切换
    scenarioDistanceEl.addEventListener("click", () => switchScenario("distance"));
    scenarioTimeEl.addEventListener("click", () => switchScenario("time"));

    // 播放控制
    document.getElementById("play").addEventListener("click", () => player.play());
    document.getElementById("pause").addEventListener("click", () => player.pause());
    document.getElementById("resume").addEventListener("click", () => player.resume());
    document.getElementById("reset").addEventListener("click", () => player.reset());
    document.getElementById("stop").addEventListener("click", () => player.stop());

    // 倍速控制
    for (const button of document.querySelectorAll("[data-rate]")) {
      button.addEventListener("click", () => {
        const rate = Number(button.dataset.rate);
        player.setPlaybackRate(rate);

        // 更新按钮状态
        document.querySelectorAll("[data-rate]").forEach(btn => btn.classList.remove("active"));
        button.classList.add("active");

        appendLog(`rate:${rate}x`, player.getSnapshot());
        renderStatus(player.getSnapshot(), `rate -> ${rate}x`);
      });
    }

    // 进度控制
    progressEl.addEventListener("input", () => {
      player.seek(Number(progressEl.value) / 1000);
    });

    // 清空日志
    clearLogEl.addEventListener("click", () => {
      eventLogs.length = 0;
      renderLog();
    });

    renderStatus(player.getSnapshot(), "ready");
    renderLog();
    updateScenarioButtons();

  } catch (error) {
    statusEl.textContent = `错误: ${error.message}`;
    console.error(error);
  }
}

function switchScenario(nextScenarioKey) {
  if (nextScenarioKey === currentScenarioKey) {
    return;
  }

  // 清理旧播放器
  player.destroy();
  unsubscribeFns.forEach(fn => fn());
  unsubscribeFns = [];

  currentScenarioKey = nextScenarioKey;
  player = createPlayer(currentScenarioKey);

  appendLog(`scenario:${scenarios[currentScenarioKey].label}`, player.getSnapshot());
  renderStatus(player.getSnapshot(), `切换到${scenarios[currentScenarioKey].label}`);
  updateScenarioButtons();
}

// ==================== UI 渲染 ====================
function renderStatus(snapshot, note = "") {
  if (!snapshot) return;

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

// ==================== 工具函数 ====================
function normalizePath(points) {
  return points.map(point =>
    Array.isArray(point) ? point : [point.lng, point.lat]
  );
}

function dedupePath(path) {
  const result = [];
  for (const point of path) {
    const prev = result[result.length - 1];
    if (!prev || prev.lng !== point.lng || prev.lat !== point.lat) {
      result.push(point);
    }
  }
  return result;
}

function formatTime() {
  const now = new Date();
  return now.toLocaleTimeString("zh-CN", { hour12: false });
}

function loadBaiduMap(ak) {
  return new Promise((resolve, reject) => {
    // 检查是否已经加载
    if (window.BMap && window.BMap.Map) {
      resolve();
      return;
    }

    // 使用普通版 API (v=3.0) - 更稳定
    const script = document.createElement("script");
    script.src = `https://api.map.baidu.com/api?v=3.0&ak=${ak}&callback=_baiduMapCallback`;
    script.async = true;
    script.onerror = () => reject(new Error("Failed to load Baidu Map API."));

    window._baiduMapCallback = () => {
      resolve();
      delete window._baiduMapCallback;
    };

    document.head.appendChild(script);
  });
}

// 启动
init();
