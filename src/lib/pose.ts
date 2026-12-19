/**
 * Pure movement detector for MediaPipe pose landmarks (no MediaPipe import, so it is testable
 * with synthetic landmarks). Coordinates are normalized image coordinates: x grows to the right,
 * y grows DOWN. One real movement = exactly one event, with hysteresis and a per-movement cooldown.
 */

export type MovementKind = "jump" | "duck" | "arm" | "roll";

export type Landmark = { x: number; y: number; z?: number; visibility?: number };

/** MediaPipe Pose landmark indices used by StickBreak Quest (PRD 7.6 / TRD 9). */
export const LANDMARK = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
} as const;

export type PoseConfig = {
  /** Landmarks with visibility below this value are ignored. */
  minVisibility: number;
  /** Minimum time between two events of the same movement. */
  cooldownMs: number;
  /** Arm-raise: wrist must be this far ABOVE its shoulder (smaller y). */
  armRaiseMargin: number;
  /** Arm-raise: wrist counts as lowered again once it is this far BELOW its shoulder. */
  armRestMargin: number;
  /** Side-bend: shoulder line tilt from horizontal (degrees) that counts. */
  duckAngleDeg: number;
  /** Side-bend: tilt (degrees) the person must return under before the next side-bend counts. */
  duckReleaseDeg: number;
  /** Squat: hip centre y must grow by this much from the standing baseline (hip moves down). */
  hipDropThreshold: number;
  /** Jump: hip centre y must shrink by this much from the standing baseline (hip moves up). */
  hipRiseThreshold: number;
  /** Within this distance of the baseline the person counts as standing still. */
  hipRestBand: number;
  /** Slow standing-baseline recalibration step per frame. */
  baselineAlpha: number;
  /** Shoulder height difference that counts as one side of a shoulder roll. */
  rollSwing: number;
  /** Above this shoulder height difference the frame is a side-bend, not a shoulder roll. */
  rollMaxTilt: number;
  /** After this long away from the baseline (no rep active), re-learn slowly (camera/stance moved). */
  hipRelockMs: number;
};

export const POSE_CONFIG: PoseConfig = {
  minVisibility: 0.5,
  cooldownMs: 600,
  armRaiseMargin: 0.08,
  armRestMargin: 0.02,
  duckAngleDeg: 18,
  duckReleaseDeg: 10,
  hipDropThreshold: 0.07,
  hipRiseThreshold: 0.05,
  hipRestBand: 0.02,
  baselineAlpha: 0.02,
  rollSwing: 0.035,
  rollMaxTilt: 0.06,
  hipRelockMs: 2500,
};

export class PoseMovementDetector {
  private readonly cfg: PoseConfig;
  private lastEmit: Record<MovementKind, number> = {
    jump: -Infinity,
    duck: -Infinity,
    arm: -Infinity,
    roll: -Infinity,
  };
  private armArmed = false;
  private duckArmed = false;
  private hipArmed = false;
  private hipBaseline: number | null = null;
  private lastDisplacedMs = -Infinity;
  private rollSide: "L" | "R" | null = null;
  private rollReversals = 0;
  private _visible = false;

  constructor(config: Partial<PoseConfig> = {}) {
    this.cfg = { ...POSE_CONFIG, ...config };
  }

  /** True when the last frame had a usable person (shoulders + hips visible). */
  get visible(): boolean {
    return this._visible;
  }

  /** Standing hip-height baseline (null before the first valid frame). */
  get baseline(): number | null {
    return this.hipBaseline;
  }

  reset(): void {
    this.lastEmit = { jump: -Infinity, duck: -Infinity, arm: -Infinity, roll: -Infinity };
    this.armArmed = false;
    this.duckArmed = false;
    this.hipArmed = false;
    this.hipBaseline = null;
    this.lastDisplacedMs = -Infinity;
    this.rollSide = null;
    this.rollReversals = 0;
    this._visible = false;
  }

  private isVisible(landmarks: Landmark[], index: number): boolean {
    const p = landmarks[index];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    return p.visibility === undefined || p.visibility >= this.cfg.minVisibility;
  }

  private tryEmit(kind: MovementKind, timestampMs: number, events: MovementKind[]): void {
    if (timestampMs - this.lastEmit[kind] < this.cfg.cooldownMs) return;
    this.lastEmit[kind] = timestampMs;
    events.push(kind);
  }

  private onMissing(timestampMs: number): void {
    this._visible = false;
    // Drop partial reps and require a fresh rest pose, so reappearing mid-movement cannot
    // produce a phantom rep.
    this.armArmed = false;
    this.duckArmed = false;
    this.hipArmed = false;
    this.rollSide = null;
    this.rollReversals = 0;
    this.lastDisplacedMs = timestampMs;
  }

