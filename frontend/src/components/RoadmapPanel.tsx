import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';
import type { Roadmap, TargetExam } from '../types';
import { BookOpen, Layers, Sparkles, Target, TrendingUp, CalendarRange, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

export default function RoadmapPanel({ compact = false }: { compact?: boolean }) {
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [exams, setExams] = useState<TargetExam[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const [r, e] = await Promise.all([get<Roadmap>('/target-exams/roadmap'), get<TargetExam[]>('/target-exams')]);
      setRoadmap(r); setExams(e);
    } catch (err: any) { setMsg(err.message); }
  };
  useEffect(() => { load(); }, []);

  const toggleExam = async (id: number) => {
    const selected = exams.filter(x => x.selected).map(x => x.id);
    const next = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
    setSaving(true); setMsg('');
    try {
      await post('/target-exams/select', { target_exam_ids: next });
      await load();
      setMsg('Target exams saved. Regenerate your plan to apply.');
    } catch (err: any) { setMsg(err.message); }
    finally { setSaving(false); }
  };

  const generate = async () => {
    setSaving(true); setMsg('');
    try {
      const res = await post<any>('/target-exams/roadmap/generate', { days: 30 });
      setRoadmap(res.roadmap);
      setMsg(`Smart 30-day roadmap regenerated (${res.days_generated} days).`);
    } catch (err: any) { setMsg(err.message); }
    finally { setSaving(false); }
  };

  if (!roadmap) return <div className="card-pad text-sm text-slate-500">Loading smart roadmap...</div>;

  return (
    <div className="space-y-4">
      <div className="card-pad space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={20} className="text-brand-600" />
            <h2 className="font-semibold text-slate-900 dark:text-white">Smart Multi-Exam Roadmap</h2>
          </div>
          <button onClick={generate} disabled={saving} className="btn-primary no-print"><RefreshCw size={15} className={saving ? 'animate-spin' : ''} /> Regenerate Smart Plan</button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{roadmap.summary}</p>
        {msg && <p className="text-xs text-emerald-600">{msg}</p>}
        {!compact && (
          <div className="pt-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5"><Target size={14} /> Your target examinations</div>
            <div className="flex flex-wrap gap-2">
              {exams.map(e => (
                <button key={e.id} onClick={() => toggleExam(e.id)} disabled={saving}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${e.selected ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-brand-400'}`}>
                  {e.selected ? '✓ ' : '+ '}{e.name}{e.grade ? ` (${e.grade})` : ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-pad space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2"><Layers size={16} className="text-brand-600" /> Shared Subjects (Study Once, Use Across Exams)</h3>
          {roadmap.common_subjects.length ? (
            <div className="space-y-2">
              {roadmap.common_subjects.slice(0, compact ? 4 : 10).map((c: any) => (
                <div key={c.key} className="p-2.5 rounded-xl bg-brand-50/40 dark:bg-brand-950/20">
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Covers {c.exam_count} exams: {c.exams.join(', ')}</div>
                </div>
              ))}
            </div>
          ) : <p className="text-xs text-slate-500">Select 2+ target exams to see shared subjects.</p>}
        </div>

        <div className="card-pad space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2"><TrendingUp size={16} className="text-emerald-600" /> High-Priority Topics</h3>
          <ol className="space-y-1.5">
            {roadmap.priority_topics.slice(0, compact ? 5 : 10).map((t: any, i: number) => (
              <li key={i} className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs">
                <span className="font-bold text-brand-600">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-800 dark:text-slate-100">{t.name}</div>
                  <div className="text-slate-500">{t.subject} • {t.syllabus} • score {t.score}{t.exam_count > 1 ? ` • ${t.exam_count} exams` : ''}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-pad space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2"><CalendarRange size={16} className="text-violet-600" /> Weekly &amp; Monthly Routine</h3>
          <div className="space-y-2">
            {roadmap.weekly_plan.map((w: any) => (
              <div key={w.week} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-100">Week {w.week}: {w.focus}</div>
                <div className="text-slate-500 mt-0.5">{w.actions}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card-pad space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2"><BookOpen size={16} className="text-amber-600" /> Syllabus Completion &amp; Weak Areas</h3>
          <div className="space-y-2">
            {roadmap.syllabus_progress.map((p: any) => (
              <div key={p.exam_id} className="text-xs">
                <div className="flex justify-between gap-2 text-slate-700 dark:text-slate-200">
                  <span className="font-medium truncate">{p.exam_name}</span>
                  <span>{p.completed_topics}/{p.total_topics} ({p.completion_percent}%)</span>
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full mt-1"><div className="h-full bg-brand-600 rounded-full" style={{ width: `${p.completion_percent}%` }} /></div>
              </div>
            ))}
          </div>
          {roadmap.weak_areas.length > 0 && (
            <div className="pt-2 border-t">
              <div className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 mb-1"><AlertTriangle size={14} /> Weak Areas to Revise</div>
              <div className="flex flex-wrap gap-1.5">
                {roadmap.weak_areas.slice(0, 6).map((w: any, i: number) => (
                  <span key={i} className="text-xs px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{w.name}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card-pad">
        <h3 className="font-semibold text-sm flex items-center gap-2 mb-3"><CheckCircle2 size={16} className="text-brand-600" /> Next Study Topics</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {roadmap.next_up.map((n: any, i: number) => (
            <div key={i} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs">
              <div className="font-medium text-slate-800 dark:text-slate-100">{n.name}</div>
              <div className="text-slate-500 mt-0.5">{n.subject} • ~{n.estimated_minutes} min{n.exam_count > 1 ? ` • shared by ${n.exam_count} exams` : ''}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
