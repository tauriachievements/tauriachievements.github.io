import { DestroyRef, inject, signal } from '@angular/core';

const MINUTE_MS = 60_000;

export function runAge(completedAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(completedAt)) / MINUTE_MS));
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
}

export function injectRunAge(): (completedAt: string) => string {
  const now = signal(Date.now());
  const clock = setInterval(() => now.set(Date.now()), MINUTE_MS);
  inject(DestroyRef).onDestroy(() => clearInterval(clock));
  return completedAt => runAge(completedAt, now());
}
