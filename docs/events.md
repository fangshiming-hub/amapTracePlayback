# 事件 API

`amap-trace-player` 通过下面的方式订阅事件：

```ts
const off = player.on(eventName, handler);
off();
```

返回的函数用于取消订阅。

## 快照载荷

下面这些事件的回调参数都是 `PlaybackSnapshot`：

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

## 事件说明

### `play`
播放器进入 `playing` 状态时触发。

### `pause`
播放器暂停时触发。
可用于更新按钮状态、状态文案或日志。

### `resume`
播放器从暂停状态恢复播放时触发。

### `reset`
播放器回到起点并切换为 `idle` 状态时触发。
触发后会立即再触发一次 `tick`，便于 UI 和覆盖物重新渲染。

### `stop`
播放器停止并回到起点时触发。
它和 `reset` 类似，但语义上更偏“用户主动停止播放”。

### `seek`
调用 `seek()` 或 `seekTo()` 改变当前位置后触发。
触发后会立即再触发一次 `tick`。

### `tick`
播放过程中的逐帧更新事件。
在 `seek()` / `seekTo()` / `reset()` 后也会触发。
它是更新进度条、当前位置、地图覆盖物的主事件。

### `finish`
非循环模式下，播放到最后一个点时触发。

### `point`
正常播放过程中，经过轨迹点时触发。
它不会在 `seek`、`reset`、`stop` 时触发。
如果某一帧跨过多个点，会按索引从小到大依次触发。

```ts
interface PointEventPayload {
  index: number;
  snapshot: PlaybackSnapshot;
}
```

### `error`
预留给未来的运行时错误派发。
当前版本在一些非法调用场景下会直接抛错，例如实例 `destroy()` 之后继续调用方法。

## 示例

```ts
player.on("pause", (snapshot) => {
  console.log("暂停于", snapshot.elapsedMs);
});

player.on("point", ({ index, snapshot }) => {
  console.log("经过点索引", index, snapshot.lng, snapshot.lat);
});

player.on("tick", (snapshot) => {
  console.log(snapshot.progress, snapshot.lng, snapshot.lat);
});
```
