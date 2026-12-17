import { Injectable } from '@angular/core';
import { EventItem } from './data';

@Injectable({ providedIn: 'root' })
export class UiState {
  /** Returns the time remaining until an event's local date and time. */
  countdown(targetISO: string, eventTime = ''): { days: number; hours: number; minutes: number; seconds: number; done: boolean } {
    const target = eventTimestamp(targetISO, eventTime);
    const now = Date.now();
    const diff = target - now;
    if (!Number.isFinite(target) || diff <= 0) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, done: true };
    }
    return {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      minutes: Math.floor((diff % 3600000) / 60000),
      seconds: Math.floor((diff % 60000) / 1000),
      done: false,
    };
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  shortDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  monthDay(iso: string): { month: string; day: string } {
    const d = new Date(iso);
    return {
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      day: d.toLocaleDateString('en-US', { day: 'numeric' }),
    };
  }

  percentageOf(ev: EventItem): number {
    return Math.min(100, Math.round((ev.registered / ev.capacity) * 100));
  }

  pad(n: number): string {
    return n < 10 ? `0${n}` : `${n}`;
  }
}

function eventTimestamp(date: string, time: string): number {
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!dateParts) return Number.NaN;

  const year = Number(dateParts[1]);
  const month = Number(dateParts[2]) - 1;
  const day = Number(dateParts[3]);
  const target = new Date(year, month, day);
  if (
    target.getFullYear() !== year ||
    target.getMonth() !== month ||
    target.getDate() !== day
  ) {
    return Number.NaN;
  }

  const timeParts = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(time.trim());
  if (!timeParts) {
    if (time.trim()) return Number.NaN;
    target.setHours(0, 0, 0, 0);
    return target.getTime();
  }

  let hours = Number(timeParts[1]);
  const minutes = Number(timeParts[2]);
  const period = timeParts[3]?.toUpperCase();
  if (minutes > 59) return Number.NaN;
  if (period) {
    if (hours < 1 || hours > 12) return Number.NaN;
    hours = hours % 12 + (period === 'PM' ? 12 : 0);
  } else if (hours > 23) {
    return Number.NaN;
  }

  target.setHours(hours, minutes, 0, 0);
  return target.getTime();
}
