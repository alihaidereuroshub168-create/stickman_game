import { useEffect, useRef, useState, type ReactNode } from "react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { useApp } from "../state/store";
import {
  buildMission,
  REP_TARGET,
  type ActionKind,
  type MissionController,
} from "../three/missionScene";
// Phase 4B: camera mode = HAND gestures only (HandLandmarker + hand_landmarker.task).
// NOTE: full-body pose counting (src/lib/pose.ts + pose_landmarker_lite.task) is kept in the repo
// for a LATER phase as an optional mode; the camera panel must not load/run the pose model here.
import {
  GestureMovementDetector,
  HAND_CONFIG,
  HAND_CONNECTIONS,
  HAND_LANDMARK,
  type HandGesture,
  type HandLandmark,
} from "../lib/hand";

type Reps = Record<ActionKind, number>;
const ZERO_REPS: Reps = { jump: 0, duck: 0, arm: 0, roll: 0 };

const REP_CARDS: { kind: ActionKind; id: string; label: string }[] = [
  { kind: "jump", id: "repJump", label: "🦵 Squat / Jump" },
  { kind: "duck", id: "repDuck", label: "🧎 Side-bend" },
  { kind: "arm", id: "repArm", label: "🙌 Arm-raise" },
  { kind: "roll", id: "repRoll", label: "🔄 Shoulder-roll" },
];

const LOCKED_OVERLAY = "🔒 Focus session ke baad 3D mission unlock hoga";
const READY_OVERLAY = "🎮 3D Mission ready hai — neeche wala button dabao!";
const FAILED_OVERLAY =
  "⚠️ 3D game nahi chal saka — file ko Chrome mein kholo. Buttons se mission phir bhi complete hoga.";
const HEARTS_MSG =
  "💥 Oops! Hearts khatam — lekin haar nahi mani, hearts refill ho gaye. Movements par focus rakho, mission phir bhi complete hoga.";

/* camera counting texts (Roman Urdu, same style as the rest of the app) */
const CAM_LOADING_NOTE = "⏳ Camera AI load ho raha hai...";
const CAM_READY_NOTE = "✋ Camera ready — hath ke gestures count honge";
const CAM_NO_HAND_NOTE = "🙈 Hath detect nahi ho raha — hath camera ke samne lao";
const HAND_GUIDE_TEXT = "✊ Squat/Jump · ✌️ Side-bend · 🖐️ Arm-raise · 👍 Shoulder-roll";
const CAM_UNAVAILABLE_NOTE =
  "⚠️ Is browser mein camera nahi khul sakta. Keyboard/buttons se pura mission chalega.";
const CAM_DENIED_NOTE =
  "⚠️ Camera permission nahi mili. Koi baat nahi — keyboard/buttons se pura mission chalega. Full version mein bhi keyboard mode fallback hoga.";

const CAM_START_LABEL = "📷 Camera on karo — movements count karo";
const CAM_STOP_LABEL = "⏹️ Camera band karo";

/* gesture feedback: gesture name + the mission rep it triggers (one hand, either hand) */
const FEEDBACK: Record<ActionKind, { count: string; detect: string }> = {
  jump: { count: "✊ Fist — Squat count!", detect: "✊ Fist detect hua (mission chalu nahi)" },
  duck: { count: "✌️ Peace — Side-bend count!", detect: "✌️ Peace detect hua (mission chalu nahi)" },
  arm: { count: "🖐️ Open palm — Arm-raise count!", detect: "🖐️ Open palm detect hua (mission chalu nahi)" },
  roll: { count: "👍 Thumbs up — Shoulder-roll count!", detect: "👍 Thumbs up detect hua (mission chalu nahi)" },
};

