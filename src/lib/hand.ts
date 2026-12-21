/**
 * Pure hand-gesture classifier + detector for MediaPipe Hand landmarks (21 points).
 * No MediaPipe import, so it is testable with synthetic hands.
 *
 * Phase 4B: camera control works with HANDS ONLY (seated at a desk, one hand is enough).
 * Coordinates are normalized image coordinates: x grows to the right, y grows DOWN.
 *
 * NOTE: full-body pose counting (src/lib/pose.ts + pose_landmarker_lite.task) is kept in the
 * repo for a LATER phase as an optional mode. The camera panel must not load/run the pose model
 * in hand mode.
 */

import type { MovementKind } from "./pose";

export type HandLandmark = { x: number; y: number; z?: number; visibility?: number };

export type HandGesture = "fist" | "peace" | "palm" | "thumbsUp";

/** MediaPipe Hand landmark indices (21 points, wrist = 0). */
export const HAND_LANDMARK = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

/** Hand skeleton connections for the overlay (MediaPipe hand topology). */
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export type HandConfig = {
  /** @deprecated Hand landmarks do not carry visibility; kept for config compat, not used as a gate. */
  minVisibility: number;
  /** Gesture must be held this long (same gesture in consecutive frames) before it fires once. */
  holdMs: number;
  /** Minimum time between two fired gestures. */
  cooldownMs: number;
  /** Thumbs-up: thumb tip must be at least this far ABOVE the thumb IP joint (y grows down). */
  thumbUpMinRise: number;
  /** Thumbs-up: thumb tip must be at least this far ABOVE the wrist (y grows down). */
  thumbUpMinWristRise: number;
  /** Thumbs-up: thumb must point mostly up (vertical rise / thumb length). Sideways thumb = fist. */
  thumbUpMinUpright: number;
  /** MediaPipe HandLandmarker: min hand detection confidence. */
  minHandDetectionConfidence: number;
  /** MediaPipe HandLandmarker: min hand presence confidence. */
  minHandPresenceConfidence: number;
  /** MediaPipe HandLandmarker: min tracking confidence. */
  minTrackingConfidence: number;
  /** Finger extension margin (tip distance may be this much shorter than PIP distance and still count as extended). */
  fingerExtensionMargin: number;
};

export const HAND_CONFIG: HandConfig = {
  minVisibility: 0.5,
  holdMs: 350,
  cooldownMs: 600,
  thumbUpMinRise: 0.02,
  thumbUpMinWristRise: 0.06,
  thumbUpMinUpright: 0.75,
  minHandDetectionConfidence: 0.3,
  minHandPresenceConfidence: 0.3,
  minTrackingConfidence: 0.3,
  fingerExtensionMargin: 0.015,
};

/** One gesture = one mission action. */
export const GESTURE_ACTION: Record<HandGesture, MovementKind> = {
  fist: "jump",
  peace: "duck",
  palm: "arm",
  thumbsUp: "roll",
};

/** Landmark indices that must be visible for a classification. */
const NEEDED: number[] = [
  HAND_LANDMARK.WRIST,
  HAND_LANDMARK.THUMB_MCP,
  HAND_LANDMARK.THUMB_IP,
  HAND_LANDMARK.THUMB_TIP,
  HAND_LANDMARK.INDEX_PIP,
  HAND_LANDMARK.INDEX_TIP,
  HAND_LANDMARK.MIDDLE_PIP,
  HAND_LANDMARK.MIDDLE_TIP,
  HAND_LANDMARK.RING_PIP,
  HAND_LANDMARK.RING_TIP,
  HAND_LANDMARK.PINKY_PIP,
  HAND_LANDMARK.PINKY_TIP,
];

const dist = (a: HandLandmark, b: HandLandmark): number => Math.hypot(a.x - b.x, a.y - b.y);

/** True when the hand has 21 usable landmarks (for the "hand detected" status).
 *  MediaPipe HandLandmarker does NOT populate per-landmark visibility (it is a pose-model field),
 *  so usability must NOT gate on visibility — only on 21 finite x/y landmarks. */
