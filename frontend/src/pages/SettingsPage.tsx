import { useEffect, useState } from 'react';
import { get, put } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/LanguageContext';
import { Save } from 'lucide-react';

export default function SettingsPage() {
  const { refreshUser } = useAuth();
  const { t } = useI18n();
  const [s, setS] = useState<any>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { Promise.all([get('/settings'), get('/target-exams')]).then(([st, ex]) => { setS(st); setExams(ex); }); }, []);

  const toggleTarget = (id: number) => {
    const current: number[] = s.target_exam_ids || [];
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    setS({ ...s, target_exam_ids: next });
  };

  const save = async () => {
    setSaving(true); setMsg('');
    try {
      await put('/settings', s);
      await refreshUser();
      setMsg('saved');
    } catch (e:any) { setMsg('Error: ' + e.message); }
    finally { setSaving(false); }
  };

  if (!s) return <div className="text-slate-500">{t('common.loading')}</div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="page-title">{t('settings.title')}</h1>
        <p className="page-sub">{t('settings.subtitle')}</p>
      </div>

      <div className="card-pad space-y-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{t('settings.profile')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="label">{t('settings.name')}</label><input className="input" value={s.name || ''} onChange={e=>setS({...s,name:e.target.value})} /></div>
          <div>
            <label className="label">{t('settings.language')}</label>
            <select className="input" value={s.language} onChange={e=>setS({...s,language:e.target.value})}>
              <option value="en">{t('common.english')}</option>
              <option value="bn">{t('common.bangla')}</option>
            </select>
          </div>
          <div>
            <label className="label">{t('settings.theme')}</label>
            <select className="input" value={s.theme} onChange={e=>setS({...s,theme:e.target.value})}>
              <option value="light">{t('common.light')}</option>
              <option value="dark">{t('common.dark')}</option>
            </select>
          </div>
          <div><label className="label">{t('settings.timezone')}</label><input className="input" value={s.timezone} onChange={e=>setS({...s,timezone:e.target.value})} /></div>
        </div>
        <p className="text-xs text-slate-500">{t('settings.lang_note')}</p>
      </div>

      <div className="card-pad space-y-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{t('settings.study_exam')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="label">{t('settings.daily_hours')}</label><input type="number" step="0.5" className="input" value={s.study_hours_per_day} onChange={e=>setS({...s,study_hours_per_day:Number(e.target.value)})} /></div>
          <div><label className="label">{t('settings.exam_time')}</label><input className="input" value={s.exam_time} onChange={e=>setS({...s,exam_time:e.target.value})} /></div>
          <div><label className="label">{t('settings.exam_duration')}</label><input type="number" className="input" value={s.exam_duration_minutes} onChange={e=>setS({...s,exam_duration_minutes:Number(e.target.value)})} /></div>
          <div><label className="label">{t('settings.negative')}</label><input type="number" step="0.05" className="input" value={s.negative_marking_default} onChange={e=>setS({...s,negative_marking_default:Number(e.target.value)})} /></div>
          <div className="flex items-center gap-3 pt-7">
            <input id="notif" type="checkbox" checked={!!s.notifications_enabled} onChange={e=>setS({...s,notifications_enabled:e.target.checked})} />
            <label htmlFor="notif" className="text-sm text-slate-700 dark:text-slate-200">{t('settings.notifications')}</label>
          </div>
        </div>
        <p className="text-xs text-slate-500">Note: Bangladesh Bank preliminary negative marking should be set only after confirming the relevant recruitment notice. Default is 0.</p>
      </div>

      <div className="card-pad space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">Target Examinations (select all you are preparing for)</h2>
        <p className="text-xs text-slate-500">The smart roadmap finds common subjects, prioritizes high-weight topics, and shares revision across all selected exams.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {exams.map(e => (
            <label key={e.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 cursor-pointer hover:border-brand-300 border border-transparent">
              <input type="checkbox" className="mt-1" checked={(s.target_exam_ids || []).includes(e.id)} onChange={() => toggleTarget(e.id)} />
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{e.name}{e.grade ? ` (${e.grade})` : ''}</div>
                <div className="text-xs text-slate-500">{e.category} • {e.subject_count} subjects / {e.topic_count} topics{e.exam_date ? ` • Exam: ${e.exam_date}` : ''}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="card-pad space-y-4">
        <h2 className="font-semibold text-slate-900 dark:text-white">{t('settings.routine')}</h2>
        <p className="text-sm text-slate-500">Your default routine is preconfigured (job 7:00 AM-5:00 PM, sleep 12:30 AM-6:30 AM, exam 9:00 PM). The planner uses this structure. You can regenerate the plan after changing target exam.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {(s.daily_schedule || []).map((b:any, i:number) => (
            <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-sm">
              <span className="text-slate-700 dark:text-slate-200">{b.label}</span>
              <span className="text-slate-500 font-mono text-xs">{b.start} - {b.end}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={saving} className="btn-primary"><Save size={16}/> {saving ? t('settings.saving') : t('settings.save')}</button>
        {msg && <span className={msg.startsWith('Error') ? 'text-sm text-rose-600' : 'text-sm text-emerald-600'}>{msg === 'saved' ? t('settings.saved') : msg}</span>}
      </div>
    </div>
  );
}
