import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/LanguageContext';
import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';
import type { NotificationItem } from '../types';
import {
  LayoutDashboard, CalendarDays, BookOpen, GraduationCap, ClipboardCheck, Trophy,
  BarChart3, Bot, Briefcase, FileText, Calendar, FolderOpen, Settings, Bell, LogOut, Menu, X, Search, Moon, Sun, Timer, ShieldCheck
} from 'lucide-react';

const nav = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/planner', key: 'nav.planner', icon: CalendarDays },
  { to: '/syllabus', key: 'nav.syllabus', icon: BookOpen },
  { to: '/daily-learning', key: 'nav.daily_learning', icon: GraduationCap },
  { to: '/exams', key: 'nav.exams', icon: ClipboardCheck },
  { to: '/model-tests', key: 'nav.model_tests', icon: Trophy },
  { to: '/analytics', key: 'nav.analytics', icon: BarChart3 },
  { to: '/assistant', key: 'nav.assistant', icon: Bot },
  { to: '/jobs', key: 'nav.jobs', icon: Briefcase },
  { to: '/applications', key: 'nav.applications', icon: FileText },
  { to: '/calendar', key: 'nav.calendar', icon: Calendar },
  { to: '/materials', key: 'nav.materials', icon: FolderOpen },
  { to: '/timer', key: 'nav.timer', icon: Timer },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];

export default function Layout() {
  const { user, logout, refreshUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [q, setQ] = useState('');

  const loadNotifs = async () => {
    try { setNotifs(await get<NotificationItem[]>('/notifications')); } catch {}
  };
  useEffect(() => { loadNotifs(); const t = setInterval(loadNotifs, 60000); return () => clearInterval(t); }, []);

  const unread = notifs.filter(n => !n.is_read).length;
  const markAll = async () => { await post('/notifications/read-all', {}); loadNotifs(); };

  const toggleTheme = async () => {
    const next = user?.theme === 'dark' ? 'light' : 'dark';
    try {
      await fetch((import.meta.env.VITE_API_BASE || '/api') + '/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ theme: next })
      });
      await refreshUser();
    } catch {}
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) navigate(`/jobs?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-brand-100/50 via-slate-50 to-fuchsia-100/30 dark:from-brand-950/30 dark:via-slate-950 dark:to-violet-950/20">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-r border-slate-200 dark:border-slate-800 transform transition-transform duration-200 lg:translate-x-0 print:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-full flex flex-col">
          <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-brand-600/10 via-violet-500/10 to-pink-500/10 dark:from-brand-950/40 dark:via-violet-950/30 dark:to-pink-950/20">
            <div className="flex items-center gap-3">
              <img src="/logo.svg" alt="Smart Career Manager logo" className="w-11 h-11 rounded-2xl shadow-sm ring-2 ring-white/70 dark:ring-slate-800" />
              <div>
                <div className="font-bold text-slate-900 dark:text-white leading-tight">{t('app.name')}</div>
                <div className="text-xs text-slate-500">{t('app.tagline')}</div>
              </div>
            </div>
            <button className="lg:hidden p-2" onClick={() => setOpen(false)}><X size={18} /></button>
          </div>
          <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
            {user?.role === 'admin' && (
              <NavLink to="/admin/exams" onClick={() => setOpen(false)}
                className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${isActive ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                <ShieldCheck size={18} />
                <span>Admin Exams</span>
              </NavLink>
            )}
            {nav.map(item => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => setOpen(false)}
                  className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${isActive ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                  <Icon size={18} />
                  <span>{t(item.key)}</span>
                </NavLink>
              );
            })}
          </nav>
          <div className="p-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3 px-2 mb-3">
              <div className="w-9 h-9 rounded-full bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-200 flex items-center justify-center font-semibold">
                {(user?.name || 'U').slice(0,1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{user?.name}</div>
                <div className="text-xs text-slate-500 truncate">{user?.email}</div>
              </div>
            </div>
            <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
              <LogOut size={16} /> {t('nav.signout')}
            </button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden print:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="flex-1 lg:ml-72 min-w-0 print-full">
        <header className="sticky top-0 z-20 bg-white/80 dark:bg-slate-950/80 backdrop-blur border-b border-slate-200 dark:border-slate-800 print:hidden">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setOpen(true)}><Menu size={20} /></button>
              <form onSubmit={onSearch} className="hidden md:flex items-center gap-2 bg-slate-100 dark:bg-slate-900 rounded-xl px-3 py-2 w-80">
                <Search size={16} className="text-slate-400" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search jobs, topics..." className="bg-transparent outline-none text-sm w-full" />
              </form>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right mr-2">
                <div className="text-xs text-slate-500">Asia/Dhaka</div>
                <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</div>
              </div>
              <button onClick={toggleTheme} className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300" title="Toggle theme">
                {user?.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <div className="relative">
                <button onClick={() => { setShowNotifs(!showNotifs); if (!showNotifs) loadNotifs(); }} className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 relative">
                  <Bell size={18} />
                  {unread > 0 && <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white dark:ring-slate-950"></span>}
                </button>
                {showNotifs && (
                  <div className="absolute right-0 mt-2 w-96 max-w-[90vw] card p-0 overflow-hidden z-50">
                    <div className="px-4 py-3 border-b flex items-center justify-between">
                      <div className="font-semibold text-sm">Notifications {unread > 0 && <span className="text-brand-600">({unread})</span>}</div>
                      <button onClick={markAll} className="text-xs text-brand-600 hover:underline">Mark all read</button>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notifs.length === 0 && <div className="p-4 text-sm text-slate-500">No notifications yet.</div>}
                      {notifs.slice(0, 12).map(n => (
                        <div key={n.id} onClick={async () => { await post(`/notifications/${n.id}/read`,{}); loadNotifs(); if(n.link) navigate(n.link); setShowNotifs(false); }}
                          className={`px-4 py-3 border-b last:border-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 ${!n.is_read ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''}`}>
                          <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{n.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{n.message}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-500 to-violet-600 text-white flex items-center justify-center font-semibold ml-1 ring-2 ring-brand-100 dark:ring-brand-900">
                {(user?.name || 'U').slice(0,1).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
