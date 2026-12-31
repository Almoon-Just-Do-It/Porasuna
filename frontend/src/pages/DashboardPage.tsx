import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { greeting, statusBadge } from '../lib/utils';
import { Link } from 'react-router-dom';
import { Clock, Target, BookOpen, Trophy, TrendingUp, Briefcase, ArrowRight, Flame, CalendarClock, CheckCircle2, AlertCircle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from 'recharts';
import RoadmapPanel from '../components/RoadmapPanel';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    try { setData(await get('/analytics/dashboard')); } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const generateExam = async () => {
    setGenerating(true);
    try { await post('/exams/daily/generate', {}); await load(); } catch (e: any) { alert(e.message); }
    finally { setGenerating(false); }
  };

  if (loading) return <div className="text-slate-500">Loading dashboard...</div>;
  if (!data) return <div className="text-rose-600">Failed to load dashboard. Make sure the backend is running.</div>;

  const today = data.today;
  const prog = data.progress;
  const exam = data.exam;
  const jobs = data.jobs;

  const cards = [
    { label: 'Overall Progress', value: `${prog.overall_percent}%`, sub: `${prog.completed_topics}/${prog.total_topics} topics`, icon: Target, color: 'bg-brand-50 text-brand-600 dark:bg-brand-950/40' },
    { label: 'Study Streak', value: `${data.streak.current} days`, sub: 'Consecutive active days', icon: Flame, color: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40' },
    { label: 'Avg Exam Score', value: `${exam.average_marks}`, sub: `${exam.total_attempted} exams attempted`, icon: Trophy, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40' },
    { label: 'Job Applications', value: `${jobs.total_applications}`, sub: `${jobs.applied} submitted`, icon: Briefcase, color: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="page-title">{greeting()}, {user?.name?.split(' ')[0] || 'there'}</h1>
          <p className="page-sub">Here's your preparation overview for today. Stay consistent - small progress compounds.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/planner" className="btn-secondary">View Plan</Link>
          <Link to="/exams" className="btn-primary"><Clock size={16}/> Daily Exam</Link>
        </div>
      </div>

      <RoadmapPanel compact />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c, i) => { const I=c.icon; return (
          <div key={i} className="card-pad flex items-start gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${c.color}`}><I size={22} /></div>
            <div>
              <div className="text-sm text-slate-500 dark:text-slate-400">{c.label}</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{c.value}</div>
              <div className="text-xs text-slate-500 mt-1">{c.sub}</div>
            </div>
          </div>
        );})}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Today's plan */}
        <div className="xl:col-span-2 card">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white">Today's Study Target</h2>
              <p className="text-xs text-slate-500 mt-0.5">{today.title}{today.focus ? ` • ${today.focus}` : ''}</p>
            </div>
            <span className={`badge ${statusBadge(today.completion_percent >= 100 ? 'completed' : 'pending')}`}>{today.completion_percent}% done</span>
          </div>
          <div className="p-5">
            <div className="mb-4">
              <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Daily completion</span><span>{today.completion_percent}%</span></div>
              <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-brand-600 rounded-full" style={{width:`${today.completion_percent}%`}} /></div>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {today.sessions?.length ? today.sessions.map((s: any) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${s.status==='completed' ? 'bg-emerald-100 text-emerald-600' : 'bg-white dark:bg-slate-800 text-slate-400 border'}`}>
                    {s.status === 'completed' ? <CheckCircle2 size={16}/> : <Clock size={15}/>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{s.title}</div>
                    <div className="text-xs text-slate-500">{s.start} - {s.end} • {s.type}</div>
                  </div>
                  <span className={`${statusBadge(s.status)} capitalize`}>{s.status.replace('_',' ')}</span>
                </div>
              )) : (
                <div className="text-sm text-slate-500 py-6 text-center">
                  No plan for today. <Link to="/planner" className="text-brand-600 hover:underline">Generate your 30-day plan</Link>.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Exam + countdown */}
        <div className="space-y-6">
          <div className="card-pad">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-slate-900 dark:text-white">Daily Examination</h2>
              <span className={`badge ${exam.today_exam_status === 'submitted' ? 'badge-green' : exam.today_exam_status === 'not_generated' ? 'badge-amber' : 'badge-blue'}`}>{exam.today_exam_status.replace('_',' ')}</span>
            </div>
            <div className="bg-gradient-to-br from-brand-600 to-indigo-600 rounded-2xl p-5 text-white mb-4">
              <div className="text-sm text-white/80">Tonight's exam</div>
              <div className="text-3xl font-bold mt-1">9:00 PM</div>
              <div className="text-sm text-white/75 mt-1">Asia/Dhaka • 60 minutes • Auto-evaluated</div>
            </div>
            <div className="flex gap-2">
              {exam.today_exam_id ? (
                <Link to={`/exams/${exam.today_exam_id}`} className="btn-primary flex-1 justify-center">Open Exam</Link>
              ) : (
                <button onClick={generateExam} disabled={generating} className="btn-primary flex-1 justify-center">{generating ? 'Generating...' : 'Generate Today\'s Exam'}</button>
              )}
              <Link to="/exams" className="btn-secondary">History</Link>
            </div>
          </div>

          <div className="card-pad">
            <h2 className="font-semibold text-slate-900 dark:text-white mb-3">Syllabus Progress</h2>
            {[
              { label: 'Bangladesh Bank', value: prog.bangladesh_bank_percent, color: 'bg-brand-600' },
              { label: 'BCS (50th)', value: prog.bcs_percent, color: 'bg-emerald-500' },
              { label: 'Overall', value: prog.overall_percent, color: 'bg-violet-500' },
            ].map((p) => (
              <div key={p.label} className="mb-3 last:mb-0">
                <div className="flex justify-between text-sm mb-1"><span className="text-slate-600 dark:text-slate-300">{p.label}</span><span className="font-medium">{p.value}%</span></div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full"><div className={`h-full rounded-full ${p.color}`} style={{width:`${p.value}%`}} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-white">Recent Exam Performance</h2>
            <Link to="/analytics" className="text-sm text-brand-600 hover:underline flex items-center gap-1">Analytics <ArrowRight size={14}/></Link>
          </div>
          <div className="p-5 h-72">
            {data.recent_results?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={[...data.recent_results].reverse().map((r:any)=>({name: r.title.replace('Daily Exam - ','').slice(5), score: r.obtained, accuracy: r.accuracy}))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{fontSize:12}} />
                  <YAxis tick={{fontSize:12}} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#2563eb" strokeWidth={2.5} dot={{r:3}} name="Score" />
                  <Line type="monotone" dataKey="accuracy" stroke="#10b981" strokeWidth={2} dot={{r:3}} name="Accuracy %" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-sm">No exam results yet. Take your first daily exam to see trends.</div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="px-5 py-4 border-b">
            <h2 className="font-semibold text-slate-900 dark:text-white">AI Recommendations</h2>
          </div>
          <div className="p-5 space-y-3">
            {data.recommendations?.map((r: string, i: number) => (
              <div key={i} className="flex gap-3 text-sm">
                <div className="w-7 h-7 rounded-lg bg-brand-50 dark:bg-brand-950/40 text-brand-600 flex items-center justify-center shrink-0 mt-0.5">
                  {i === 0 ? <TrendingUp size={14}/> : <AlertCircle size={14}/>}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{r}</p>
              </div>
            ))}
            <Link to="/assistant" className="inline-flex items-center gap-1 text-sm text-brand-600 hover:underline pt-2">Ask AI Study Assistant <ArrowRight size={14}/></Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-white">Upcoming Job Deadlines</h2>
            <Link to="/applications" className="text-sm text-brand-600 hover:underline">View all</Link>
          </div>
          <div className="p-5">
            {data.upcoming_deadlines?.length ? data.upcoming_deadlines.map((d: any, i: number) => (
              <div key={i} className="flex items-center justify-between py-3 border-b last:border-0 last:pb-0 first:pt-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><CalendarClock size={16}/></div>
                  <div>
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{d.title}</div>
                    <div className="text-xs text-slate-500">Deadline: {d.date}</div>
                  </div>
                </div>
                <span className={`${statusBadge(d.status)} capitalize`}>{d.status}</span>
              </div>
            )) : <div className="text-sm text-slate-500 py-4 text-center">No upcoming deadlines. <Link to="/jobs" className="text-brand-600 hover:underline">Browse job opportunities</Link>.</div>}
          </div>
        </div>

        <div className="card">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-white">Recent Exam Results</h2>
            <Link to="/exams" className="text-sm text-brand-600 hover:underline">All exams</Link>
          </div>
          <div className="p-5">
            {data.recent_results?.length ? data.recent_results.map((r: any) => (
              <Link to={`/exams/${r.exam_id}/review`} key={r.exam_id} className="flex items-center justify-between py-3 border-b last:border-0 last:pb-0 first:pt-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg">
                <div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{r.title}</div>
                  <div className="text-xs text-slate-500">{new Date(r.date).toLocaleDateString('en-GB')}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{r.obtained}/{r.total}</div>
                  <div className={`text-xs ${r.accuracy >= 70 ? 'text-emerald-600' : r.accuracy >= 50 ? 'text-amber-600' : 'text-rose-600'}`}>{r.accuracy}% accuracy</div>
                </div>
              </Link>
            )) : <div className="text-sm text-slate-500 py-4 text-center">No results yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
