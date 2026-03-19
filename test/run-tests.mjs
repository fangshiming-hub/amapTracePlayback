import assert from "node:assert/strict";

import { AMapTracePlayer, TracePlayer } from "../dist/index.js";

class FakeClock {
  constructor() {
    this.now = 0;
    this.nextId = 1;
    this.queue = new Map();
    this.originalPerformance = globalThis.performance;
    this.originalRAF = globalThis.requestAnimationFrame;
    this.originalCAF = globalThis.cancelAnimationFrame;

    Object.defineProperty(globalThis, "performance", {
      configurable: true,
      value: { now: () => this.now }
    });

    globalThis.requestAnimationFrame = (callback) => {
      const id = this.nextId++;
      this.queue.set(id, callback);
      return id;
    };

    globalThis.cancelAnimationFrame = (id) => {
      this.queue.delete(id);
    };
  }

  step(ms) {
    this.now += ms;
    const entries = [...this.queue.entries()];
    this.queue.clear();
    for (const [, callback] of entries) {
      callback(this.now);
    }
  }

  restore() {
    Object.defineProperty(globalThis, "performance", {
      configurable: true,
      value: this.originalPerformance
    });

    if (this.originalRAF) {
      globalThis.requestAnimationFrame = this.originalRAF;
    } else {
      delete globalThis.requestAnimationFrame;
    }

    if (this.originalCAF) {
      globalThis.cancelAnimationFrame = this.originalCAF;
    } else {
      delete globalThis.cancelAnimationFrame;
    }
  }
}

const tests = [];

function run(name, fn) {
  tests.push({ name, fn });
}

run("distance mode supports seek and clamps progress", () => {
  const player = new TracePlayer({
    points: [
      [116.397428, 39.90923],
      [116.398428, 39.91023],
      [116.399428, 39.91123]
    ],
    mode: "distance",
    durationMs: 1000
  });

  assert.equal(player.getDuration(), 1000);

  player.seek(0.25);
  let snapshot = player.getSnapshot();
  assert.equal(snapshot.elapsedMs, 250);
  assert.equal(snapshot.progress, 0.25);

  player.seek(2);
  snapshot = player.getSnapshot();
  assert.equal(snapshot.elapsedMs, 1000);
  assert.equal(snapshot.progress, 1);
});

run("time mode uses point timestamps to build duration", () => {
  const player = new TracePlayer({
    points: [
      { lng: 116.397428, lat: 39.90923, time: 0 },
      { lng: 116.398428, lat: 39.91023, time: 5000 },
      { lng: 116.399428, lat: 39.91123, time: 9000 }
    ],
    mode: "time"
  });

  assert.equal(player.getDuration(), 9000);
  player.seekTo(4500);
  const snapshot = player.getSnapshot();
  assert.equal(snapshot.elapsedMs, 4500);
  assert.equal(snapshot.progress, 0.5);
});

run("time mode prefers point duration over singleDuration", () => {
  const player = new TracePlayer({
    points: [
      { lng: 116.397428, lat: 39.90923, duration: 1000 },
      { lng: 116.398428, lat: 39.91023, duration: 2000 },
      { lng: 116.399428, lat: 39.91123 }
    ],
    mode: "time",
    singleDuration: 500
  });

  assert.equal(player.getDuration(), 3000);
  player.seekTo(1500);
  const snapshot = player.getSnapshot();
  assert.equal(snapshot.progress, 0.5);
  assert.equal(snapshot.pointIndex, 1);
});

run("time mode falls back to singleDuration when point duration is missing", () => {
  const player = new TracePlayer({
    points: [
      [116.397428, 39.90923],
      [116.398428, 39.91023],
      [116.399428, 39.91123]
    ],
    mode: "time",
    singleDuration: 800
  });

  assert.equal(player.getDuration(), 1600);
  player.seekTo(800);
  const snapshot = player.getSnapshot();
  assert.equal(snapshot.pointIndex, 1);
  assert.equal(snapshot.progress, 0.5);
});

run("playback rate changes affect elapsed time while playing", () => {
  const clock = new FakeClock();

  try {
    const player = new TracePlayer({
      points: [
        [116.397428, 39.90923],
        [116.398428, 39.91023]
      ],
      mode: "distance",
      durationMs: 1000,
      playbackRate: 2
    });

    player.play();
    clock.step(100);
    let snapshot = player.getSnapshot();
    assert.equal(snapshot.elapsedMs, 200);

    player.setPlaybackRate(0.5);
    clock.step(200);
    snapshot = player.getSnapshot();
    assert.equal(snapshot.elapsedMs, 300);
  } finally {
    clock.restore();
  }
});

