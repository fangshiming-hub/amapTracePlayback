# amap-trace-player

A trace playback package for AMap-focused projects. The first version provides a player core with:

- play / pause / resume / reset / stop
- seek by progress or elapsed time
- dynamic playback-rate changes, including 0.25x and 0.5x
- loop playback
- marker rotation and optional map follow
- `point` events when playback crosses a trajectory point
- optional passed / remaining polyline rendering in the AMap adapter

## Install

```bash
npm install amap-trace-player
```

For building from source:

```bash
npm install
npm run build
```

## Example

Create `.env` from `.env.example` and fill in your AMap JSAPI key:

```powershell
Copy-Item .env.example .env
```

POSIX shell equivalent:

```bash
cp .env.example .env
```

Then run:

```bash
npm run example:env
```

The example uses a local Node server to expose `AMAP_JSAPI_KEY` to the browser through `/env.js`, and the page loads AMap 2.0 with a plain `<script>` flow instead of bundler plugins. The example panel includes a live event log, and the map now shows passed / remaining trajectory segments separately.

## Usage

```ts
import { AMapTracePlayer } from "amap-trace-player";

const player = new AMapTracePlayer({
  marker,
  map,
  follow: true,
  passedPolyline,
  remainingPolyline,
  mode: "distance",
  durationMs: 60000,
  playbackRate: 0.5,
  points: [
    [116.397428, 39.90923],
    [116.398428, 39.91023],
    [116.399428, 39.91123]
  ]
});

player.on("point", ({ index, snapshot }) => {
  console.log("passed point:", index, snapshot.lng, snapshot.lat);
});

player.play();
player.setPlaybackRate(0.25);
player.seek(0.5);
player.reset();
```

## Time Mode

When `mode` is `"time"`, each point should contain a `time` field in milliseconds:

```ts
const player = new AMapTracePlayer({
  marker,
  points: [
    { lng: 116.397428, lat: 39.90923, time: 0 },
    { lng: 116.398428, lat: 39.91023, time: 5000 },
    { lng: 116.399428, lat: 39.91123, time: 9000 }
  ],
  mode: "time"
});
```

If your data has no timestamps, you can still use `"time"` mode with `durationMs` as a fallback total duration.

## Event API

See [docs/events.md](D:\AI\amapTracePlayback\docs\events.md) for the full event reference.

Quick summary:

- `play`: enters `playing`
- `pause`: enters `paused`
- `resume`: continues from `paused`
- `reset`: rewinds to start and becomes `idle`
- `stop`: stops and rewinds to start
- `seek`: fired after `seek()` / `seekTo()`
- `tick`: per-frame progress update, also emitted after `seek` and `reset`
- `point`: fired when playback crosses a trajectory point during normal playback
- `finish`: reaches the last point in non-loop mode
- `error`: reserved for future runtime delivery

## Methods

```ts
player.play();
player.pause();
player.resume();
player.reset();
player.stop();
player.seek(0.25);
player.seekTo(15000);
player.setPlaybackRate(0.5);
player.setPlaybackRate(4);
player.destroy();
```
