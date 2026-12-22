import { useEffect, useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, Plus, Timer as TimerIcon, CheckCircle2 } from 'lucide-react';

type Mode = 'focus' | 'exam' | 'break' | 'custom';

type Preset = { label: string; minutes: number; mode: Mode };

const PRESETS: Preset[] = [
  { label: 'Pomodoro 25', minutes: 25, mode: 'focus' },
  { label: 'Deep Work 50', minutes: 50, mode: 'focus' },
  { label: 'Exam 60', minutes: 60, mode: 'exam' },
  { label: 'Quick Quiz 15', minutes: 15, mode: 'exam' },
  { label: 'Break 10', minutes: 10, mode: 'break' },
];

const STORAGE_KEY = 'scm_timer_state_v1';

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}` : `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;
}

export default function TimerPage() {
  const [label, setLabel] = useState('Study Session');
  const [minutes, setMinutes] = useState(25);
  const [secondsInput, setSecondsInput] = useState(0);
  const [mode, setMode] = useState<Mode>('focus');
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionsDone, setSessionsDone] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s?.label === 'string') setLabel(s.label);
      if (typeof s?.minutes === 'number') setMinutes(s.minutes);
      if (typeof s?.secondsInput === 'number') setSecondsInput(s.secondsInput);
      if (typeof s?.mode === 'string') setMode(s.mode);
      if (typeof s?.totalSeconds === 'number') setTotalSeconds(s.totalSeconds);
      if (typeof s?.remaining === 'number') setRemaining(s.remaining);
      if (typeof s?.running === 'boolean') setRunning(false); // don't auto-run on reload
      if (typeof s?.sessionsDone === 'number') setSessionsDone(s.sessionsDone);
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ label, minutes, secondsInput, mode, totalSeconds, remaining, running, sessionsDone }));
  }, [label, minutes, secondsInput, mode, totalSeconds, remaining, running, sessionsDone]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          clearInterval(t);
          setRunning(false);
          setSessionsDone(c => c + 1);
          try { void new AudioContext().close(); } catch {}
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const applyTime = (m: number, s = 0, newMode?: Mode, newLabel?: string) => {
    const total = Math.max(5, Math.floor(m) * 60 + Math.max(0, Math.floor(s)));
    setMinutes(Math.floor(m));
    setSecondsInput(Math.floor(s));
    if (newMode) setMode(newMode);
    if (newLabel) setLabel(newLabel);
    setTotalSeconds(total);
    setRemaining(total);
    setRunning(false);
  };

  const progress = useMemo(() => totalSeconds > 0 ? ((totalSeconds - remaining) / totalSeconds) * 100 : 0, [totalSeconds, remaining]);
  const done = remaining === 0 && totalSeconds > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Focus Timer</h1>
        <p className="page-sub">Set your own time for study, exam practice, or breaks. Works on desktop and mobile.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card-pad">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className="mx-auto md:mx-0 relative w-56 h-56 shrink-0">
              <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(#4f46e5 ${progress * 3.6}deg, rgba(148,163,184,0.25) 0deg)` }} />
              <div className="absolute inset-3 rounded-full bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
                <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">{mode}</div>
                <div className="text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums">{fmt(remaining)}</div>
                <div className="text-xs text-slate-500 mt-2 line-clamp-2">{label}</div>
              </div>
            </div>

            <div className="flex-1 space-y-4 w-full">
              {done && (
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 text-sm flex items-center gap-2">
                  <CheckCircle2 size={16}/> Time is up. Great work — take a short break or start another session.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Session label</label>
                  <input className="input" value={label} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Math practice" />
                </div>
                <div>
                  <label className="label">Mode</label>
                  <select className="input" value={mode} onChange={e=>setMode(e.target.value as Mode)}>
                    <option value="focus">Focus / Study</option>
                    <option value="exam">Exam Practice</option>
                    <option value="break">Break</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="label">Minutes</label>
                  <input type="number" min={0} className="input" value={minutes} onChange={e=>setMinutes(Number(e.target.value))} />
                </div>
                <div>
                  <label className="label">Seconds</label>
                  <input type="number" min={0} max={59} className="input" value={secondsInput} onChange={e=>setSecondsInput(Number(e.target.value))} />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={() => { if (remaining === 0) { setRemaining(totalSeconds); setRunning(true); return; } setRunning(r => !r); }} className="btn-primary">
                  {running ? <Pause size={16}/> : <Play size={16}/>} {running ? 'Pause' : (remaining === 0 ? 'Restart' : 'Start')}
                </button>
                <button onClick={() => { setRunning(false); setRemaining(totalSeconds); }} className="btn-secondary"><RotateCcw size={16}/> Reset</button>
                <button onClick={() => applyTime(minutes, secondsInput, mode, label)} className="btn-secondary"><TimerIcon size={16}/> Set Time</button>
              </div>

              <div className="text-sm text-slate-500">
                Sessions completed: <span className="font-semibold text-slate-800 dark:text-slate-100">{sessionsDone}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card-pad space-y-4">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2"><Plus size={16} className="text-brand-600"/> Quick presets</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
            {PRESETS.map(p => (
              <button key={p.label} onClick={() => applyTime(p.minutes, 0, p.mode, p.label)}
                className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition">
                <div className="font-medium text-slate-800 dark:text-slate-100">{p.label}</div>
                <div className="text-xs text-slate-500 mt-0.5 capitalize">{p.mode} - {p.minutes} min</div>
              </button>
            ))}
          </div>
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-xs text-amber-800 dark:text-amber-200">
            Tip: for a real exam simulation, choose “Exam 60” and use it alongside the Daily Exam page.
          </div>
        </div>
      </div>
    </div>
  );
}
