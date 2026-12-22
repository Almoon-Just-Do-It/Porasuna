import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BookOpenCheck, Shield, Target } from 'lucide-react';

export default function LoginPage() {
  const { login, register, user } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('admin@local.app');
  const [password, setPassword] = useState('admin123');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (user) nav('/'); }, [user, nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setLoading(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name || 'User', email, password);
      nav('/');
    } catch (e: any) { setErr(e.message || 'Failed'); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex">
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-700 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{backgroundImage:'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize:'28px 28px'}} />
        <div className="relative">
          <div className="flex items-center gap-3 mb-16">
            <img src="/logo.svg" alt="Smart Career Manager logo" className="w-14 h-14 rounded-2xl shadow-lg ring-2 ring-white/20" />
            <div>
              <div className="font-bold text-xl">Smart Career Manager</div>
              <div className="text-white/70 text-sm">AI-Powered Exam Preparation</div>
            </div>
          </div>
          <h1 className="text-4xl font-extrabold leading-tight mb-4">Prepare smarter for<br/>Bangladesh Bank & BCS.</h1>
          <p className="text-white/80 text-lg max-w-md">A complete 30-day intensive study, daily AI exam, analytics, and job tracking platform built for serious candidates.</p>
        </div>
        <div className="relative grid grid-cols-1 gap-4 max-w-md">
          {[
            { icon: Target, t: '30-Day Smart Plan', d: 'Adaptive schedule around your job (7AM-5PM) and sleep.' },
            { icon: BookOpenCheck, t: 'Daily AI Exams at 9:00 PM', d: 'Auto-generate, evaluate, and analyze your weaknesses.' },
            { icon: Shield, t: 'Job Tracking & Alerts', d: 'Monitor circulars and track every application in one place.' },
          ].map((f, i) => { const I=f.icon; return (
            <div key={i} className="flex gap-4 items-start bg-white/10 rounded-2xl p-4 backdrop-blur">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0"><I size={20} /></div>
              <div><div className="font-semibold">{f.t}</div><div className="text-sm text-white/75">{f.d}</div></div>
            </div>
          );})}
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <img src="/logo.svg" alt="Smart Career Manager logo" className="w-11 h-11 rounded-2xl shadow-sm" />
            <div className="font-bold text-slate-900 dark:text-white">Smart Career Manager</div>
          </div>
          <div className="card p-8">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="text-slate-500 mt-1 mb-6 text-sm">{mode === 'login' ? 'Sign in to continue your preparation.' : 'Start your 30-day preparation journey.'}</p>
            {err && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm border border-rose-100">{err}</div>}
            <form onSubmit={submit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="label">Full name</label>
                  <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" />
                </div>
              )}
              <div>
                <label className="label">Email</label>
                <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
              <div>
                <label className="label">Password</label>
                <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
              </div>
              <button disabled={loading} className="btn-primary w-full justify-center py-3">{loading ? 'Please wait...' : (mode === 'login' ? 'Sign in' : 'Create account')}</button>
            </form>
            <div className="mt-5 text-sm text-slate-500 text-center">
              {mode === 'login' ? (
                <>New here? <button onClick={() => setMode('register')} className="text-brand-600 font-medium hover:underline">Create an account</button></>
              ) : (
                <>Already have an account? <button onClick={() => setMode('login')} className="text-brand-600 font-medium hover:underline">Sign in</button></>
              )}
            </div>
            {mode === 'login' && <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
              Default login: <span className="font-mono">admin@local.app</span> / <span className="font-mono">admin123</span>
            </div>}
          </div>
        </div>
      </div>
    </div>
  );
}
