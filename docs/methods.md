# 方法 API

本文说明 `TracePlayer` / `AMapTracePlayer` 暴露的实例方法。

## 状态模型

播放器可能处于这些状态：

- `idle`
- `playing`
- `paused`
- `finished`
- `destroyed`

可以通过下面的方法读取当前状态：

```ts
player.getState();
```

## `play()`

开始播放。

```ts
player.play();
```

行为：

- 如果当前是 `idle`，则从当前位置开始播放
- 如果当前是 `finished`，则会先回到起点再开始播放
- 如果当前已经是 `playing`，则不会有任何变化
- 会触发 `play`

## `pause()`

暂停播放。

```ts
player.pause();
```

行为：

- 只有在 `playing` 状态下才会生效
- 保留当前位置
- 状态切换为 `paused`
- 会触发 `pause`

## `resume()`

从暂停位置继续播放。

```ts
player.resume();
```

行为：

- 只有在 `paused` 状态下才会生效
- 状态切换回 `playing`
- 会触发 `resume`

## `stop()`

停止播放并回到起点。

```ts
player.stop();
```

行为：

- 停止当前的播放调度
- 将已播放时间重置为 `0`
- 状态切换为 `idle`
- 会触发 `stop`
- 不会触发 `point`

## `reset()`

立即恢复到初始状态。

```ts
player.reset();
```

行为：

- 即使当前处于 `playing` 或 `paused` 也可以调用
- 如有需要会先停止播放
- 回到起点
- 状态切换为 `idle`
- 会先触发 `reset`，再触发一次 `tick`，便于 UI 与覆盖物重新渲染
- 不会触发 `point`

它和 `stop()` 的结果相近，但语义上更强调“立即恢复初始状态”。

## `seek(progress)`

按进度跳转。

```ts
player.seek(0.5);
```

参数：

- `progress`：`0 ~ 1` 之间的进度值

行为：

- 传入值会被限制在 `0 ~ 1` 范围内
- `0` 表示起点
- `1` 表示终点
- 除非实例已被销毁，否则不会改变当前状态
- 会先触发 `seek`，再触发 `tick`
- 不会触发 `point`

## `seekTo(elapsedMs)`

按毫秒时间跳转。

```ts
player.seekTo(15000);
```

参数：

- `elapsedMs`：目标毫秒时间

行为：

- 传入值会被限制在 `0 ~ 总时长` 范围内
- 除非实例已被销毁，否则不会改变当前状态
- 会先触发 `seek`，再触发 `tick`
- 不会触发 `point`

## `setPlaybackRate(rate)`

修改播放倍速。

```ts
player.setPlaybackRate(0.5);
player.setPlaybackRate(2);
```

行为：

- 只接受大于 `0` 的有限数值
- 即使正在播放，也会立即生效
- 不会单独触发一个专门的事件

## `getPlaybackRate()`

读取当前倍速。

```ts
const rate = player.getPlaybackRate();
```

## `getDuration()`

读取总播放时长，单位毫秒。

```ts
const duration = player.getDuration();
```

这个值会受到 `mode` 和 `durationMs` 的影响，详见 [options.md](D:\AI\amapTracePlayback\docs\options.md)。

## `getState()`

读取当前播放器状态。

```ts
const state = player.getState();
```

## `getSnapshot()`

读取当前播放快照。

```ts
const snapshot = player.getSnapshot();
```

常见用途：

- 读取当前位置
- 驱动自定义 UI
- 打印日志
- 同步其他覆盖物

快照结构：

```ts
interface PlaybackSnapshot {
  lng: number;
  lat: number;
  heading: number;
  progress: number;
  elapsedMs: number;
  durationMs: number;
  pointIndex: number;
}
```

## `destroy()`

销毁播放器实例。

```ts
player.destroy();
```

行为：

- 停止内部播放调度
- 清空事件监听器
- 状态切换为 `destroyed`
- 销毁后再调用 `play()`、`pause()`、`reset()`、`seek()`、`setPlaybackRate()` 等实例方法会抛错

## 快速示例

```ts
player.play();
player.pause();
player.resume();
player.seek(0.5);
player.setPlaybackRate(2);
player.reset();
player.destroy();
```
