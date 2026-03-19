# 配置项 API

`amap-trace-player` 的配置分成两组：

- `TracePlayerOptions`：播放器核心配置
- `AMapAdapterOptions`：高德适配层配置

## `TracePlayerOptions`

```ts
interface TracePlayerOptions {
  points: TraceLikePoint[];
  mode?: "time" | "distance";
  playbackRate?: number;
  durationMs?: number;
  singleDuration?: number;
  loop?: boolean;
  autoPlay?: boolean;
  autoRotate?: boolean;
}
```

### `points`
轨迹点数据。
必填。

支持两种格式：

```ts
type TraceCoordinate = [lng: number, lat: number];

type TracePoint = {
  lng: number;
  lat: number;
  time?: number;
  duration?: number;
  meta?: Record<string, unknown>;
};
```

- 在 `distance` 模式下，可以直接传坐标数组
- 在 `time` 模式下，可以使用点上的 `time` 或 `duration`
- `duration` 表示“从当前点到下一个点”的时长，单位毫秒

### `mode`
播放模式。
可选，默认值：`"distance"`。

- `"distance"`：按距离分配每段播放时长
- `"time"`：按每段时长播放，优先级可由点的 `duration`、外层 `singleDuration`、点的 `time` 决定

### `playbackRate`
播放倍速。
可选，默认值：`1`。

例如：

- `0.25`：四分之一倍速
- `0.5`：半速
- `1`：正常速度
- `2`：2 倍速
- `4`：4 倍速

必须大于 `0`。

### `durationMs`
总播放时长，单位毫秒。
可选。

它的作用是：

- 在 `distance` 模式下，`durationMs` 表示整条轨迹总共播放多久
  播放器会按照每段距离占比，把总时长分配到每一段
- 在 `time` 模式下，如果点上没有足够的分段时长信息，`durationMs` 会作为总时长兜底
  这种情况下播放器会回退到旧逻辑，用总时长来推导每段时长

### `singleDuration`
时间模式下的统一单段时长，单位毫秒。
可选。

只在 `mode: "time"` 下生效。

优先级规则是：

- 先看当前点自身的 `duration`
- 当前点没有 `duration` 时，使用外层 `singleDuration`
- 如果也没有 `singleDuration`，再回退到相邻点的 `time` 差值
- 如果仍然无法得到分段时长，最后才使用外层 `durationMs` 作为总时长兜底

也就是说，时间模式下的分段时长优先级为：

`点自身 duration > 外层 singleDuration > 相邻点 time 差值 > 外层 durationMs 兜底`

示例：

```ts
new AMapTracePlayer({
  points: [
    { lng: 116.397428, lat: 39.90923, duration: 1000 },
    { lng: 116.398428, lat: 39.91023 },
    { lng: 116.399428, lat: 39.91123, duration: 2000 }
  ],
  mode: "time",
  singleDuration: 500
});
```

上面这段轨迹每段时长会是：

- 第 1 段：`1000`，因为点自身有 `duration`
- 第 2 段：`2000`，因为第二个点自身有 `duration`（表示第二个点到第三个点）

如果某个点没有 `duration`，就会退回用 `singleDuration: 500`。

### `loop`
播放到末尾后是否自动循环。
可选，默认值：`false`。

### `autoPlay`
创建实例后是否自动开始播放。
可选，默认值：`false`。

### `autoRotate`
播放快照中的朝向是否跟随轨迹方向。
可选，默认值：`true`。

它主要影响 `AMapTracePlayer` 内部是否调用 `marker.setAngle()`。

## `AMapAdapterOptions`

```ts
interface AMapAdapterOptions {
  marker: AMapLikeMarker;
  map?: AMapLikeMap;
  follow?: boolean;
  passedPolyline?: AMapLikePolyline;
  remainingPolyline?: AMapLikePolyline;
}
```

### `marker`
用于移动展示的高德 `Marker` 实例。
`AMapTracePlayer` 中必填。

适配层会调用：

- `marker.setPosition()`
- 如果存在则调用 `marker.setAngle()`

### `map`
高德地图实例。
可选。

只有在需要“地图跟随中心点移动”时才需要传。

### `follow`
地图中心是否跟随移动中的 `marker`。
可选，默认值：`false`。

开启后，适配层会在播放更新时调用 `map.setCenter()`。

### `passedPolyline`
用于渲染“已播放轨迹”的折线实例。
可选。

适配层会自动通过 `setPath()` 更新它的路径。

### `remainingPolyline`
用于渲染“未播放轨迹”的折线实例。
可选。

适配层会自动通过 `setPath()` 更新它的路径。

## 示例

```ts
const player = new AMapTracePlayer({
  marker,
  map,
  follow: true,
  passedPolyline,
  remainingPolyline,
  points: [
    { lng: 116.397428, lat: 39.90923, duration: 1000 },
    { lng: 116.398428, lat: 39.91023 },
    { lng: 116.399428, lat: 39.91123, duration: 2000 }
  ],
  mode: "time",
  singleDuration: 500,
  playbackRate: 1,
  loop: false,
  autoPlay: false,
  autoRotate: true
});
```

