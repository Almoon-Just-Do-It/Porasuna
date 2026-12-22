import { useEffect, useState } from 'react';
import { get, post, put } from '../lib/api';
import type { PlanDay } from '../types';
import { statusBadge } from '../lib/utils';
import { CalendarDays, RefreshCw, CheckCircle2, Clock, Play } from 'lucide-react';

export default function PlannerPage() {
  const [days, setDays] = useState<PlanDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [target, setTarget] = useState('both');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0,10));

  const load = async () => { setLoading(true); try { setDays(await get('/planner')); } catch(e){console.error(e);} finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const generate = async () => {
    setGenerating(true);
    try { await post('/planner/generate', { start_date: startDate, days: 30, target_exam: target }); await load(); }
    catch(e:any){ alert(e.message); } finally { setGenerating(false); }
  };

  const updateSession = async (id: number, status: string) => {
    try { await put(`/planner/sessions/${id}`, { status }); await load(); } catch(e:any){ alert(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">30-Day Study Plan</h1>
          <p className="page-sub">Adaptive schedule around your job (7AM-5PM). Missed sessions are auto-marked and can be rebalanced by regenerating.</p>
        </div>
      </div>

      <div className="card-pad">
        <div className="flex flex-col md:flex-row gap-3 md:items-end">
          <div>
            <label className="label">Start date</label>
            <input type="date" className="input" value={startDate} onChange={e=>setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Target exam</label>
            <select className="input" value={target} onChange={e=>setTarget(e.target.value)}>
              <option value="both">Both (BB + BCS + Cloud IT)</option>
              <option value="bangladesh_bank">Bangladesh Bank ICT</option>
              <option value="bcs">BCS (50th)</option>
            </select>
          </div>
          <button onClick={generate} disabled={generating} className="btn-primary"><RefreshCw size={16} className={generating?'animate-spin':''}/> {generating?'Generating...':'Generate / Regenerate Plan'}</button>
        </div>
        <p className="text-xs text-slate-500 mt-3">Generates a 30-day roadmap (Days 1-20 study modules, Days 21-30 full model test focus) based on your syllabus and default routine.</p>
      </div>

      {loading ? <div className="text-slate-500">Loading plan...</div> : days.length === 0 ? (
        <div className="card-pad text-center py-12">
          <CalendarDays className="mx-auto text-slate-300 mb-3" size={40} />
          <h3 className="font-semibold text-slate-800 dark:text-white">No study plan yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-4">Generate your personalized 30-day plan to get started.</p>
          <button onClick={generate} className="btn-primary">Generate Plan</button>
        </div>
      ) : (
        <div className="space-y-4">
          {days.map(day => (
            <div key={day.id} className="card overflow-hidden">
              <div className="px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-brand-600 bg-brand-50 dark:bg-brand-950/40 px-2 py-1 rounded-lg">Day {day.day_number}</span>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{day.title}</h3>
                    <span className={`${statusBadge(day.status)} capitalize`}>{day.status.replace('_',' ')}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{day.plan_date || 'No date'} {day.focus ? `• ${day.focus}` : ''}</p>
                </div>
                <div className="w-full sm:w-48">
                  <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Completion</span><span>{day.completion_percent}%</span></div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full"><div className="h-full bg-brand-600 rounded-full" style={{width:`${day.completion_percent}%`}} /></div>
                </div>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                {day.sessions.map(s => (
                  <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-xs text-slate-500 w-24 shrink-0">{s.start_time} - {s.end_time}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{s.title}</div>
                      <div className="text-xs text-slate-500 capitalize">{s.session_type} • {s.planned_minutes} min</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {s.status !== 'completed' && (
                        <button onClick={()=>updateSession(s.id, s.status === 'in_progress' ? 'completed' : 'in_progress')} className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-500" title={s.status==='in_progress'?'Mark complete':'Start'}>
                          {s.status === 'in_progress' ? <CheckCircle2 size={16} className="text-emerald-600"/> : <Play size={15}/>}
                        </button>
                      )}
                      <span className={`${statusBadge(s.status)} capitalize`}>{s.status.replace('_',' ')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
