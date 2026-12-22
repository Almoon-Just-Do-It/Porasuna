export function cn(...classes: (string | false | undefined | null)[]) {
  return classes.filter(Boolean).join(' ');
}

export function fmtDate(d?: string | null) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(d?: string | null) {
  if (!d) return '-';
  return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function pct(n: number, total: number) {
  if (!total) return 0;
  return Math.round((n / total) * 100);
}

export function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (['completed', 'submitted', 'evaluated', 'selected', 'applied'].includes(s)) return 'badge-green';
  if (['in_progress', 'ongoing', 'scheduled', 'to apply', 'interested'].includes(s)) return 'badge-blue';
  if (['missed', 'rejected', 'cancelled', 'revision_required'].includes(s)) return 'badge-rose';
  if (['pending', 'not_published'].includes(s)) return 'badge-amber';
  return 'badge-slate';
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}