run("point event emits crossed indexes in order during playback", () => {
  const clock = new FakeClock();

  try {
    const player = new TracePlayer({
      points: [
        [116.397428, 39.90923],
        [116.398428, 39.91023],
        [116.399428, 39.91123]
      ],
      mode: "distance",
      durationMs: 1000
    });

    const indexes = [];
    player.on("point", ({ index }) => indexes.push(index));

    player.play();
    clock.step(1000);

    assert.deepEqual(indexes, [1, 2]);
  } finally {
    clock.restore();
  }
});

run("reset returns player to the initial state while playing", () => {
  const clock = new FakeClock();

  try {
    const player = new TracePlayer({
      points: [
        [116.397428, 39.90923],
        [116.398428, 39.91023]
      ],
      mode: "distance",
      durationMs: 1000
    });

    player.play();
    clock.step(300);
    assert.equal(player.getSnapshot().elapsedMs, 300);

    player.reset();
    const snapshot = player.getSnapshot();
    assert.equal(player.getState(), "idle");
    assert.equal(snapshot.elapsedMs, 0);
    assert.equal(snapshot.progress, 0);

    clock.step(200);
    assert.equal(player.getSnapshot().elapsedMs, 0);
  } finally {
    clock.restore();
  }
});

run("reset returns player to the initial state while paused", () => {
  const clock = new FakeClock();

  try {
    const player = new TracePlayer({
      points: [
        [116.397428, 39.90923],
        [116.398428, 39.91023]
      ],
      mode: "distance",
      durationMs: 1000
    });

    player.play();
    clock.step(200);
    player.pause();
    assert.equal(player.getState(), "paused");

    player.reset();
    const snapshot = player.getSnapshot();
    assert.equal(player.getState(), "idle");
    assert.equal(snapshot.elapsedMs, 0);
    assert.equal(snapshot.progress, 0);
  } finally {
    clock.restore();
  }
});

run("AMap adapter updates marker, follow map, and split polylines without changing shape", () => {
  const positions = [];
  const centers = [];
  const angles = [];
  const passedPaths = [];
  const remainingPaths = [];

  const marker = {
    setPosition(position) {
      positions.push(position);
    },
    setAngle(angle) {
      angles.push(angle);
    }
  };

  const map = {
    setCenter(position) {
      centers.push(position);
    }
  };

  const passedPolyline = {
    setPath(path) {
      passedPaths.push(path);
    }
  };

  const remainingPolyline = {
    setPath(path) {
      remainingPaths.push(path);
    }
  };

  const player = new AMapTracePlayer({
    marker,
    map,
    follow: true,
    passedPolyline,
    remainingPolyline,
    points: [
      { lng: 116.397428, lat: 39.90923, time: 0 },
      { lng: 116.398428, lat: 39.91023, time: 500 },
      { lng: 116.399428, lat: 39.91123, time: 1000 }
    ],
    mode: "time"
  });

  assert.equal(positions.length, 1);
  assert.equal(centers.length, 1);
  assert.deepEqual(passedPaths[0], [[116.397428, 39.90923]]);
  assert.deepEqual(remainingPaths[0], [
    [116.397428, 39.90923],
    [116.398428, 39.91023],
    [116.399428, 39.91123]
  ]);

  player.seek(0.5);

  assert.equal(positions.length, 2);
  assert.equal(centers.length, 2);
  assert.equal(angles.length, 2);
  assert.deepEqual(positions[1], centers[1]);
  assert.deepEqual(passedPaths.at(-1), [
    [116.397428, 39.90923],
    [116.398428, 39.91023]
  ]);
  assert.deepEqual(remainingPaths.at(-1), [
    [116.398428, 39.91023],
    [116.399428, 39.91123]
  ]);

  player.seek(0.75);
  assert.equal(passedPaths.at(-1).length, 3);
  assert.deepEqual(passedPaths.at(-1)[0], [116.397428, 39.90923]);
  assert.deepEqual(passedPaths.at(-1)[1], [116.398428, 39.91023]);
  assert.equal(remainingPaths.at(-1).length, 2);
  assert.deepEqual(remainingPaths.at(-1)[1], [116.399428, 39.91123]);

  player.reset();
  assert.deepEqual(passedPaths.at(-1), [[116.397428, 39.90923]]);
  assert.deepEqual(remainingPaths.at(-1), [
    [116.397428, 39.90923],
    [116.398428, 39.91023],
    [116.399428, 39.91123]
  ]);
});

let failed = false;
for (const { name, fn } of tests) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log(`Completed ${tests.length} tests.`);
}


