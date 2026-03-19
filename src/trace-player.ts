import { EventEmitter } from "./event-emitter.js";
import { buildTimeline, getHeading, interpolatePosition, normalizePoints, type Segment } from "./math.js";
import type {
  PlaybackSnapshot,
  TraceLikePoint,
  TracePlayerEvents,
  TracePlayerOptions
} from "./types.js";

type PlayerState = "idle" | "playing" | "paused" | "finished" | "destroyed";

const now = (): number => {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
};

const scheduleFrame = (callback: () => void): number => {
  if (typeof requestAnimationFrame === "function") {
    return requestAnimationFrame(callback);
  }
  return setTimeout(callback, 16) as unknown as number;
};

const cancelFrame = (frameId: number): void => {
  if (typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(frameId);
    return;
  }
  clearTimeout(frameId);
};

export class TracePlayer {
  private readonly emitter = new EventEmitter<TracePlayerEvents>();
  private readonly points: TraceLikePoint[];
  private readonly autoRotate: boolean;
  private readonly loop: boolean;
  private readonly timeline;

  private frameId: number | null = null;
  private state: PlayerState = "idle";
  private playbackRate: number;
  private elapsedMs = 0;
  private lastTickAt = 0;
  private lastEmittedPointIndex = 0;

  constructor(options: TracePlayerOptions) {
    this.points = options.points;
    this.autoRotate = options.autoRotate ?? true;
    this.loop = options.loop ?? false;
    this.playbackRate = sanitizePlaybackRate(options.playbackRate ?? 1);
    const normalizedPoints = normalizePoints(options.points);
    this.timeline = buildTimeline(normalizedPoints, options.mode ?? "distance", options.durationMs, options.singleDuration);

    if (options.autoPlay) {
      this.play();
    }
  }

  on = this.emitter.on.bind(this.emitter);

  off = this.emitter.off.bind(this.emitter);

  play(): void {
    this.ensureActive();
    if (this.state === "playing") {
      return;
    }
    if (this.state === "finished") {
      this.elapsedMs = 0;
      this.lastEmittedPointIndex = 0;
    }

    this.state = "playing";
    this.lastTickAt = now();
    this.startLoop();
    this.emitter.emit("play", this.getSnapshot());
  }

  pause(): void {
    this.ensureActive();
    if (this.state !== "playing") {
      return;
    }
    this.stopLoop();
    this.state = "paused";
    this.emitter.emit("pause", this.getSnapshot());
  }

  resume(): void {
    this.ensureActive();
    if (this.state !== "paused") {
      return;
    }
    this.state = "playing";
    this.lastTickAt = now();
    this.startLoop();
    this.emitter.emit("resume", this.getSnapshot());
  }

  stop(): void {
    this.ensureActive();
    this.stopLoop();
    this.elapsedMs = 0;
    this.lastEmittedPointIndex = 0;
    this.state = "idle";
    this.emitter.emit("stop", this.getSnapshot());
  }

  reset(): void {
    this.ensureActive();
    this.stopLoop();
    this.elapsedMs = 0;
    this.lastEmittedPointIndex = 0;
    this.state = "idle";
    const snapshot = this.getSnapshot();
    this.emitter.emit("reset", snapshot);
    this.emitter.emit("tick", snapshot);
  }

  seek(progress: number): void {
    this.ensureActive();
    this.elapsedMs = clamp(progress, 0, 1) * this.timeline.durationMs;
    this.syncPointCursor();
    if (this.state === "playing") {
      this.lastTickAt = now();
    }
    this.emitter.emit("seek", this.getSnapshot());
    this.emitter.emit("tick", this.getSnapshot());
  }

  seekTo(elapsedMs: number): void {
    this.ensureActive();
    const duration = this.timeline.durationMs;
    this.elapsedMs = clamp(elapsedMs, 0, duration);
    this.syncPointCursor();
    if (this.state === "playing") {
      this.lastTickAt = now();
    }
    this.emitter.emit("seek", this.getSnapshot());
    this.emitter.emit("tick", this.getSnapshot());
  }

