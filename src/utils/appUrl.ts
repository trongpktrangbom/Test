/**
 * Returns the shareable public origin of the app.
 *
 * AI Studio's private preview URL (`ais-dev-*`) is locked behind
 * `applet-auth-bridge` and returns Google HTTP 403 on other accounts/phones.
 * Converting `ais-dev-` -> `ais-pre-` points QR codes & staff links to the
 * shared app URL so other devices can open it once published/shared.
 */
export function getPublicAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }
  return origin;
}

export function isPrivateDevOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('ais-dev-');
}
