import { useApp } from "../state/store";
import { fmt } from "../lib/format";

const DURATIONS = [
  { value: 10, label: "⚡ Demo — 10 seconds" },
  { value: 1500, label: "🍅 Pomodoro — 25 minutes" },
  { value: 3000, label: "💻 Deep work — 50 minutes" },
];

export default function FocusTimer() {
  const {
    task,
    setTask,
    durationSec,
    setDuration,
    remainingSec,
    focusPhase,
    focusStatus,
    focusBtnLabel,
    toggleFocus,
    resetFocus,
  } = useApp();

  const progress = durationSec ? ((durationSec - remainingSec) / durationSec) * 100 : 0;

  return (
    <section className="card">
      <h2>⏱️ Focus Session</h2>
      <p className="sub">
        Task likho, timer chalao. Session complete = break mission unlock. Demo ke liye 10-second wala
        option rakha hai taake Sir ko pura flow foran dikha sako.
      </p>
      <label htmlFor="taskInput">Aaj ka task</label>
      <input
        id="taskInput"
        type="text"
        placeholder="e.g. RideLockr ka login screen fix karna"
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      <label htmlFor="durSelect">Session duration</label>
      <select
        id="durSelect"
        value={durationSec}
        onChange={(e) => setDuration(parseInt(e.target.value, 10))}
        disabled={focusPhase === "running"}
      >
        {DURATIONS.map((d) => (
          <option key={d.value} value={d.value}>
            {d.label}
          </option>
        ))}
      </select>
      <div className="timerBig" id="timerText">
        {fmt(remainingSec)}
      </div>
      <div className="timerState" id="timerState">
        {focusStatus}
      </div>
      <div className="bar">
        <i id="focusBar" style={{ width: `${progress}%` }}></i>
      </div>
      <div className="row">
        <button className="primary" id="focusBtn" onClick={toggleFocus}>
          {focusBtnLabel}
        </button>
        <button className="ghost" id="resetBtn" onClick={resetFocus}>
          ↺ Reset
        </button>
      </div>
    </section>
  );
}
