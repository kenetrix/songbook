import { request } from './client';
import type { User } from './types';

// Counterpart of internal/httpapi/account.go.

/** A logged-in device. */
export interface Device {
  id: string;
  userAgent: string;
  createdAt: string;
  /** Accurate to about a day. */
  usedAt: string;
  current: boolean;
}

/** What an authenticator app needs. */
export interface SecondFactorProposal {
  secret: string;
  uri: string;
}

/** Changes the name used for logging in and shown to others. */
export const changeName = (name: string) => request<User>('PUT', '/account/name', { name });
export const changeProfile = (profile: Pick<User, 'displayName' | 'title'>) => request<User>('PUT', '/account/profile', profile);
export const changePassword = (current: string, password: string) =>
  request('PUT', '/account/password', { current, password });

export const listDevices = () => request<Device[]>('GET', '/account/sessions');
export const logoutDevice = (id: string) => request('DELETE', `/account/sessions/${id}`);
export const logoutOtherDevices = () => request('DELETE', '/account/sessions');

export const proposeSecondFactor = () => request<SecondFactorProposal>('POST', '/account/second-factor/proposal');
export const enableSecondFactor = (secret: string, password: string, code: string) =>
  request('PUT', '/account/second-factor', { secret, password, code });
export const disableSecondFactor = (password: string, code: string) =>
  request('DELETE', '/account/second-factor', { password, code });

/** The version of the app that is running on the server. */
export const getVersion = () => request<{ version: string }>('GET', '/version');
