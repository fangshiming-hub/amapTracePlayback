# Event API

`amap-trace-player` exposes events through:

```ts
const off = player.on(eventName, handler);
off();
```

The returned function unsubscribes the handler.

## Snapshot Payload

The following events all receive a `PlaybackSnapshot`:

- `play`
- `pause`
- `resume`
- `reset`
- `stop`
- `seek`
- `tick`
- `finish`

```ts
interface PlaybackSnapshot {
  lng: number;
  lat: number;
  heading: number;
  progress: number;   // 0 ~ 1
  elapsedMs: number;
  durationMs: number;
  pointIndex: number;
}
```

## Events

### `play`
Fired when playback enters the `playing` state.

### `pause`
Fired when playback is paused.
Use it to update button state, status text, or logs.

### `resume`
Fired when a paused playback starts moving again.

### `reset`
Fired when playback rewinds to the starting point and state becomes `idle`.
A `tick` event is emitted immediately after it so the UI can re-render.

### `stop`
Fired when playback is stopped and rewound to the start.
Unlike `reset`, this is intended as a user-facing stop action.

### `seek`
Fired after `seek()` or `seekTo()` changes the current playback position.
A `tick` event is emitted immediately after it.

### `tick`
Fired on every playback frame.
Also fired after `seek()` / `seekTo()` / `reset()`.
This is the primary event for progress bars, position labels, and live UI.

### `finish`
Fired when playback reaches the final point in non-loop mode.

### `point`
Fired when playback crosses a trajectory point during normal playback.
It does not fire on `seek`, `reset`, or `stop`.
If one frame crosses multiple points, events are emitted in ascending index order.

```ts
interface PointEventPayload {
  index: number;
  snapshot: PlaybackSnapshot;
}
```

### `error`
Reserved for future runtime error delivery.
The current version may throw directly for invalid usage such as calling methods after `destroy()`.

## Example

```ts
player.on("pause", (snapshot) => {
  console.log("paused at", snapshot.elapsedMs);
});

player.on("point", ({ index, snapshot }) => {
  console.log("crossed point index:", index, snapshot.lng, snapshot.lat);
});

player.on("tick", (snapshot) => {
  console.log(snapshot.progress, snapshot.lng, snapshot.lat);
});
```
