import { useEffect, useState } from 'react';
import { get, post, put } from '../lib/api';
import type { Syllabus } from '../types';
import { ChevronDown, ChevronRight, Plus, BookOpen, ShieldCheck } from 'lucide-react';
import { statusBadge } from '../lib/utils';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SyllabusPage() {
  const [syllabuses, setSyllabuses] = useState<Syllabus[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSyl, setOpenSyl] = useState<number | null>(null);
  const [openSub, setOpenSub] = useState<number | null>(null);
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const [newTopic, setNewTopic] = useState('');
  const { user } = useAuth();

  const load = async () => { setLoading(true); try { const d = await get<Syllabus[]>('/syllabus'); setSyllabuses(d); if (d[0] && openSyl===null) setOpenSyl(d[0].id); } finally { setLoading(false); } };
  useEffect(()=>{ load(); }, []);

  const updateProgress = async (topicId: number, status: string) => {
    await put(`/syllabus/topics/${topicId}/progress`, { status });
    await load();
  };

  const addTopic = async (subjectId: number) => {
    if (!newTopic.trim()) return;
    await post('/syllabus/topics', { subject_id: subjectId, name: newTopic.trim() });
    setNewTopic(''); setAddingTo(null); await load();
  };

  if (loading) return <div className="text-slate-500">Loading syllabus...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="page-title">Syllabus Manager</h1>
            <p className="page-sub">Track topics across all target examinations. Mark progress manually (completion requires explicit confirmation).</p>
          </div>
          {user?.role === 'admin' && <Link to="/admin/exams" className="btn-secondary"><ShieldCheck size={16} /> Manage Exams &amp; Syllabuses</Link>}
        </div>
      </div>

      <div className="space-y-4">
        {syllabuses.map(s => (
          <div key={s.id} className="card overflow-hidden">
            <button onClick={()=>setOpenSyl(openSyl===s.id?null:s.id)} className="w-full px-5 py-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 flex items-center justify-center"><BookOpen size={18}/></div>
                <div className="text-left">
                  <div className="font-semibold text-slate-900 dark:text-white">{s.name}</div>
                  <div className="text-xs text-slate-500">{s.source}</div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-40 hidden sm:block">
                  <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Progress</span><span>{s.completion_percent}%</span></div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full"><div className="h-full bg-brand-600 rounded-full" style={{width:`${s.completion_percent}%`}}/></div>
                </div>
                {openSyl===s.id ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}
              </div>
            </button>
            {openSyl===s.id && (
              <div className="border-t p-4 space-y-3">
                {s.subjects.map(sub => (
                  <div key={sub.id} className="border rounded-xl overflow-hidden">
                    <button onClick={()=>setOpenSub(openSub===sub.id?null:sub.id)} className="w-full px-4 py-3 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/30">
                      <div className="text-left">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">{sub.name} <span className="text-slate-400 font-normal">({sub.marks} marks)</span></div>
                        <div className="text-xs text-slate-500">{sub.category} • {sub.topics.length} topics • {sub.completion_percent}% complete</div>
                      </div>
                      {openSub===sub.id ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
                    </button>
                    {openSub===sub.id && (
                      <div className="p-3 space-y-2">
                        {sub.topics.map(t => (
                          <div key={t.id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <div className="flex-1 min-w-0">
                              <div className="text-sm text-slate-800 dark:text-slate-100">{t.name}</div>
                              <div className="text-xs text-slate-500">Priority: {t.priority===1?'High':t.priority===2?'Medium':'Low'} • {t.estimated_minutes} min</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`${statusBadge(t.status)} capitalize`}>{t.status.replace('_',' ')}</span>
                              <select value={t.status} onChange={e=>updateProgress(t.id, e.target.value)} className="input !py-1.5 !text-xs !w-auto">
                                <option value="pending">Pending</option>
                                <option value="ongoing">Ongoing</option>
                                <option value="completed">Completed</option>
                                <option value="revision_required">Revision Required</option>
                              </select>
                            </div>
                          </div>
                        ))}
                        {addingTo === sub.id ? (
                          <div className="flex gap-2 pt-2">
                            <input className="input" placeholder="New topic name" value={newTopic} onChange={e=>setNewTopic(e.target.value)} />
                            <button onClick={()=>addTopic(sub.id)} className="btn-primary">Add</button>
                            <button onClick={()=>{setAddingTo(null); setNewTopic('');}} className="btn-secondary">Cancel</button>
                          </div>
                        ) : (
                          <button onClick={()=>setAddingTo(sub.id)} className="text-sm text-brand-600 hover:underline flex items-center gap-1 pt-1"><Plus size={14}/> Add topic</button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
