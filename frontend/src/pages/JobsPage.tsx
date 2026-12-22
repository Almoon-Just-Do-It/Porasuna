import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';
import type { JobCircular } from '../types';
import { ExternalLink, Plus, RefreshCw, Search, Briefcase } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

export default function JobsPage() {
  const [params] = useSearchParams();
  const [jobs, setJobs] = useState<JobCircular[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState('');
  const [type, setType] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<any>({ source:'manual', organization:'', title:'', category:'government', job_type:'IT/ICT', location:'', qualification:'', experience:'', salary:'', deadline:'', source_url:'', description:'' });
  const [sourceCheck, setSourceCheck] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (category) qs.set('category', category);
      if (type) qs.set('job_type', type);
      setJobs(await get(`/jobs/circulars?${qs.toString()}`));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [category, type]);
  useEffect(() => { setQ(params.get('q') || ''); }, [params]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    await post('/jobs/circulars', { ...form, deadline: form.deadline || null });
    setShowAdd(false);
    setForm({ source:'manual', organization:'', title:'', category:'government', job_type:'IT/ICT', location:'', qualification:'', experience:'', salary:'', deadline:'', source_url:'', description:'' });
    load();
  };

  const checkSources = async () => { setSourceCheck(await get('/jobs/sources/check')); };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Job Opportunities</h1>
          <p className="page-sub">Track government and private circulars. Automatic fetch is best-effort (no CAPTCHA/auth bypass); manual add is always available.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={checkSources} className="btn-secondary"><RefreshCw size={16}/> Check Sources</button>
          <button onClick={()=>setShowAdd(v=>!v)} className="btn-primary"><Plus size={16}/> Add Circular</button>
        </div>
      </div>

      {sourceCheck && (
        <div className="card-pad bg-slate-50 dark:bg-slate-800/40">
          <div className="font-medium text-sm mb-2">Source reachability</div>
          <div className="space-y-1 text-sm">
            {sourceCheck.results?.map((r:any,i:number)=>(<div key={i} className="flex gap-2"><span className={r.ok?'text-emerald-600':'text-amber-600'}>{r.ok?'Reachable':'Unavailable'}</span><span className="text-slate-600 dark:text-slate-300">{r.url}</span></div>))}
          </div>
          <p className="text-xs text-slate-500 mt-2">{sourceCheck.note}</p>
        </div>
      )}

      {showAdd && (
        <form onSubmit={add} className="card-pad grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="label">Organization</label><input className="input" value={form.organization} onChange={e=>setForm({...form,organization:e.target.value})} required/></div>
          <div><label className="label">Job Title</label><input className="input" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/></div>
          <div><label className="label">Category</label><select className="input" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="government">Government</option><option value="bank">Bangladesh Bank</option><option value="private">Private</option></select></div>
          <div><label className="label">Job Type</label><input className="input" value={form.job_type} onChange={e=>setForm({...form,job_type:e.target.value})} placeholder="IT/ICT, Banking..." /></div>
          <div><label className="label">Deadline</label><input type="date" className="input" value={form.deadline} onChange={e=>setForm({...form,deadline:e.target.value})} /></div>
          <div><label className="label">Source URL</label><input className="input" value={form.source_url} onChange={e=>setForm({...form,source_url:e.target.value})} placeholder="https://..." /></div>
          <div className="md:col-span-2"><label className="label">Qualification / Notes</label><textarea className="input" value={form.qualification} onChange={e=>setForm({...form,qualification:e.target.value})} /></div>
          <div className="md:col-span-2 flex gap-2"><button className="btn-primary">Save Circular</button><button type="button" onClick={()=>setShowAdd(false)} className="btn-secondary">Cancel</button></div>
        </form>
      )}

      <div className="card-pad">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex items-center gap-2 bg-slate-50 dark:bg-slate-800 rounded-xl px-3">
            <Search size={16} className="text-slate-400"/><input className="bg-transparent py-2.5 text-sm outline-none w-full" placeholder="Search organization or title..." value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&load()} />
          </div>
          <select className="input md:w-48" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option><option value="government">Government</option><option value="bank">Bangladesh Bank</option><option value="private">Private</option></select>
          <select className="input md:w-48" value={type} onChange={e=>setType(e.target.value)}><option value="">All job types</option><option value="IT">IT/ICT</option><option value="Software">Software</option><option value="Bank">Banking</option><option value="Cyber">Cybersecurity</option></select>
          <button onClick={load} className="btn-secondary">Filter</button>
        </div>
      </div>

      <div className="space-y-3">
        {loading ? <div className="text-slate-500">Loading...</div> : jobs.length === 0 ? (
          <div className="card-pad text-center py-10">
            <Briefcase size={40} className="mx-auto text-slate-300 mb-3"/>
            <h3 className="font-semibold">No job circulars saved yet</h3>
            <p className="text-sm text-slate-500 mt-1">Add real circulars manually (recommended) or check source links. No fake circulars are shown.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm">
              <a className="btn-secondary" href="https://alljobs.teletalk.com.bd/" target="_blank" rel="noreferrer">All Jobs Teletalk <ExternalLink size={14}/></a>
              <a className="btn-secondary" href="https://erecruitment.bb.org.bd/onlineapp/joblist.php" target="_blank" rel="noreferrer">BB e-Recruitment <ExternalLink size={14}/></a>
              <a className="btn-secondary" href="https://www.bdjobs.com/" target="_blank" rel="noreferrer">Bdjobs <ExternalLink size={14}/></a>
            </div>
          </div>
        ) : jobs.map(j => (
          <div key={j.id} className="card-pad flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge-blue capitalize">{j.category || 'job'}</span>
                {j.job_type && <span className="badge-slate">{j.job_type}</span>}
                {j.source && <span className="text-xs text-slate-400">Source: {j.source}</span>}
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-white mt-2">{j.title}</h3>
              <div className="text-sm text-slate-600 dark:text-slate-300">{j.organization}</div>
              <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {j.location && <span>Location: {j.location}</span>}
                {j.deadline && <span>Deadline: {j.deadline}</span>}
                {j.salary && <span>Salary: {j.salary}</span>}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              {j.source_url && <a href={j.source_url} target="_blank" rel="noreferrer" className="btn-secondary">Open <ExternalLink size={14}/></a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
