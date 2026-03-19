export type TraceCoordinate = [lng: number, lat: number];

export interface TracePoint {
  lng: number;
  lat: number;
  time?: number;
  duration?: number;
  meta?: Record<string, unknown>;
}

export type TraceLikePoint = TracePoint | TraceCoordinate;

export type PlaybackMode = "time" | "distance";

export interface PlaybackSnapshot {
  lng: number;
  lat: number;
  heading: number;
  progress: number;
  elapsedMs: number;
  durationMs: number;
  pointIndex: number;
}

export interface PointEventPayload {
  index: number;
  snapshot: PlaybackSnapshot;
}

export interface TracePlayerEvents {
  play: PlaybackSnapshot;
  pause: PlaybackSnapshot;
  resume: PlaybackSnapshot;
  reset: PlaybackSnapshot;
  stop: PlaybackSnapshot;
  seek: PlaybackSnapshot;
  tick: PlaybackSnapshot;
  point: PointEventPayload;
  finish: PlaybackSnapshot;
  error: Error;
}

export interface TracePlayerOptions {
  points: TraceLikePoint[];
  mode?: PlaybackMode;
  playbackRate?: number;
  durationMs?: number;
  singleDuration?: number;
  loop?: boolean;
  autoPlay?: boolean;
  autoRotate?: boolean;
}

export interface AMapLikeMarker {
  setPosition(position: TraceCoordinate): void;
  setAngle?(angle: number): void;
}

export interface AMapLikeMap {
  setCenter(position: TraceCoordinate): void;
}

export interface AMapLikePolyline {
  setPath(path: TraceCoordinate[]): void;
}

export interface AMapAdapterOptions {
  marker: AMapLikeMarker;
  map?: AMapLikeMap;
  follow?: boolean;
  passedPolyline?: AMapLikePolyline;
  remainingPolyline?: AMapLikePolyline;
}
