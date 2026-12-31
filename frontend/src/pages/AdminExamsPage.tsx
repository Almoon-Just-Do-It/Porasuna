import { useEffect, useState } from 'react';
import { get, post, put, del } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { TargetExam } from '../types';
import { Plus, Trash2, Edit3, BookOpen, Layers, X, Save, ShieldAlert } from 'lucide-react';

interface AdminSubject { id: number; name: string; marks: number; category: string; order: number; topics: { id: number; name: string; priority: number; estimated_minutes: number }[] }

export default function AdminExamsPage() {
  const { user } = useAuth();
  const [exams, setExams] = useState<TargetExam[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [msg, setMsg] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<any>({ name: '', category: 'government', grade: '', organization: '', description: '', source: '', subjectsText: '' });
  const [subForm, setSubForm] = useState({ name: '', marks: 0, category: '', topicsText: '' });
  const [topicForms, setTopicForms] = useState<Record<number, string>>({});

  const loadExams = async () => {
    try { setExams(await get<TargetExam[]>('/admin/exams')); } catch (e: any) { setMsg(e.message); }
  };
  const loadSyllabus = async (examId: number) => {
    try {
      const data = await get<any>(`/syllabus`);
      const list = Array.isArray(data) ? data : [];
      const found = list.find((s: any) => s.id === (exams.find(x => x.id === examId)?.syllabus_id));
      setSubjects(found?.subjects || []);
    } catch (e: any) { setMsg(e.message); }
  };
  useEffect(() => { if (user?.role === 'admin') loadExams(); }, [user?.role]);
  useEffect(() => { if (selected) loadSyllabus(selected); }, [selected, exams]);

  if (user?.role !== 'admin') return (
    <div className="card-pad max-w-xl">
      <div className="flex items-center gap-2 text-rose-600 font-semibold"><ShieldAlert size={20} /> Administrator access required</div>
      <p className="text-sm text-slate-500 mt-2">Only admins can manage target examinations and syllabuses.</p>
    </div>
  );

  const createExam = async () => {
    setMsg('');
    const parsedSubjects = (form.subjectsText || '').split('\n').map((line: string) => line.trim()).filter(Boolean).map((line: string) => {
      const [name, marks, ...topics] = line.split('|');
      return {
        name: (name || '').trim(), marks: Number(marks || 0), category: '',
        topics: (topics.join('|') || '').split(';').map((x: string) => x.trim()).filter(Boolean).map((x: string) => ({ name: x })),
      };
    }).filter((s: any) => s.name);
    try {
      await post('/admin/exams', {
        name: form.name, category: form.category, grade: form.grade, organization: form.organization,
        description: form.description, source: form.source, subjects: parsedSubjects,
      });
      setShowForm(false);
      setForm({ name: '', category: 'government', grade: '', organization: '', description: '', source: '', subjectsText: '' });
      await loadExams();
      setMsg('Examination created.');
    } catch (e: any) { setMsg('Error: ' + e.message); }
  };

  const toggleActive = async (e: TargetExam) => {
    try { await put(`/admin/exams/${e.id}`, { is_active: !e.is_active }); await loadExams(); }
    catch (err: any) { setMsg(err.message); }
  };
  const removeExam = async (id: number) => {
    if (!confirm('Delete this target examination?')) return;
    try { await del(`/admin/exams/${id}`); if (selected === id) setSelected(null); await loadExams(); }
    catch (err: any) { setMsg(err.message); }
  };
  const addSubject = async () => {
    if (!selected || !subForm.name.trim()) return;
    try {
      await post(`/admin/exams/${selected}/subjects`, { name: subForm.name, marks: subForm.marks, category: subForm.category });
      const sub = subjects.find(s => s.name === subForm.name);
      if (sub && subForm.topicsText.trim()) {
        for (const name of subForm.topicsText.split('\n').map(x => x.trim()).filter(Boolean)) {
          await post(`/admin/subjects/${sub.id}/topics`, { name });
        }
      }
      setSubForm({ name: '', marks: 0, category: '', topicsText: '' });
      await loadExams(); await loadSyllabus(selected);
      setMsg('Subject added.');
    } catch (e: any) { setMsg(e.message); }
  };
  const addTopic = async (subjectId: number) => {
    const name = (topicForms[subjectId] || '').trim();
    if (!name) return;
    try {
      await post(`/admin/subjects/${subjectId}/topics`, { name });
      setTopicForms({ ...topicForms, [subjectId]: '' });
      if (selected) await loadSyllabus(selected);
    } catch (e: any) { setMsg(e.message); }
  };
  const removeTopic = async (id: number) => {
    try { await del(`/admin/topics/${id}`); if (selected) await loadSyllabus(selected); }
    catch (e: any) { setMsg(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Admin — Target Examinations &amp; Syllabuses</h1>
          <p className="page-sub">Add or edit BCS, Bangladesh Bank, Bank Officer, NSI AD, Govt Grades 13-20, Private Bank, and Corporate exams with their syllabuses.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="btn-primary"><Plus size={16} /> Add Examination</button>
      </div>
      {msg && <div className="text-sm text-emerald-600">{msg}</div>}

      {showForm && (
        <div className="card-pad space-y-4 border-2 border-brand-200 dark:border-brand-800">
          <div className="flex items-center justify-between"><h2 className="font-semibold">New Target Examination</h2><button onClick={() => setShowForm(false)}><X size={18} /></button></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div><label className="label">Exam name</label><input className="input" placeholder="e.g. BCS 54th Preliminary" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label">Category</label><select className="input" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="government">Government</option><option value="bank">Bank</option><option value="private_bank">Private Bank</option><option value="corporate">Corporate</option></select></div>
            <div><label className="label">Grade / Level</label><input className="input" placeholder="e.g. Grade 13-20" value={form.grade} onChange={e => setForm({ ...form, grade: e.target.value })} /></div>
            <div><label className="label">Organization</label><input className="input" value={form.organization} onChange={e => setForm({ ...form, organization: e.target.value })} /></div>
            <div><label className="label">Source / Notice</label><input className="input" value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} /></div>
            <div><label className="label">Syllabus name (optional)</label><input className="input" placeholder="Defaults to Exam Syllabus" value={form.syllabus_name} onChange={e => setForm({ ...form, syllabus_name: e.target.value })} /></div>
          </div>
          <div><label className="label">Description</label><textarea className="input" rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
          <div>
            <label className="label">Subjects &amp; topics (one subject per line: Subject|Marks|Topic 1; Topic 2)</label>
            <textarea className="input" rows={6} placeholder={'Bangla|100|Bangla Grammar; Literature; Composition\nEnglish|100|Grammar; Vocabulary; Reading Comprehension\nICT|100|Computer Fundamentals; Networking; Database'} value={form.subjectsText} onChange={e => setForm({ ...form, subjectsText: e.target.value })} />
          </div>
          <button onClick={createExam} className="btn-primary"><Save size={16} /> Create Examination</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card-pad space-y-2 lg:col-span-1">
          <h2 className="font-semibold text-sm flex items-center gap-2 mb-3"><Layers size={16} className="text-brand-600" /> Examinations ({exams.length})</h2>
          {exams.map(e => (
            <div key={e.id} className={`p-3 rounded-xl border cursor-pointer transition ${selected === e.id ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/20' : 'border-slate-200 dark:border-slate-700 hover:border-brand-300'}`} onClick={() => setSelected(e.id)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{e.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{e.category}{e.grade ? ` • ${e.grade}` : ''} • {e.subject_count} subjects / {e.topic_count} topics</div>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={ev => ev.stopPropagation()}>
                  <button onClick={() => toggleActive(e)} className={`text-[10px] px-2 py-0.5 rounded-md ${e.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{e.is_active ? 'Active' : 'Hidden'}</button>
                  <button onClick={() => removeExam(e.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="card-pad space-y-4 lg:col-span-2">
          {selected ? (
            <>
              <h2 className="font-semibold text-sm flex items-center gap-2"><BookOpen size={16} className="text-brand-600" /> Syllabus Editor — {exams.find(e => e.id === selected)?.syllabus_name}</h2>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Add subject</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input className="input" placeholder="Subject name" value={subForm.name} onChange={e => setSubForm({ ...subForm, name: e.target.value })} />
                  <input className="input" type="number" placeholder="Marks" value={subForm.marks} onChange={e => setSubForm({ ...subForm, marks: Number(e.target.value) })} />
                  <input className="input" placeholder="Category" value={subForm.category} onChange={e => setSubForm({ ...subForm, category: e.target.value })} />
                </div>
                <textarea className="input" rows={2} placeholder="Topics (one per line)" value={subForm.topicsText} onChange={e => setSubForm({ ...subForm, topicsText: e.target.value })} />
                <button onClick={addSubject} className="btn-primary"><Plus size={14} /> Add Subject</button>
              </div>
              {subjects.map(sub => (
                <div key={sub.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-sm text-slate-900 dark:text-white">{sub.name} <span className="text-xs text-slate-500">({sub.marks} marks)</span></div>
                    <button onClick={async () => { if (confirm('Delete subject?')) { await del(`/admin/subjects/${sub.id}`); if (selected) await loadSyllabus(selected); } }} className="p-1 text-rose-500"><Trash2 size={14} /></button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sub.topics.map((t: any) => (
                      <span key={t.id} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {t.name}
                        <button onClick={() => removeTopic(t.id)} className="text-rose-500"><X size={11} /></button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input className="input" placeholder="Add topic..." value={topicForms[sub.id] || ''} onChange={e => setTopicForms({ ...topicForms, [sub.id]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') addTopic(sub.id); }} />
                    <button onClick={() => addTopic(sub.id)} className="btn-secondary"><Edit3 size={14} /> Add</button>
                  </div>
                </div>
              ))}
            </>
          ) : <div className="text-sm text-slate-500 py-8 text-center">Select an examination to edit its syllabus.</div>}
        </div>
      </div>
    </div>
  );
}
