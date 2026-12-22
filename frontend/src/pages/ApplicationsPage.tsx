import { useEffect, useState } from 'react';
import { get, post, put, del } from '../lib/api';
import type { JobApplication } from '../types';
import { Plus, Trash2, Save } from 'lucide-react';
import { statusBadge } from '../lib/utils';

const STATUSES = ['Interested','To Apply','Applied','Application Submitted','Admit Card Published','Written Exam','Preliminary Exam','Interview / Viva','Selected','Rejected','Cancelled'];

const empty = { organization:'', position:'', circular_url:'', application_date:'', deadline:'', tracking_id:'', exam_date:'', admit_card_status:'not_published', status:'Interested', notes:'' };

export default function ApplicationsPage() {
  const [apps, setApps] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<number | null>(null);

  const load = async () => { setLoading(true); try { setApps(await get('/jobs/applications')); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, application_date: form.application_date || null, deadline: form.deadline || null, exam_date: form.exam_date || null };
    if (editing) await put(`/jobs/applications/${editing}`, payload); else await post('/jobs/applications', payload);
    setForm(empty); setEditing(null); load();
  };

  const edit = (a: JobApplication) => { setEditing(a.id); setForm({ ...a, application_date: a.application_date||'', deadline: a.deadline||'', exam_date: a.exam_date||'' }); window.scrollTo({top:0,behavior:'smooth'}); };
  const remove = async (id:number) => { if (!confirm('Delete this application?')) return; await del(`/jobs/applications/${id}`); load(); };

  const counts = {
    total: apps.length,
    applied: apps.filter(a=>['Applied','Application Submitted'].includes(a.status)).length,
    upcoming: apps.filter(a=>a.deadline && a.deadline >= new Date().toISOString().slice(0,10)).length,
    interviews: apps.filter(a=>a.status === 'Interview / Viva').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">My Applications</h1>
        <p className="page-sub">Track every job you apply for - deadlines, admit cards, exam dates, and status.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[{l:'Total Saved',v:counts.total},{l:'Applied/Submitted',v:counts.applied},{l:'Upcoming Deadlines',v:counts.upcoming},{l:'Interviews',v:counts.interviews}].map((c,i)=>(
          <div key={i} className="card-pad"><div className="text-sm text-slate-500">{c.l}</div><div className="text-2xl font-bold mt-1">{c.v}</div></div>
        ))}
      </div>

      <form onSubmit={save} className="card-pad">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-900 dark:text-white">{editing ? 'Edit Application' : 'Add Application'}</h2>
          {editing && <button type="button" onClick={()=>{setEditing(null); setForm(empty);}} className="text-sm text-slate-500 hover:underline">Cancel edit</button>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div><label className="label">Organization</label><input className="input" value={form.organization} onChange={e=>setForm({...form,organization:e.target.value})} /></div>
          <div><label className="label">Position *</label><input className="input" value={form.position} onChange={e=>setForm({...form,position:e.target.value})} required /></div>
          <div><label className="label">Status</label><select className="input" value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATUSES.map(s=><option key={s} value={s}>{s}</option>)}</select></div>
          <div><label className="label">Application Date</label><input type="date" className="input" value={form.application_date} onChange={e=>setForm({...form,application_date:e.target.value})} /></div>
          <div><label className="label">Deadline</label><input type="date" className="input" value={form.deadline} onChange={e=>setForm({...form,deadline:e.target.value})} /></div>
          <div><label className="label">Exam Date</label><input type="date" className="input" value={form.exam_date} onChange={e=>setForm({...form,exam_date:e.target.value})} /></div>
          <div><label className="label">Tracking ID</label><input className="input" value={form.tracking_id} onChange={e=>setForm({...form,tracking_id:e.target.value})} /></div>
          <div><label className="label">Admit Card</label><select className="input" value={form.admit_card_status} onChange={e=>setForm({...form,admit_card_status:e.target.value})}><option value="not_published">Not published</option><option value="published">Published</option><option value="downloaded">Downloaded</option></select></div>
          <div><label className="label">Circular URL</label><input className="input" value={form.circular_url} onChange={e=>setForm({...form,circular_url:e.target.value})} /></div>
          <div className="md:col-span-3"><label className="label">Notes</label><textarea className="input" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
        </div>
        <div className="mt-4"><button className="btn-primary"><Save size={16}/> {editing ? 'Update Application' : 'Add Application'}</button></div>
      </form>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b font-semibold">Applications ({apps.length})</div>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Position</th>
                <th className="text-left px-4 py-3 font-medium">Organization</th>
                <th className="text-left px-4 py-3 font-medium">Deadline</th>
                <th className="text-left px-4 py-3 font-medium">Exam Date</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? <tr><td className="px-4 py-6 text-slate-500" colSpan={6}>Loading...</td></tr> :
               apps.length === 0 ? <tr><td className="px-4 py-8 text-center text-slate-500" colSpan={6}>No applications tracked yet.</td></tr> :
               apps.map(a => (
                <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{a.position}<div className="text-xs text-slate-500 font-normal">{a.tracking_id ? `ID: ${a.tracking_id}` : ''}</div></td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.organization}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.deadline || '-'}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{a.exam_date || '-'}</td>
                  <td className="px-4 py-3"><span className={`${statusBadge(a.status)} capitalize`}>{a.status}</span></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={()=>edit(a)} className="text-brand-600 hover:underline mr-3">Edit</button>
                    <button onClick={()=>remove(a.id)} className="text-rose-600 hover:underline inline-flex items-center gap-1"><Trash2 size={13}/>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="md:hidden divide-y">
          {loading ? <div className="p-5 text-slate-500">Loading...</div> :
           apps.length === 0 ? <div className="p-8 text-center text-slate-500">No applications tracked yet.</div> :
           apps.map(a => (
            <div key={a.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-100">{a.position}</div>
                  <div className="text-sm text-slate-500">{a.organization}</div>
                </div>
                <span className={`${statusBadge(a.status)} capitalize`}>{a.status}</span>
              </div>
              <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                <span>Deadline: {a.deadline || '-'}</span>
                <span>Exam: {a.exam_date || '-'}</span>
                {a.tracking_id && <span>ID: {a.tracking_id}</span>}
              </div>
              <div className="flex gap-3 pt-1">
                <button onClick={()=>edit(a)} className="text-sm text-brand-600 font-medium">Edit</button>
                <button onClick={()=>remove(a.id)} className="text-sm text-rose-600 font-medium">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