  setPlaybackRate(rate: number): void {
    this.ensureActive();
    this.playbackRate = sanitizePlaybackRate(rate);
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  getDuration(): number {
    return this.timeline.durationMs;
  }

  getState(): PlayerState {
    return this.state;
  }

  getSnapshot(): PlaybackSnapshot {
    const segmentIndex = findSegmentIndex(this.timeline.segments, this.elapsedMs);
    const segment = this.timeline.segments[segmentIndex];
    const durationMs = segment.durationMs;
    const elapsedInSegment = this.elapsedMs - segment.startOffsetMs;
    const ratio = durationMs === 0 ? 1 : clamp(elapsedInSegment / durationMs, 0, 1);
    const [lng, lat] = interpolatePosition(segment.start, segment.end, ratio);
    const heading = this.autoRotate ? getHeading(segment.start, segment.end) : 0;

    return {
      lng,
      lat,
      heading,
      progress: this.timeline.durationMs === 0 ? 1 : this.elapsedMs / this.timeline.durationMs,
      elapsedMs: this.elapsedMs,
      durationMs: this.timeline.durationMs,
      pointIndex: segmentIndex + (ratio >= 1 ? 1 : 0)
    };
  }

  destroy(): void {
    if (this.state === "destroyed") {
      return;
    }
    this.stopLoop();
    this.state = "destroyed";
    this.emitter.clear();
  }

  private startLoop(): void {
    if (this.frameId !== null) {
      return;
    }

    const tick = () => {
      if (this.state !== "playing") {
        this.frameId = null;
        return;
      }

      const currentTime = now();
      const deltaMs = currentTime - this.lastTickAt;
      this.lastTickAt = currentTime;
      this.elapsedMs += deltaMs * this.playbackRate;

      let didLoop = false;
      if (this.elapsedMs >= this.timeline.durationMs) {
        if (this.loop && this.timeline.durationMs > 0) {
          this.elapsedMs %= this.timeline.durationMs;
          this.lastEmittedPointIndex = 0;
          didLoop = true;
        } else {
          this.elapsedMs = this.timeline.durationMs;
          const snapshot = this.getSnapshot();
          this.emitPointEvents(snapshot);
          this.emitter.emit("tick", snapshot);
          this.stopLoop();
          this.state = "finished";
          this.emitter.emit("finish", snapshot);
          return;
        }
      }

      const snapshot = this.getSnapshot();
      if (didLoop) {
        this.lastEmittedPointIndex = 0;
      }
      this.emitPointEvents(snapshot);
      this.emitter.emit("tick", snapshot);
      this.frameId = scheduleFrame(tick);
    };

    this.frameId = scheduleFrame(tick);
  }

  private stopLoop(): void {
    if (this.frameId !== null) {
      cancelFrame(this.frameId);
      this.frameId = null;
    }
  }

  private emitPointEvents(snapshot: PlaybackSnapshot): void {
    if (snapshot.pointIndex <= this.lastEmittedPointIndex) {
      return;
    }

    for (let index = this.lastEmittedPointIndex + 1; index <= snapshot.pointIndex; index += 1) {
      this.emitter.emit("point", { index, snapshot: index === snapshot.pointIndex ? snapshot : this.createSnapshotForPoint(index) });
    }

    this.lastEmittedPointIndex = snapshot.pointIndex;
  }

  private createSnapshotForPoint(pointIndex: number): PlaybackSnapshot {
    const clampedIndex = clamp(pointIndex, 0, this.timeline.points.length - 1);
    const point = this.timeline.points[clampedIndex];
    const durationMs = this.timeline.durationMs;

    return {
      lng: point.lng,
      lat: point.lat,
      heading: 0,
      progress: durationMs === 0 ? 1 : this.getElapsedForPoint(clampedIndex) / durationMs,
      elapsedMs: this.getElapsedForPoint(clampedIndex),
      durationMs,
      pointIndex: clampedIndex
    };
  }

  private getElapsedForPoint(pointIndex: number): number {
    if (pointIndex <= 0) {
      return 0;
    }
    if (pointIndex >= this.timeline.points.length - 1) {
      return this.timeline.durationMs;
    }
    return this.timeline.segments[pointIndex - 1].endOffsetMs;
  }

  private syncPointCursor(): void {
    this.lastEmittedPointIndex = this.getSnapshot().pointIndex;
  }

  private ensureActive(): void {
    if (this.state === "destroyed") {
      throw new Error("TracePlayer has been destroyed.");
    }
  }
}

function sanitizePlaybackRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("playbackRate must be a positive number.");
  }
  return rate;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function findSegmentIndex(segments: Segment[], elapsedMs: number): number {
  if (elapsedMs <= 0) {
    return 0;
  }
  const lastIndex = segments.length - 1;
  for (let index = 0; index < segments.length; index += 1) {
    if (elapsedMs <= segments[index].endOffsetMs || index === lastIndex) {
      return index;
    }
  }
  return lastIndex;
}