export function isHandUsable(landmarks: HandLandmark[] | null | undefined, _minVisibility = HAND_CONFIG.minVisibility): boolean {
  if (!landmarks || landmarks.length < 21) return false;
  for (const i of NEEDED) {
    const p = landmarks[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  }
  return true;
}

/**
 * Classify one hand pose from 21 landmarks by finger extension (tip farther from the wrist
 * than the PIP joint). Returns null when the pose is ambiguous.
 *  - fist:      4 fingers folded (thumb anywhere)
 *  - thumbsUp:  thumb extended pointing up, 4 fingers folded
 *  - peace:     index + middle extended, ring + pinky folded
 *  - palm:      all 4 fingers extended + thumb extended
 */
export function classifyGesture(
  landmarks: HandLandmark[] | null | undefined,
  cfg: Partial<HandConfig> = {},
): HandGesture | null {
  const c = { ...HAND_CONFIG, ...cfg };
  if (!isHandUsable(landmarks, c.minVisibility)) return null;
  const lm = landmarks as HandLandmark[];
  const wrist = lm[HAND_LANDMARK.WRIST];
  const fingerExtended = (pip: number, tip: number) =>
    dist(wrist, lm[tip]) + c.fingerExtensionMargin > dist(wrist, lm[pip]);

  const index = fingerExtended(HAND_LANDMARK.INDEX_PIP, HAND_LANDMARK.INDEX_TIP);
  const middle = fingerExtended(HAND_LANDMARK.MIDDLE_PIP, HAND_LANDMARK.MIDDLE_TIP);
  const ring = fingerExtended(HAND_LANDMARK.RING_PIP, HAND_LANDMARK.RING_TIP);
  const pinky = fingerExtended(HAND_LANDMARK.PINKY_PIP, HAND_LANDMARK.PINKY_TIP);

  const thumbTip = lm[HAND_LANDMARK.THUMB_TIP];
  const thumbIp = lm[HAND_LANDMARK.THUMB_IP];
  const thumbExtended = dist(wrist, thumbTip) > dist(wrist, thumbIp);

  const folded = (n: boolean) => !n;

  if (folded(index) && folded(middle) && folded(ring) && folded(pinky)) {
    const thumbLen = dist(thumbIp, thumbTip);
    const upright = thumbLen > 1e-6 ? (thumbIp.y - thumbTip.y) / thumbLen : 0;
    const thumbUp =
      thumbExtended &&
      upright >= c.thumbUpMinUpright &&
      thumbTip.y < thumbIp.y - c.thumbUpMinRise &&
      thumbTip.y < wrist.y - c.thumbUpMinWristRise;
    return thumbUp ? "thumbsUp" : "fist";
  }
  if (index && middle && folded(ring) && folded(pinky)) return "peace";
  if (index && middle && ring && pinky && thumbExtended) return "palm";
  return null;
}

/** Inverse map: action kind -> gesture that triggered it. */
export function gestureForKind(kind: MovementKind): HandGesture {
  switch (kind) {
    case "jump":
      return "fist";
    case "duck":
      return "peace";
    case "arm":
      return "palm";
    case "roll":
      return "thumbsUp";
  }
}

/**
 * Gesture detector: a gesture must be held stable for ~350 ms to fire ONCE, the same gesture
 * cannot fire again until it is released/changed, and there is a ~600 ms cooldown per gesture.
 * Missing hand / low visibility resets the hold; a hand that reappears mid-gesture must be held
 * again (no phantom reps).
 */
export class GestureMovementDetector {
  private readonly cfg: HandConfig;
  /** Global cooldown between any two fired gestures (one gesture = one event). */
  private lastEmit = -Infinity;
  private pending: HandGesture | null = null;
  private pendingSince = 0;
  /** Gesture that already fired and is still being held (must release/change before refiring). */
  private locked: HandGesture | null = null;
  private _visible = false;

  constructor(config: Partial<HandConfig> = {}) {
    this.cfg = { ...HAND_CONFIG, ...config };
  }

  /** True when the last frame had a usable hand (21 visible landmarks). */
  get visible(): boolean {
    return this._visible;
  }

  /** Gesture currently being held (for debugging/tests). */
  get current(): HandGesture | null {
    return this.pending;
  }

  reset(): void {
    this.lastEmit = -Infinity;
    this.pending = null;
    this.pendingSince = 0;
    this.locked = null;
    this._visible = false;
  }

  detect(landmarks: HandLandmark[] | null, timestampMs: number): MovementKind[] {
    const events: MovementKind[] = [];
    const usable = isHandUsable(landmarks, this.cfg.minVisibility);
    this._visible = usable;
    if (!usable) {
      this.pending = null;
      this.locked = null;
      return events;
    }
    const gesture = classifyGesture(landmarks, this.cfg);
    if (gesture === null) {
      // Ambiguous pose: break the hold and release any lock (a later clear gesture counts as new).
      this.pending = null;
      this.locked = null;
      return events;
    }
    if (gesture !== this.pending) {
      this.pending = gesture;
      this.pendingSince = timestampMs;
      return events;
    }
    if (this.locked === gesture) return events; // still held after firing
    if (timestampMs - this.pendingSince < this.cfg.holdMs) return events;
    if (timestampMs - this.lastEmit < this.cfg.cooldownMs) return events;
    this.lastEmit = timestampMs;
    this.locked = gesture;
    events.push(GESTURE_ACTION[gesture]);
    return events;
  }
}
