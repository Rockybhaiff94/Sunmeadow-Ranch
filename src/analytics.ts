import { inject } from '@vercel/analytics';

let initialized = false;

/**
 * Enable cookie-less Vercel Web Analytics for hosted web traffic without
 * leaking session or invite query parameters or triggering local preview 404s.
 */
export function initWebAnalytics(): void {
  if (initialized || typeof window === 'undefined') return;
  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (import.meta.env.PROD && isLocalHost) return;

  initialized = true;
  inject({
    mode: import.meta.env.DEV ? 'development' : 'production',
    beforeSend(event) {
      try {
        const parsed = new URL(event.url);
        parsed.search = '';
        return { ...event, url: parsed.toString() };
      } catch {
        return event;
      }
    },
  });
}
