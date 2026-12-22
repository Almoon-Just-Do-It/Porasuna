import { useEffect, useState } from 'react';
import { get } from '../lib/api';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell, Legend } from 'recharts';

const COLORS = ['#2563eb','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316'];

export default function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { get('/analytics/performance').then(setData).finally(()=>setLoading(false)); }, []);

  if (loading) return <div className="text-slate-500">Loading analytics...</div>;
  if (!data) return <div className="text-rose-600">Failed to load analytics.</div>;

  const trend = data.trend || [];
  const subjects = data.subject_performance || [];
  const weak = data.weak_topics || [];
  const totals = trend.reduce((a:any,r:any)=>({correct:a.correct+r.correct, incorrect:a.incorrect+r.incorrect, unanswered:a.unanswered+r.unanswered}), {correct:0,incorrect:0,unanswered:0});
  const pie = [{name:'Correct', value:totals.correct},{name:'Incorrect', value:totals.incorrect},{name:'Unanswered', value:totals.unanswered}].filter(x=>x.value>0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Results & Analytics</h1>
        <p className="page-sub">Performance trends, subject strengths/weaknesses, and AI-driven insights based on your actual exam results.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card">
          <div className="px-5 py-4 border-b"><h2 className="font-semibold text-slate-900 dark:text-white">Score Trend</h2></div>
          <div className="p-5 h-80">
            {trend.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend.map((t:any,i:number)=>({name:`#${i+1}`, score:t.obtained, accuracy:t.accuracy, total:t.total}))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{fontSize:12}} />
                  <YAxis tick={{fontSize:12}} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="score" stroke="#2563eb" strokeWidth={2.5} name="Score" />
                  <Line type="monotone" dataKey="accuracy" stroke="#10b981" strokeWidth={2} name="Accuracy %" />
                </LineChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-500 text-sm">No exam data yet.</div>}
          </div>
        </div>

        <div className="card">
          <div className="px-5 py-4 border-b"><h2 className="font-semibold text-slate-900 dark:text-white">Answer Breakdown</h2></div>
          <div className="p-5 h-80">
            {pie.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} paddingAngle={3} label>
                    {pie.map((_, i) => <Cell key={i} fill={['#10b981','#ef4444','#f59e0b'][i % 3]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-500 text-sm">No data yet.</div>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card">
          <div className="px-5 py-4 border-b"><h2 className="font-semibold text-slate-900 dark:text-white">Subject-wise Performance</h2></div>
          <div className="p-5 h-96">
            {subjects.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjects.slice(0,10)} layout="vertical" margin={{left:20}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0,100]} tick={{fontSize:12}} />
                  <YAxis type="category" dataKey="subject" width={140} tick={{fontSize:11}} />
                  <Tooltip />
                  <Bar dataKey="percent" fill="#2563eb" radius={[0,6,6,0]} name="Score %" />
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-500 text-sm">No subject data yet.</div>}
          </div>
        </div>

        <div className="card">
          <div className="px-5 py-4 border-b"><h2 className="font-semibold text-slate-900 dark:text-white">Weak Topics (Most Incorrect)</h2></div>
          <div className="p-5">
            {weak.length ? (
              <div className="space-y-3">
                {weak.map((w:any, i:number) => (
                  <div key={i}>
                    <div className="flex justify-between text-sm mb-1"><span className="text-slate-700 dark:text-slate-200 pr-4">{w.name}</span><span className="text-rose-600 font-medium">{w.wrong} wrong</span></div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full"><div className="h-full bg-rose-500 rounded-full" style={{width:`${Math.min(100, w.wrong*15)}%`}} /></div>
                  </div>
                ))}
              </div>
            ) : <div className="text-sm text-slate-500 py-8 text-center">No weak-topic data yet. Take exams to build analytics.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
