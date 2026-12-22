import { useEffect, useState } from 'react';
import { get, post, del } from '../lib/api';
import { Upload, FileText, Trash2 } from 'lucide-react';

export default function MaterialsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [materialType, setMaterialType] = useState('pdf');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => { setLoading(true); try { setItems(await get('/materials')); } finally { setLoading(false); } };
  useEffect(()=>{ load(); }, []);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setUploading(true); setMsg('');
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('material_type', materialType);
      fd.append('file', file);
      const token = localStorage.getItem('token');
      const res = await fetch((import.meta.env.VITE_API_BASE || '/api') + '/materials/upload', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Upload failed');
      setMsg(`Uploaded: ${data.title} (${data.extracted_chars} chars extracted).`);
      setTitle(''); setFile(null); (document.getElementById('file-input') as HTMLInputElement | null)?.value && ((document.getElementById('file-input') as HTMLInputElement).value = '');
      load();
    } catch (e:any) { setMsg(`Error: ${e.message}`); }
    finally { setUploading(false); }
  };

  const remove = async (id:number) => { if(!confirm('Delete this material?')) return; await del(`/materials/${id}`); load(); };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Study Materials</h1>
        <p className="page-sub">Upload PDFs/books (Bangladesh Bank syllabus, BCS syllabus, Cloud IT Solution). Text is extracted for AI assistant context.</p>
      </div>

      <form onSubmit={upload} className="card-pad space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div><label className="label">Title</label><input className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Cloud IT Solution Book" required /></div>
          <div><label className="label">Type</label><select className="input" value={materialType} onChange={e=>setMaterialType(e.target.value)}><option value="pdf">PDF</option><option value="book">Book</option><option value="syllabus">Syllabus</option><option value="notes">Notes</option></select></div>
          <div><label className="label">File (PDF/TXT/MD)</label><input id="file-input" type="file" accept=".pdf,.txt,.md" className="input !py-2" onChange={e=>setFile(e.target.files?.[0]||null)} required /></div>
        </div>
        <div className="flex items-center gap-3">
          <button disabled={uploading} className="btn-primary"><Upload size={16}/> {uploading ? 'Uploading...' : 'Upload & Extract'}</button>
          {msg && <span className={`text-sm ${msg.startsWith('Error') ? 'text-rose-600' : 'text-emerald-600'}`}>{msg}</span>}
        </div>
        <p className="text-xs text-slate-500">Scanned PDFs may not extract text without OCR. You can still store them; for OCR, install Tesseract and extend `pdf_service.py`.</p>
      </form>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b font-semibold">Uploaded Materials</div>
        <div className="divide-y">
          {loading ? <div className="p-5 text-slate-500">Loading...</div> : items.length === 0 ? <div className="p-8 text-center text-slate-500">No materials uploaded yet.</div> :
            items.map(m => (
              <div key={m.id} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"><FileText size={18}/></div>
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{m.title}</div>
                    <div className="text-xs text-slate-500">{m.filename} • {m.material_type} • {new Date(m.uploaded_at).toLocaleDateString()} {m.has_text ? '• Text extracted' : '• No text layer'}</div>
                  </div>
                </div>
                <button onClick={()=>remove(m.id)} className="btn-ghost text-rose-600"><Trash2 size={16}/></button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
