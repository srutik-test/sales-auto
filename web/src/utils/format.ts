/** Date & time formatting helpers (plain language, no library needed). */

/** "14:03:12" — used for pipeline step timestamps. */
export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** "Jul 29, 2:03 PM" — used for run headers. */
export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** "just now", "5 min ago", "2 h ago", "3 days ago" — for card freshness. */
export function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
}

/** Friendly due-date phrasing: "Today", "Tomorrow", "In 3 days", "2 days overdue". */
export function relativeDay(dateIso: string): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateIso}T00:00:00`);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1) return `In ${diffDays} days · ${target.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  if (diffDays === -1) return 'Yesterday (overdue)';
  return `${-diffDays} days overdue`;
}

/** "1.9 s" — pipeline step durations. */
export function fmtDuration(fromIso: string, toIso: string): string {
  const ms = new Date(toIso).getTime() - new Date(fromIso).getTime();
  return `${(Math.max(0, ms) / 1000).toFixed(1)} s`;
}
