import { useEffect, useState } from 'react';
import { get, post, put } from '../lib/api';
import type { PlanDay, PlanTopic } from '../types';
import { statusBadge, fmtDate } from '../lib/utils';
import { CalendarDays, RefreshCw, CheckCircle2, Clock, Play, Printer, ChevronDown, ChevronRight, BookOpen, Map } from 'lucide-react';
import RoadmapPanel from '../components/RoadmapPanel';

function topicsOf(day: PlanDay): PlanTopic[] {
  if (day.topics?.length) return day.topics;
  const names: string[] = [];
  (day.sessions || []).forEach(s => {
    if (!['study', 'revision'].includes(s.session_type)) return;
    const idx = s.title.indexOf(': ');
    if (idx < 0) return;
    s.title.slice(idx + 2)
      .replace(/\s*\+\d+ more\s*$/, '')
      .split(/;|\|/)
      .forEach(part => {
        const name = part.trim();
        if (name && !names.includes(name)) names.push(name);
      });
  });
  return names.map(name => ({ id: null, name, subject: '', syllabus: '' }));
}

export default function PlannerPage() {
  const [days, setDays] = useState<PlanDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [targetIds, setTargetIds] = useState<number[]>([]);
  const [allExams, setAllExams] = useState<any[]>([]);
  const [daysCount, setDaysCount] = useState(30);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0,10));
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await get<PlanDay[]>('/planner');
      setDays(data);
      const todayNum = data.find(d => d.plan_date === new Date().toISOString().slice(0,10))?.day_number;
      setExpanded(todayNum ?? data[0]?.day_number ?? null);
    } catch(e) { console.error(e); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    load();
    Promise.all([get<any>('/settings'), get<any[]>('/target-exams')]).then(([st, ex]) => {
      setTargetIds(st.target_exam_ids || []); setAllExams(ex);
    }).catch(() => {});
  }, []);

  const generate = async () => {
    setGenerating(true);
    try {
      await post('/planner/generate', { start_date: startDate, days: daysCount, target_exam: 'both', target_exam_ids: targetIds });
      await load();
    } catch(e:any){ alert(e.message); } finally { setGenerating(false); }
  };

  const updateSession = async (id: number, status: string) => {
    try { await put(`/planner/sessions/${id}`, { status }); await load(); } catch(e:any){ alert(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Daily Learning &amp; 30-Day Study Plan</h1>
          <p className="page-sub">Day-by-day topic list and a printable 30-day roadmap. Missed sessions are auto-marked and can be rebalanced by regenerating.</p>
        </div>
        {days.length > 0 && (
          <button onClick={() => window.print()} className="btn-primary no-print"><Printer size={16}/> Print 30-Day Map</button>
        )}
      </div>

      <div className="card-pad no-print">
        <div className="flex flex-col md:flex-row gap-3 md:items-end">
          <div>
            <label className="label">Start date</label>
            <input type="date" className="input" value={startDate} onChange={e=>setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Plan length (days)</label>
            <input type="number" min={7} max={90} className="input" value={daysCount} onChange={e=>setDaysCount(Number(e.target.value))} />
          </div>
          <button onClick={generate} disabled={generating} className="btn-primary"><RefreshCw size={16} className={generating?'animate-spin':''}/> {generating?'Generating...':'Generate / Regenerate Plan'}</button>
        </div>
        <div className="mt-3">
          <label className="label">Target examinations for this plan</label>
          <div className="flex flex-wrap gap-2">
            {allExams.map(e => (
              <button key={e.id} type="button" onClick={() => setTargetIds(prev => prev.includes(e.id) ? prev.filter(x=>x!==e.id) : [...prev, e.id])}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${targetIds.includes(e.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}>
                {targetIds.includes(e.id) ? '✓ ' : '+ '}{e.name}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-3">Generates a smart multi-exam roadmap with shared subjects, priority topics, weekly reviews, and monthly phases based on your routine.</p>
      </div>

      <RoadmapPanel />

      {loading ? <div className="text-slate-500">Loading plan...</div> : days.length === 0 ? (
        <div className="card-pad text-center py-12 no-print">
          <CalendarDays className="mx-auto text-slate-300 mb-3" size={40} />
          <h3 className="font-semibold text-slate-800 dark:text-white">No study plan yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-4">Generate your personalized 30-day plan to get started.</p>
          <button onClick={generate} className="btn-primary">Generate Plan</button>
        </div>
      ) : (
        <>
          <section className="card print-map">
            <div className="px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="hidden print:block text-2xl font-bold text-black">Daily Learning — 30-Day Roadmap</div>
                <div className="hidden print:block text-xs text-slate-700 mt-1">Printed {fmtDate(new Date().toISOString())} • Start {fmtDate(days[0]?.plan_date)}</div>
                <h2 className="font-semibold text-slate-900 dark:text-white print:hidden flex items-center gap-2"><Map size={18}/> 30-Day Learning Map</h2>
                <p className="text-xs text-slate-500 mt-0.5 print:hidden">Complete topic list for every day. Use Print 30-Day Map to save as PDF or print.</p>
              </div>
              <button onClick={() => window.print()} className="btn-primary no-print"><Printer size={16}/> Print 30-Day Map</button>
            </div>
            <div className="p-4 print-map-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {days.map(day => {
                const topics = topicsOf(day);
                return (
                  <div key={day.id} id={`map-day-${day.day_number}`} className="map-day rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/60 dark:bg-slate-800/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="print-badge text-xs font-bold bg-brand-600 text-white px-2 py-0.5 rounded-md print:bg-black print:text-white">Day {day.day_number}</span>
                        <span className="text-xs font-semibold text-brand-700 dark:text-brand-300 print:text-black">{day.focus}</span>
                      </div>
                      <span className="text-xs text-slate-500 print:text-slate-700 shrink-0">{fmtDate(day.plan_date)}</span>
                    </div>
                    {topics.length ? (
                      <ol className="mt-2.5 space-y-1.5">
                        {topics.map((tp, i) => (
                          <li key={i} className="text-sm leading-snug text-slate-900 dark:text-slate-100 break-words">
                            <span className="font-semibold text-brand-600 mr-1.5 print:text-black">{i + 1}.</span>
                            <span>{tp.name}</span>
                            {tp.subject && <span className="text-xs text-slate-500 ml-1 print:text-slate-700">({tp.subject})</span>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="mt-2.5 space-y-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{day.title}</div>
                        {(day.sessions || []).filter(s => !['break'].includes(s.session_type)).slice(0, 4).map(s => (
                          <div key={s.id} className="text-xs text-slate-600 dark:text-slate-300 print:text-slate-800 break-words">{s.title}</div>
                        ))}
                      </div>
                    )}
                    <div className="mt-2.5 pt-2 border-t flex items-center justify-between text-xs no-print">
                      <span className={`${statusBadge(day.status)} capitalize`}>{day.status.replace('_',' ')}</span>
                      <span className="text-slate-500">{day.completion_percent}% complete</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3 no-print">
            <div className="flex items-center gap-2 pt-1">
              <BookOpen size={18} className="text-brand-600" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Daily Topics &amp; Study Sessions</h2>
            </div>
            {days.map(day => {
              const topics = topicsOf(day);
              const isOpen = expanded === day.day_number;
              return (
                <div key={day.id} id={`day-${day.day_number}`} className="card overflow-hidden">
                  <button onClick={() => setExpanded(isOpen ? null : day.day_number)} className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-brand-600 bg-brand-50 dark:bg-brand-950/40 px-2 py-1 rounded-lg">Day {day.day_number}</span>
                        <h3 className="font-semibold text-slate-900 dark:text-white">{day.title}</h3>
                        <span className={`${statusBadge(day.status)} capitalize`}>{day.status.replace('_',' ')}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{fmtDate(day.plan_date)} {day.focus ? `• ${day.focus}` : ''} • {topics.length ? `${topics.length} topics` : 'Model test focus'}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="hidden sm:block w-36">
                        <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Completion</span><span>{day.completion_percent}%</span></div>
                        <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full"><div className="h-full bg-brand-600 rounded-full" style={{width:`${day.completion_percent}%`}} /></div>
                      </div>
                      {isOpen ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 space-y-4 border-t">
                      <div className="pt-4">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Topics to cover</div>
                        {topics.length ? (
                          <ol className="space-y-2">
                            {topics.map((tp, i) => (
                              <li key={i} className="flex items-start gap-3 p-3 rounded-xl bg-brand-50/40 dark:bg-brand-950/20">
                                <span className="text-xs font-bold text-brand-600 bg-white dark:bg-slate-800 rounded-lg w-6 h-6 flex items-center justify-center shrink-0">{i + 1}</span>
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-slate-900 dark:text-white break-words">{tp.name}</div>
                                  {(tp.subject || tp.syllabus) && <div className="text-xs text-slate-500 mt-0.5">{[tp.syllabus, tp.subject].filter(Boolean).join(' • ')}</div>}
                                </div>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-sm text-slate-600 dark:text-slate-300">{day.title} — revision, full-length model test, and mistake analysis.</div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Scheduled sessions</div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {day.sessions.map(s => (
                            <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                              <div className="text-xs text-slate-500 w-24 shrink-0 flex items-center gap-1"><Clock size={12}/>{s.start_time} - {s.end_time}</div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-slate-800 dark:text-slate-100 break-words">{s.title}</div>
                                <div className="text-xs text-slate-500 capitalize">{s.session_type} • {s.planned_minutes} min</div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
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
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
