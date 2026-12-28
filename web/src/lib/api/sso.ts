import { request } from './client';

// Counterpart of internal/httpapi/sso.go.

/** What everybody may know about the external login. */
export type SsoInfo =
  | { enabled: false }
  | {
      enabled: true;
      /** Name of the provider. */
      name: string;
      /** The address of the app the provider sends users back to. */
      origin: string;
      startUrl: string;
    };

export interface SsoSettings {
  name: string;
  issuer: string;
  clientId: string;
  origin: string;
  /** Whether unknown users become members. */
  createUsers: boolean;
}

/** The secret itself never leaves the server. */
export type StoredSsoSettings = SsoSettings & { hasSecret: boolean };

export const getSsoInfo = () => request<SsoInfo>('GET', '/sso');
export const getSsoSettings = () => request<StoredSsoSettings | null>('GET', '/sso/settings');
/** An empty secret keeps the stored one. */
export const saveSsoSettings = (settings: SsoSettings, clientSecret: string) =>
  request<StoredSsoSettings>('PUT', '/sso/settings', { ...settings, clientSecret });
export const deleteSsoSettings = () => request('DELETE', '/sso/settings');

/** Returns the address at the provider that has to be opened next. */
export const beginLink = (password: string) => request<{ url: string }>('POST', '/account/sso', { password });
export const unlink = (password: string) => request('DELETE', '/account/sso', { password });

export const callbackUrl = (origin: string) => `${origin}/api/sso/callback`;

/** Takes the error code the server sent the browser back with out of the address. */
export function takeSsoError(): string {
  const code = new URLSearchParams(location.search).get('sso_error') ?? '';
  if (code) history.replaceState(history.state, '', `/${location.hash}`);
  return code;
}