  /**
   * Feed one pose frame. Returns the movement events emitted by this frame
   * (empty when nothing new happened, when landmarks are missing, or when visibility is low).
   */
  detect(landmarks: Landmark[] | null | undefined, timestampMs: number): MovementKind[] {
    const events: MovementKind[] = [];
    if (!landmarks || landmarks.length <= LANDMARK.RIGHT_KNEE) {
      this.onMissing(timestampMs);
      return events;
    }
    const coreOk =
      this.isVisible(landmarks, LANDMARK.LEFT_SHOULDER) &&
      this.isVisible(landmarks, LANDMARK.RIGHT_SHOULDER) &&
      this.isVisible(landmarks, LANDMARK.LEFT_HIP) &&
      this.isVisible(landmarks, LANDMARK.RIGHT_HIP);
    if (!coreOk) {
      this.onMissing(timestampMs);
      return events;
    }
    this._visible = true;

    const ls = landmarks[LANDMARK.LEFT_SHOULDER];
    const rs = landmarks[LANDMARK.RIGHT_SHOULDER];
    const lh = landmarks[LANDMARK.LEFT_HIP];
    const rh = landmarks[LANDMARK.RIGHT_HIP];

    /* ---- arm-raise: either wrist clearly above its shoulder, then back down ---- */
    const armState = (shIdx: number, wrIdx: number): "up" | "down" | "mid" | "none" => {
      if (!this.isVisible(landmarks, shIdx) || !this.isVisible(landmarks, wrIdx)) return "none";
      const sh = landmarks[shIdx];
      const wr = landmarks[wrIdx];
      if (wr.y < sh.y - this.cfg.armRaiseMargin) return "up";
      if (wr.y > sh.y + this.cfg.armRestMargin) return "down";
      return "mid";
    };
    const leftArm = armState(LANDMARK.LEFT_SHOULDER, LANDMARK.LEFT_WRIST);
    const rightArm = armState(LANDMARK.RIGHT_SHOULDER, LANDMARK.RIGHT_WRIST);
    if (leftArm === "up" || rightArm === "up") {
      if (this.armArmed) {
        this.armArmed = false;
        this.tryEmit("arm", timestampMs, events);
      }
    } else if (leftArm === "down" || rightArm === "down") {
      this.armArmed = true;
    }

    /* ---- side-bend / duck: shoulder line tilted from horizontal, then back near level ---- */
    const dx = rs.x - ls.x;
    const dy = rs.y - ls.y;
    const angleDeg = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
    if (angleDeg >= this.cfg.duckAngleDeg) {
      if (this.duckArmed) {
        this.duckArmed = false;
        this.tryEmit("duck", timestampMs, events);
      }
    } else if (angleDeg <= this.cfg.duckReleaseDeg) {
      this.duckArmed = true;
    }

    /* ---- squat / jump: hip centre leaves the standing baseline, then returns ---- */
    const hipY = (lh.y + rh.y) / 2;
    if (this.hipBaseline === null) {
      this.hipBaseline = hipY;
      this.hipArmed = true;
    } else {
      const disp = hipY - this.hipBaseline;
      if (this.hipArmed) {
        if (disp >= this.cfg.hipDropThreshold || disp <= -this.cfg.hipRiseThreshold) {
          this.hipArmed = false;
          this.lastDisplacedMs = timestampMs;
          this.tryEmit("jump", timestampMs, events);
        } else if (Math.abs(disp) <= this.cfg.hipRestBand) {
          // Recalibrate the standing baseline slowly while the person stands still.
          this.hipBaseline += this.cfg.baselineAlpha * disp;
        }
      } else if (Math.abs(disp) <= this.cfg.hipRestBand) {
        this.hipArmed = true;
      } else if (timestampMs - this.lastDisplacedMs > this.cfg.hipRelockMs) {
        // Still far from the old baseline after a long time (camera or stance changed):
        // re-learn slowly. No rep is emitted while doing this.
        this.hipBaseline += this.cfg.baselineAlpha * disp;
      }
    }

    /* ---- shoulder-roll: full left/right/left (or right/left/right) oscillation cycle ---- */
    const tilt = ls.y - rs.y;
    if (Math.abs(tilt) > this.cfg.rollMaxTilt) {
      // A strong side tilt is a side-bend, not a shoulder roll: drop any partial roll cycle
      // so alternating side-bends cannot count as shoulder rolls.
      this.rollSide = null;
      this.rollReversals = 0;
    } else {
      let side: "L" | "R" | null = null;
      if (tilt > this.cfg.rollSwing) side = "R"; // right shoulder higher (smaller y)
      else if (tilt < -this.cfg.rollSwing) side = "L"; // left shoulder higher
      if (side !== null && side !== this.rollSide) {
        this.rollSide = side;
        this.rollReversals++;
        if (this.rollReversals >= 2) {
          this.rollReversals = 0;
          this.tryEmit("roll", timestampMs, events);
        }
      }
    }

    return events;
  }
}
