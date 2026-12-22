import { useEffect, useMemo, useState } from 'react';
import { get } from '../lib/api';

export default function CalendarPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [events, setEvents] = useState<any[]>([]);

  useEffect(() => { get(`/calendar?month=${month}&year=${year}`).then(r => setEvents(r.events || [])); }, [month, year]);

  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number|null)[] = [];
  for (let i=0;i<firstDay;i++) cells.push(null);
  for (let d=1; d<=daysInMonth; d++) cells.push(d);

  const eventsByDate = useMemo(() => {
    const m: Record<string, any[]> = {};
    events.forEach(e => { (m[e.date] = m[e.date] || []).push(e); });
    return m;
  }, [events]);

  const monthName = new Date(year, month-1, 1).toLocaleString('en-US', { month: 'long' });
  const prev = () => { if (month===1){ setMonth(12); setYear(y=>y-1);} else setMonth(m=>m-1); };
  const next = () => { if (month===12){ setMonth(1); setYear(y=>y+1);} else setMonth(m=>m+1); };

  const color = (type:string) => type==='exam' ? 'bg-violet-100 text-violet-700' : type==='deadline' ? 'bg-rose-100 text-rose-700' : type==='job_exam' ? 'bg-amber-100 text-amber-700' : 'bg-brand-100 text-brand-700';

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-sub">Study plan, exams, and job deadlines in one view.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={prev} className="btn-secondary">Prev</button>
          <div className="px-4 py-2 font-semibold text-slate-800 dark:text-slate-100 min-w-[160px] text-center">{monthName} {year}</div>
          <button onClick={next} className="btn-secondary">Next</button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="grid grid-cols-7 border-b bg-slate-50 dark:bg-slate-800/40">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <div key={d} className="px-2 py-3 text-xs font-semibold text-slate-500 text-center">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const dateStr = d ? `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}` : '';
            const evs = d ? (eventsByDate[dateStr] || []) : [];
            const isToday = d && dateStr === new Date().toISOString().slice(0,10);
            return (
              <div key={i} className={`min-h-[110px] border-b border-r p-2 ${d ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-950'}`}>
                {d && (
                  <>
                    <div className={`text-xs font-semibold mb-1 w-6 h-6 flex items-center justify-center rounded-full ${isToday ? 'bg-brand-600 text-white' : 'text-slate-500'}`}>{d}</div>
                    <div className="space-y-1">
                      {evs.slice(0,3).map((e,idx) => <div key={idx} className={`text-[10px] leading-tight px-1.5 py-1 rounded ${color(e.type)} truncate`} title={e.title}>{e.title}</div>)}
                      {evs.length > 3 && <div className="text-[10px] text-slate-400">+{evs.length-3} more</div>}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-brand-200"></span>Study plan</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-violet-200"></span>Exam</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-rose-200"></span>Job deadline</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-amber-200"></span>Job exam</span>
      </div>
    </div>
  );
}