function drawHandSkeleton(
  canvas: HTMLCanvasElement | null,
  landmarks: HandLandmark[] | null,
  width: number,
  height: number,
): void {
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || landmarks.length < 21) return;
  const ok = (i: number) => {
    const p = landmarks[i];
    // MediaPipe hand landmarks carry no visibility; gate only on finite x/y.
    return !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
  };
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(3, width / 140);
  ctx.strokeStyle = "rgba(34, 211, 238, 0.95)";
  for (const [a, b] of HAND_CONNECTIONS) {
    if (!ok(a) || !ok(b)) continue;
    ctx.beginPath();
    ctx.moveTo(landmarks[a].x * width, landmarks[a].y * height);
    ctx.lineTo(landmarks[b].x * width, landmarks[b].y * height);
    ctx.stroke();
  }
  ctx.fillStyle = "#fde047";
  for (let i = 0; i < 21; i++) {
    if (!ok(i)) continue;
    const r = i === HAND_LANDMARK.WRIST ? Math.max(5, width / 85) : Math.max(3.5, width / 120);
    ctx.beginPath();
    ctx.arc(landmarks[i].x * width, landmarks[i].y * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function successMsg(total: number): ReactNode {
  return (
    <>
      🎉 <b>Mission complete!</b> Tumhari neck, shoulder aur back stretching + eye break asal mein ho gayi —
      khelte khelte. <b>+{total} coins</b> mile. Ab 3D office mein Plant (🪙50) khareed kar dekho, phir fresh
      ho kar kaam par wapas!
    </>
  );
}

export default function MissionCard() {
  const { missionUnlocked, completeMission } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MissionController | null>(null);
  const completeRef = useRef(completeMission);
  completeRef.current = completeMission;

  const [mode, setMode] = useState<"idle" | "playing" | "complete">("idle");
  /* full screen mission: native Fullscreen API, or a fixed overlay when the browser refuses */
  const [fsActive, setFsActive] = useState(false);
  const [fsFallback, setFsFallback] = useState(false);
  const [renderFailed, setRenderFailed] = useState(false);
  const [reps, setReps] = useState<Reps>(ZERO_REPS);
  const [gameCoins, setGameCoins] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [earned, setEarned] = useState(0);
  const [msg, setMsg] = useState<ReactNode>(null);

  const playing = mode === "playing";
  const playingRef = useRef(playing);
  playingRef.current = playing;

  /* camera counting state (processing stays in the browser; nothing is uploaded or recorded) */
  const [camPhase, setCamPhase] = useState<"off" | "loading" | "ready">("off");
  const [camOpen, setCamOpen] = useState(false);
  const [camNote, setCamNote] = useState("");
  const [feedback, setFeedback] = useState("");
  const [handDetected, setHandDetected] = useState(false);
  const [handGesture, setHandGesture] = useState<HandGesture | null>(null);
  const [handGuidance, setHandGuidance] = useState("");
  const camVideoRef = useRef<HTMLVideoElement>(null);
  const skeletonRef = useRef<HTMLCanvasElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const detectorRef = useRef<GestureMovementDetector | null>(null);
  const sessionRef = useRef(0);
  const animRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const inferPausedRef = useRef(false);
  const processRef = useRef<(landmarks: HandLandmark[] | null, tsMs: number) => ActionKind[]>(() => []);

  /* one pipeline for hand frames (inference loop and dev test hook both come through here) */
  processRef.current = (landmarks, tsMs) => {
    const detector = detectorRef.current;
    if (!detector) return [];
    const v = camVideoRef.current;
    const sc = skeletonRef.current;
    const w = sc?.clientWidth || v?.videoWidth || 640;
    const h = sc?.clientHeight || v?.videoHeight || 480;
    drawHandSkeleton(sc, landmarks, w, h);
    const events = detector.detect(landmarks, tsMs);
    const visible = detector.visible;
    setCamNote(visible ? CAM_READY_NOTE : CAM_NO_HAND_NOTE);
    setHandDetected(visible);
    setHandGesture(detector.current);
    if (!visible) {
      setHandGuidance("Hath poora frame mein lao, camera se thoda door rakho, samne roshni ho");
    } else if (detector.current === null) {
      setHandGuidance("Gesture saaf banao: ✊ ✌️ 🖐️ 👍 mein se ek, aadha second roko");
    } else {
      setHandGuidance("");
    }
    if (events.length > 0) {
      const inMission = playingRef.current;
      for (const kind of events) {
        if (inMission) controllerRef.current?.doAction(kind);
        setFeedback(FEEDBACK[kind][inMission ? "count" : "detect"]);
      }
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => {
        feedbackTimerRef.current = null;
        setFeedback("");
      }, 1100);
    }
    return events;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let controller: MissionController;
    try {
      controller = buildMission(canvas, {
        onCoin: (total) => setGameCoins(total),
        onHearts: (h) => setHearts(h),
        onRep: (kind, count) => setReps((prev) => ({ ...prev, [kind]: count })),
        onHeartsRefill: () => setMsg(HEARTS_MSG),
        onComplete: (gc) => {
          const total = 100 + gc;
          setMode("complete");
          setEarned(total);
          setMsg(successMsg(total));
          completeRef.current(gc);
        },
      });
    } catch (err) {
      console.error("3D mission could not start:", err);
      setRenderFailed(true);
      return;
    }
    controllerRef.current = controller;
    setRenderFailed(!controller.renderOk);
    if (import.meta.env.DEV) {
      (window as unknown as { __sbMission?: MissionController }).__sbMission = controller;
    }
    return () => {
      controllerRef.current = null;
      if (import.meta.env.DEV) {
        delete (window as unknown as { __sbMission?: MissionController }).__sbMission;
      }
      controller.dispose();
    };
  }, []);

  /* keyboard controls: only while the mission is running */
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.code === "Space" || e.key === "ArrowUp") {
        e.preventDefault();
        controllerRef.current?.doAction("jump");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        controllerRef.current?.doAction("duck");
      } else if (e.key === "w" || e.key === "W") {
        controllerRef.current?.doAction("arm");
      } else if (e.key === "r" || e.key === "R") {
        controllerRef.current?.doAction("roll");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing]);

  /* stop the camera stream, inference loop and landmarker when the card unmounts */
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      sessionRef.current += 1;
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRef.current = 0;
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
      const lm = landmarkerRef.current;
      landmarkerRef.current = null;
      if (lm) {
        try {
          lm.close();
        } catch {
          // landmarker already closed
        }
      }
      detectorRef.current = null;
      const stream = camStreamRef.current;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    };
  }, []);

  /* dev-only test hook: feed synthetic hand landmarks through the real gesture pipeline */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as {
      __sbCam?: {
        process: (landmarks: HandLandmark[] | null, tsMs?: number) => ActionKind[];
        skeletonInk: () => number;
        pause: () => void;
        resume: () => void;
      };
    };
    w.__sbCam = {
      process: (landmarks, tsMs) => processRef.current(landmarks, tsMs ?? performance.now()),
      pause: () => {
        inferPausedRef.current = true;
      },
      resume: () => {
        inferPausedRef.current = false;
      },
      skeletonInk: () => {
        const c = skeletonRef.current;
        if (!c) return 0;
        // Copy to a throwaway canvas so the overlay canvas itself is never read back.
        const tmp = document.createElement("canvas");
        tmp.width = c.width;
        tmp.height = c.height;
        const tctx = tmp.getContext("2d", { willReadFrequently: true });
        if (!tctx) return 0;
        tctx.drawImage(c, 0, 0);
        const data = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
        let n = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n++;
        return n;
      },
    };
    return () => {
      delete w.__sbCam;
    };
  }, []);

  const act = (kind: ActionKind) => controllerRef.current?.doAction(kind);

  /* the shell holds the canvas and the camera panel together, so the video element is never
     re-parented and the stream keeps running when the layout goes full screen */
  const enterFullscreen = () => {
    const el = shellRef.current;
    if (!el) return;
    setFsActive(true);
    setFsFallback(false);
    try {
      const p = el.requestFullscreen?.();
      if (p && typeof p.catch === "function") p.catch(() => setFsFallback(true));
      else if (!p) setFsFallback(true);
    } catch {
      setFsFallback(true);
    }
  };

  const exitFullscreen = () => {
    if (document.fullscreenElement) {
      try {
        void document.exitFullscreen?.().catch(() => undefined);
      } catch {
        // already out of full screen
      }
    }
    setFsActive(false);
    setFsFallback(false);
  };

  /* Esc leaves native full screen by itself; this also handles the CSS fallback mode. */
  useEffect(() => {
    if (!fsActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        exitFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fsActive]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setFsActive(false);
        setFsFallback(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  /* page scroll lock only for the CSS overlay fallback (native full screen blocks it already) */
  useEffect(() => {
    if (!(fsActive && fsFallback)) return;
    document.body.classList.add("fs-lock");
    return () => document.body.classList.remove("fs-lock");
  }, [fsActive, fsFallback]);

  const startMission = () => {
    const controller = controllerRef.current;
    if (!missionUnlocked || !controller || playing) return;
    setReps(ZERO_REPS);
    setGameCoins(0);
    setHearts(3);
    setMsg(null);
    setEarned(0);
    setMode("playing");
    controller.start();
    enterFullscreen();
  };

  const stopCamera = () => {
    sessionRef.current += 1;
    if (animRef.current) cancelAnimationFrame(animRef.current);
    animRef.current = 0;
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = null;
    const lm = landmarkerRef.current;
    landmarkerRef.current = null;
    if (lm) {
      try {
        lm.close();
      } catch {
        // landmarker already closed
      }
    }
    detectorRef.current = null;
    const stream = camStreamRef.current;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (camVideoRef.current) camVideoRef.current.srcObject = null;
    drawHandSkeleton(skeletonRef.current, null, skeletonRef.current?.width ?? 640, skeletonRef.current?.height ?? 480);
    setFeedback("");
    setCamPhase("off");
    setCamOpen(false);
    setCamNote("");
    setHandDetected(false);
    setHandGesture(null);
    setHandGuidance("");
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamOpen(true);
      setCamNote(CAM_UNAVAILABLE_NOTE);
      return;
    }
    const session = ++sessionRef.current;
    setCamOpen(true);
    setCamNote(CAM_LOADING_NOTE);
    setCamPhase("loading");

    const fail = (stage: string, err?: unknown) => {
      console.error(`camera: FAILED at ${stage}`, err);
      if (session === sessionRef.current) {
        const stream = camStreamRef.current;
        if (stream) stream.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
        const video = camVideoRef.current;
        if (video) video.srcObject = null;
        const lm = landmarkerRef.current;
        landmarkerRef.current = null;
        if (lm) {
          try {
            lm.close();
          } catch {
            // ignore
          }
        }
        detectorRef.current = null;
        setCamPhase("off");
        setCamNote(
          `⚠️ Camera AI load nahi hua (stage: ${stage}). Keyboard/buttons se pura mission chalega — page reload karke phir try kar sakte ho.`,
        );
        setCamOpen(true);
      }
    };

    const withTimeout = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> =>
      Promise.race([
        p,
        new Promise<T>((_, reject) =>
          window.setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms),
        ),
      ]);

    // Stage 1: getUserMedia (permission + stream)
    let stream: MediaStream;
    try {
      console.log("camera: requesting stream...");
      try {
        stream = await withTimeout(
          navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
          }),
          15000,
          "getUserMedia",
        );
      } catch (e) {
        console.log("camera: ideal constraints failed, trying basic video", e);
        stream = await withTimeout(navigator.mediaDevices.getUserMedia({ video: true }), 15000, "getUserMedia");
      }
    } catch (err) {
      console.error("camera: stream FAILED", err);
      if (session === sessionRef.current) {
        setCamPhase("off");
        setCamNote(CAM_DENIED_NOTE);
        setCamOpen(true);
      }
      return;
    }
    if (session !== sessionRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    console.log("camera: stream ok");
    camStreamRef.current = stream;
    const video = camVideoRef.current;
    if (video) {
      video.srcObject = stream;
      try {
        await withTimeout(video.play(), 5000, "video.play");
      } catch (e) {
        console.log("camera: video.play warning", e);
      }
    }

    // Stage 2-4: module, wasm, landmarker
    let landmarker: HandLandmarker;
    try {
      console.log("camera: loading mediapipe module...");
      const { FilesetResolver, HandLandmarker } = await withTimeout(
        import("@mediapipe/tasks-vision"),
        15000,
        "import tasks-vision",
      );
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      console.log("camera: module ok");

      console.log("camera: init wasm...");
      const base = import.meta.env.BASE_URL;
      const fileset = await withTimeout(
        FilesetResolver.forVisionTasks(`${base}mediapipe-wasm`),
        15000,
        "wasm init",
      );
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      console.log("camera: wasm ok");

      const common = {
        runningMode: "VIDEO" as const,
        numHands: 1,
        minHandDetectionConfidence: HAND_CONFIG.minHandDetectionConfidence,
        minHandPresenceConfidence: HAND_CONFIG.minHandPresenceConfidence,
        minTrackingConfidence: HAND_CONFIG.minTrackingConfidence,
      };
      const modelAssetPath = `${base}models/hand_landmarker.task`;

      console.log("camera: creating landmarker (GPU)...");
      try {
        landmarker = await withTimeout(
          HandLandmarker.createFromOptions(fileset, {
            ...common,
            baseOptions: { modelAssetPath, delegate: "GPU" },
          }),
          15000,
          "landmarker GPU",
        );
      } catch (e) {
        console.log("camera: GPU failed, trying CPU", e);
        landmarker = await withTimeout(
          HandLandmarker.createFromOptions(fileset, {
            ...common,
            baseOptions: { modelAssetPath, delegate: "CPU" },
          }),
          15000,
          "landmarker CPU",
        );
      }
    } catch (err) {
      console.error("camera: AI FAILED", err);
      fail(err instanceof Error ? err.message : "unknown", err);
      return;
    }
    if (session !== sessionRef.current) {
      try {
        landmarker.close();
      } catch {
        // ignore
      }
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    console.log("camera: landmarker ready");
    landmarkerRef.current = landmarker;
    detectorRef.current = new GestureMovementDetector();
    setCamPhase("ready");
    setCamNote(CAM_READY_NOTE);

    let lastInfer = 0;
    let lastVideoTime = -1;
    const tick = (now: number) => {
      animRef.current = 0;
      if (session !== sessionRef.current) return;
      const lm = landmarkerRef.current;
      const v = camVideoRef.current;
      if (lm && v && v.readyState >= 2 && now - lastInfer >= 33 && !inferPausedRef.current) {
        lastInfer = now;
        if (v.currentTime !== lastVideoTime) {
          lastVideoTime = v.currentTime;
          let landmarks: HandLandmark[] | null = null;
          try {
            const res = lm.detectForVideo(v, now);
            const first = res.landmarks && res.landmarks[0];
            if (first && first.length) {
              landmarks = first.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? undefined }));
            }
          } catch {
            landmarks = null;
          }
          processRef.current(landmarks, now);
        }
      }
      if (session === sessionRef.current) animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
  };

  const toggleCamera = () => {
    if (camPhase === "loading" || camPhase === "ready" || camStreamRef.current) {
      stopCamera();
      return;
    }
    void startCamera();
  };

  let missionBtnLabel = "🎮 Break Mission shuru karo (3D level)";
  if (!missionUnlocked) missionBtnLabel = "🔒 Pehle focus session complete karo";
  else if (playing) missionBtnLabel = "🎮 Mission chal raha hai — movements karo!";
  else if (mode === "complete") missionBtnLabel = "🎮 Ek aur break mission khelo";

  let overlay: string | null = READY_OVERLAY;
  if (renderFailed) overlay = FAILED_OVERLAY;
  else if (playing) overlay = null;
  else if (!missionUnlocked) overlay = LOCKED_OVERLAY;
  else if (mode === "complete") overlay = `🎉 Mission complete! +${earned} coins`;

  const camActive = camPhase === "loading" || camPhase === "ready";

  return (
    <section className="card">
      <h2>
        🎮 Break Mission — 3D Bug Runner <span className="badge">3D Level · Three.js</span>
      </h2>
      <p className="sub">
        Asal movements hi controls hain: <b>Jump/Squat</b> se Bug ke upar se, <b>Side-bend/Duck</b> se
        Deadline ke neeche se, <b>Arm-raise</b> se coins, <b>Shoulder-roll</b> boss ke liye. Demo mein har
        movement <b>3 dafa</b> = mission complete, stretching asal mein ho jayegi. Camera mode mein ek
        hath ka gesture hi movement hai: ✊ fist = Squat/Jump, ✌️ peace = Side-bend, 🖐️ open palm =
        Arm-raise, 👍 thumbs up = Shoulder-roll.
      </p>
      <div
        className={"missionShell" + (fsActive ? " is-fs" : "") + (fsActive && fsFallback ? " fs-fallback" : "")}
        id="missionShell"
        ref={shellRef}
      >
      <div className="gameWrap">
        <canvas id="game3d" ref={canvasRef}></canvas>
        <div className="hud" id="hudCoins">
          🪙 {gameCoins}
        </div>
        <div className="hud" id="hudHearts">
          {hearts > 0 ? "❤️".repeat(hearts) : "💔"}
        </div>
        {mode === "complete" && fsActive ? (
          <div className="fsComplete" id="fsComplete">
            <div className="fsCompleteText">{successMsg(earned)}</div>
            <div className="fsCompleteBtns">
              <button className="goldBtn" id="fsAgainBtn" onClick={startMission}>
                🔁 Ek aur mission
              </button>
              <button className="ghost" id="fsCloseBtn" onClick={exitFullscreen}>
                ✕ Band karo
              </button>
            </div>
          </div>
        ) : (
          overlay && <div id="gameOverlay">{overlay}</div>
        )}
        {fsActive && msg && mode === "playing" && <div className="fsToast">{msg}</div>}
      </div>
      {fsActive && (
        <button className="fsExit" id="fsExit" onClick={exitFullscreen}>
          ✕ Band karo
        </button>
      )}
      <div className="reps">
        {REP_CARDS.map((card) => {
          const count = reps[card.kind];
          const done = count >= REP_TARGET;
          return (
            <div className={"rep" + (done ? " done" : "")} id={card.id} key={card.kind}>
              {card.label}
              <b>
                {Math.min(count, REP_TARGET)} / {REP_TARGET}
              </b>
            </div>
          );
        })}
      </div>
      <div className="controls">
        <button className="primary" id="btnJump" disabled={!playing} onClick={() => act("jump")}>
          ⬆️ Jump / Squat<small>Space ya ↑</small>
        </button>
        <button className="violet" id="btnDuck" disabled={!playing} onClick={() => act("duck")}>
          ⬇️ Side-bend<small>↓ key</small>
        </button>
        <button className="primary" id="btnArm" disabled={!playing} onClick={() => act("arm")}>
          🙌 Arm-raise<small>W key</small>
        </button>
        <button className="violet" id="btnRoll" disabled={!playing} onClick={() => act("roll")}>
          🔄 Shoulder-roll<small>R key</small>
        </button>
      </div>
      <div className="row missionBtnRow" style={{ marginTop: 12 }}>
        <button
          className="goldBtn"
          id="missionBtn"
          disabled={!missionUnlocked || playing}
          onClick={startMission}
        >
          {missionBtnLabel}
        </button>
      </div>
      <div className={"msg" + (msg ? " show" : "")} id="missionMsg">
        {msg}
      </div>
      <p className="note">
        📷 Camera mode (hands only): hath ke gestures MediaPipe se browser ke andar count honge —
        keyboard/buttons hamesha kaam karte hain, camera optional hai.
      </p>
      <div className="camDock" id="camDock">
        <div className="row fsCamBtnRow" style={{ marginTop: 10 }}>
          <button className="ghost" id="camBtn" onClick={toggleCamera}>
            {fsActive
              ? camActive
                ? "⏹️ Camera band karo"
                : "📷 Camera on karo"
              : camActive
                ? CAM_STOP_LABEL
                : CAM_START_LABEL}
          </button>
        </div>
        <div className={"camWrap" + (camOpen ? " show" : "")} id="camWrap">
          <div className="camStage">
            <video id="camVideo" ref={camVideoRef} autoPlay playsInline muted></video>
            <canvas id="camSkeleton" ref={skeletonRef} width={640} height={480}></canvas>
            <div className={"camFeedback" + (feedback ? " show" : "")} id="camFeedback">
              {feedback}
            </div>
          </div>
          <p className="note" id="camNote">
            {camNote}
          </p>
          <p className="note camStatus" id="camStatus" style={{ color: "var(--mut)", fontSize: 12 }}>
            Hath detected: {handDetected ? "haan" : "nahi"} · Gesture: {handGesture ?? "—"}
            {handGuidance ? ` — ${handGuidance}` : ""}
          </p>
          <p className="note handGuide" id="handGuide">
            {HAND_GUIDE_TEXT}
          </p>
        </div>
      </div>
      <p className="note" id="camPrivacy">
        🔒 Privacy: camera processing sirf is browser ke andar hoti hai — video record ya upload nahi hoti
        aur device se bahar nahi jati. Camera band karte hi stream ruk jati hai.
      </p>
      </div>
    </section>
  );
}
