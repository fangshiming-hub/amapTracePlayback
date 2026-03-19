import { TracePlayer } from "./trace-player.js";
import type { AMapAdapterOptions, PlaybackSnapshot, TracePlayerOptions } from "./types.js";

export class AMapTracePlayer extends TracePlayer {
  private readonly marker;
  private readonly map;
  private readonly follow;
  private unsubscribeTick: (() => void) | null = null;

  constructor(options: TracePlayerOptions & AMapAdapterOptions) {
    super(options);
    this.marker = options.marker;
    this.map = options.map;
    this.follow = options.follow ?? false;

    this.render(this.getSnapshot());
    this.unsubscribeTick = this.on("tick", (snapshot) => this.render(snapshot));
  }

  override destroy(): void {
    this.unsubscribeTick?.();
    this.unsubscribeTick = null;
    super.destroy();
  }

  private render(snapshot: PlaybackSnapshot): void {
    const position: [number, number] = [snapshot.lng, snapshot.lat];
    this.marker.setPosition(position);
    if (typeof this.marker.setAngle === "function") {
      this.marker.setAngle(snapshot.heading);
    }
    if (this.follow && this.map) {
      this.map.setCenter(position);
    }
  }
}
