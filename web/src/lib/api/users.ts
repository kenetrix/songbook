import { request } from './client';
import type { InviteLink, User } from './types';

export const listUsers = () => request<User[]>('GET', '/users');
export const deleteUser = (id: number) => request('DELETE', `/users/${id}`);
export const createInvite = () => request<InviteLink>('POST', '/invites');
/** Helps a member who lost their authenticator app. */
export const removeSecondFactor = (id: number) => request('DELETE', `/users/${id}/second-factor`);
export const createResetLink = (id: number) => request<InviteLink>('POST', `/users/${id}/reset-link`);

/** userName is empty for invites that create a new account. */
export const inspectInvite = (token: string) =>
  request<{ userName: string }>('POST', '/invites/inspect', { token });
export const acceptInvite = (token: string, name: string, password: string) =>
  request<User>('POST', '/invites/accept', { token, name, password });
