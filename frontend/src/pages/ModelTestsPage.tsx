import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';
import { useNavigate } from 'react-router-dom';
import { Trophy, Play, BarChart3 } from 'lucide-react';
import { statusBadge } from '../lib/utils';

export default function ModelTestsPage() {
  const [tests, setTests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const nav = useNavigate();

  const load = async () => { setLoading(true); try { setTests(await get('/model-tests')); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const generate = async () => {
    setGenerating(true);
    try { await post('/model-tests/generate?count=10', {}); await load(); } catch (e:any) { alert(e.message); }
    finally { setGenerating(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Full-Length Model Tests</h1>
          <p className="page-sub">10 model tests (100 marks each) covering the full syllabus. Complete after Day 20 for best results.</p>
        </div>
        <button onClick={generate} disabled={generating} className="btn-primary"><Trophy size={16}/> {generating ? 'Generating...' : 'Generate 10 Model Tests'}</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading ? <div className="text-slate-500">Loading...</div> : tests.length === 0 ? (
          <div className="card-pad md:col-span-2 xl:col-span-3 text-center py-10">
            <Trophy size={40} className="mx-auto text-slate-300 mb-3"/>
            <h3 className="font-semibold">No model tests yet</h3>
            <p className="text-sm text-slate-500 mt-1 mb-4">Generate 10 full-length 100-mark model tests from your question bank.</p>
            <button onClick={generate} className="btn-primary">Generate Model Tests</button>
          </div>
        ) : tests.map(t => (
          <div key={t.id} className="card-pad">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-brand-600 font-semibold">MODEL TEST {t.model_test_number}</div>
                <h3 className="font-semibold text-slate-900 dark:text-white mt-1">{t.title}</h3>
                <div className="text-xs text-slate-500 mt-1">{t.total_marks} marks • {t.duration_minutes} min</div>
              </div>
              <span className={`${statusBadge(t.status)} capitalize`}>{t.status}</span>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <div className="text-sm">
                {t.obtained_marks != null ? (
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{t.obtained_marks}/{t.total_marks} <span className="text-slate-500 font-normal">({t.accuracy}%)</span></span>
                ) : <span className="text-slate-500">Not attempted</span>}
              </div>
              <div className="flex gap-2">
                {t.status === 'submitted' ? (
                  <button onClick={()=>nav(`/exams/${t.id}/review`)} className="btn-secondary text-xs"><BarChart3 size={14}/> Review</button>
                ) : (
                  <button onClick={()=>nav(`/exams/${t.id}`)} className="btn-primary text-xs"><Play size={14}/> {t.status === 'in_progress' ? 'Continue' : 'Start'}</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
