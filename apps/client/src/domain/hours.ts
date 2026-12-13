import type { Place } from './types';

export interface OpenStatus {
  open: boolean;
  label: string;
}

function fmt(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 || 12;
  return mm ? `${h}:${String(mm).padStart(2, '0')} ${ap}` : `${h} ${ap}`;
}

/** Live open/closed status for the given moment. Recomputed on every render, so it stays current. */
export function openStatus(place: Pick<Place, 'opensAt' | 'closesAt'>, now: Date): OpenStatus {
  const { opensAt, closesAt } = place;
  if (opensAt === 0 && closesAt >= 1440) return { open: true, label: 'Open 24 hours' };

  const t = now.getHours() * 60 + now.getMinutes();
  const crosses = closesAt > 1440;
  const open = crosses ? t >= opensAt || t < closesAt - 1440 : t >= opensAt && t < closesAt;

  if (!open) return { open: false, label: `Closed · Opens ${fmt(opensAt)}` };

  const minsLeft = crosses ? (t >= opensAt ? closesAt - t : closesAt - 1440 - t) : closesAt - t;
  return { open: true, label: minsLeft <= 60 ? `Closes soon · ${fmt(closesAt)}` : `Open · Closes ${fmt(closesAt)}` };
}
