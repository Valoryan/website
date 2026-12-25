/** Send an event to Google Analytics. Does nothing in draft builds, where the tag is left out. Never pass anything a visitor typed, or where they are. */
export function track(name: string, details: Record<string, string> = {}) {
  (window as { gtag?: (...args: unknown[]) => void }).gtag?.('event', name, details);
}
