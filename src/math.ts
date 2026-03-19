import type { TraceCoordinate, TraceLikePoint, TracePoint } from "./types.js";

const EARTH_RADIUS_METERS = 6378137;

export interface NormalizedPoint {
  lng: number;
  lat: number;
  time: number | null;
  duration: number | null;
}

export interface Segment {
  start: NormalizedPoint;
  end: NormalizedPoint;
  distance: number;
  startOffsetMs: number;
  durationMs: number;
  endOffsetMs: number;
}

export interface TimelineData {
  points: NormalizedPoint[];
  segments: Segment[];
  durationMs: number;
}

export function normalizePoints(points: TraceLikePoint[]): NormalizedPoint[] {
  return points.map((point) => {
    if (Array.isArray(point)) {
      return { lng: point[0], lat: point[1], time: null, duration: null };
    }
    return normalizeTracePoint(point);
  });
}

function normalizeTracePoint(point: TracePoint): NormalizedPoint {
  return {
    lng: point.lng,
    lat: point.lat,
    time: typeof point.time === "number" ? point.time : null,
    duration: typeof point.duration === "number" ? point.duration : null
  };
}

export function buildTimeline(
  points: NormalizedPoint[],
  mode: "time" | "distance",
  fallbackDurationMs?: number,
  singleDuration?: number
): TimelineData {
  if (points.length < 2) {
    throw new Error("Trace player requires at least 2 points.");
  }

  const segments: Segment[] = [];
  const distances = points.slice(1).map((point, index) => getDistance(points[index], point));
  const totalDistance = distances.reduce((sum, value) => sum + value, 0);
  const useFallbackDuration = shouldUseFallbackDuration(points, mode, fallbackDurationMs, singleDuration);

  if (mode === "time" && !useFallbackDuration && !canBuildTimeTimeline(points, singleDuration)) {
    throw new Error('Time mode requires point.duration, singleDuration, point.time, or a fallback "durationMs".');
  }

  let currentOffsetMs = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const distance = distances[index];
    const isLastSegment = index === points.length - 2;

    let durationMs = getSegmentDuration({
      index,
      points,
      distance,
      totalDistance,
      mode,
      fallbackDurationMs,
      singleDuration
    });

    if (useFallbackDuration && typeof fallbackDurationMs === "number" && isLastSegment) {
      durationMs = Math.max(fallbackDurationMs - currentOffsetMs, 0);
    }

    segments.push({
      start,
      end,
      distance,
      startOffsetMs: currentOffsetMs,
      durationMs,
      endOffsetMs: currentOffsetMs + durationMs
    });

    currentOffsetMs += durationMs;
  }

  return {
    points,
    segments,
    durationMs: currentOffsetMs
  };
}

function canBuildTimeTimeline(points: NormalizedPoint[], singleDuration?: number): boolean {
  if (typeof singleDuration === "number") {
    return true;
  }
  return points.every((point, index) => {
    if (index === points.length - 1) {
      return true;
    }
    return typeof point.duration === "number" || typeof point.time === "number";
  }) && points.slice(1).every((point) => typeof point.time === "number");
}

function shouldUseFallbackDuration(
  points: NormalizedPoint[],
  mode: "time" | "distance",
  fallbackDurationMs?: number,
  singleDuration?: number
): boolean {
  if (typeof fallbackDurationMs !== "number") {
    return false;
  }

  if (mode === "distance") {
    return true;
  }

  if (typeof singleDuration === "number") {
    return false;
  }

  return !canBuildTimeTimeline(points, singleDuration);
}

function getSegmentDuration(args: {
  index: number;
  points: NormalizedPoint[];
  distance: number;
  totalDistance: number;
  mode: "time" | "distance";
  fallbackDurationMs?: number;
  singleDuration?: number;
}): number {
  const { index, points, distance, totalDistance, mode, fallbackDurationMs, singleDuration } = args;

  if (mode === "time") {
    const pointDuration = points[index].duration;
    if (typeof pointDuration === "number") {
      return Math.max(pointDuration, 0);
    }

    if (typeof singleDuration === "number") {
      return Math.max(singleDuration, 0);
    }

    const startTime = points[index].time;
    const endTime = points[index + 1].time;
    if (typeof startTime === "number" && typeof endTime === "number") {
      return Math.max(endTime - startTime, 0);
    }
  }

  if (typeof fallbackDurationMs !== "number") {
    return 0;
  }

  if (totalDistance === 0) {
    return Math.floor(fallbackDurationMs / Math.max(points.length - 1, 1));
  }

  return (distance / totalDistance) * fallbackDurationMs;
}

export function getDistance(a: Pick<NormalizedPoint, "lng" | "lat">, b: Pick<NormalizedPoint, "lng" | "lat">): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const haversine =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const arc = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return EARTH_RADIUS_METERS * arc;
}

export function interpolatePosition(start: NormalizedPoint, end: NormalizedPoint, ratio: number): TraceCoordinate {
  return [
    start.lng + (end.lng - start.lng) * ratio,
    start.lat + (end.lat - start.lat) * ratio
  ];
}

export function getHeading(start: NormalizedPoint, end: NormalizedPoint): number {
  const lng1 = toRadians(start.lng);
  const lng2 = toRadians(end.lng);
  const lat1 = toRadians(start.lat);
  const lat2 = toRadians(end.lat);
  const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
  const bearing = (toDegrees(Math.atan2(y, x)) + 360) % 360;
  return bearing;
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function toDegrees(value: number): number {
  return (value * 180) / Math.PI;
}
