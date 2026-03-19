import { TracePlayer } from "./trace-player.js";
import type { AMapAdapterOptions, PlaybackSnapshot, TraceCoordinate, TraceLikePoint, TracePlayerOptions } from "./types.js";

export class AMapTracePlayer extends TracePlayer {
  private readonly marker;
  private readonly map;
  private readonly follow;
  private readonly passedPolyline;
  private readonly remainingPolyline;
  private readonly path: TraceCoordinate[];
  private unsubscribeTick: (() => void) | null = null;

  constructor(options: TracePlayerOptions & AMapAdapterOptions) {
    super(options);
    this.marker = options.marker;
    this.map = options.map;
    this.follow = options.follow ?? false;
    this.passedPolyline = options.passedPolyline;
    this.remainingPolyline = options.remainingPolyline;
    this.path = normalizePath(options.points);

    this.render(this.getSnapshot());
    this.unsubscribeTick = this.on("tick", (snapshot) => this.render(snapshot));
  }

  override destroy(): void {
    this.unsubscribeTick?.();
    this.unsubscribeTick = null;
    super.destroy();
  }

  private render(snapshot: PlaybackSnapshot): void {
    const position: TraceCoordinate = [snapshot.lng, snapshot.lat];
    this.marker.setPosition(position);
    if (typeof this.marker.setAngle === "function") {
      this.marker.setAngle(snapshot.heading);
    }
    if (this.follow && this.map) {
      this.map.setCenter(position);
    }
    this.renderPolylines(snapshot, position);
  }

  private renderPolylines(snapshot: PlaybackSnapshot, position: TraceCoordinate): void {
    if (!this.passedPolyline && !this.remainingPolyline) {
      return;
    }

    const pathCount = this.path.length;
    if (pathCount === 0) {
      this.passedPolyline?.setPath([]);
      this.remainingPolyline?.setPath([]);
      return;
    }

    const clampedIndex = Math.min(Math.max(snapshot.pointIndex, 0), pathCount - 1);
    const passed = dedupePath([...this.path.slice(0, clampedIndex + 1), position]);
    const remaining = dedupePath([position, ...this.path.slice(clampedIndex + 1)]);

    this.passedPolyline?.setPath(passed);
    this.remainingPolyline?.setPath(remaining);
  }
}

function normalizePath(points: TraceLikePoint[]): TraceCoordinate[] {
  return points.map((point) => {
    if (Array.isArray(point)) {
      return [point[0], point[1]];
    }
    return [point.lng, point.lat];
  });
}

function dedupePath(path: TraceCoordinate[]): TraceCoordinate[] {
  const result: TraceCoordinate[] = [];
  for (const coordinate of path) {
    const previous = result[result.length - 1];
    if (!previous || previous[0] !== coordinate[0] || previous[1] !== coordinate[1]) {
      result.push(coordinate);
    }
  }
  return result;
}
