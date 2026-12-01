import {createClient} from '@supabase/supabase-js';
import {safeUrl} from './model.js';

const env = import.meta.env;
const endpoint = safeUrl(env.VITE_SUPABASE_URL);
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const cloud = endpoint && key?.startsWith('sb_publishable_') ? createClient(endpoint, key, {
  auth: {flowType: 'pkce'},
}) : null;

export const config = {
  publicOrigin: safeUrl(env.VITE_PUBLIC_ORIGIN) || location.origin,
  supportEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.VITE_SUPPORT_EMAIL ?? '') ? env.VITE_SUPPORT_EMAIL : '',
  social: safeUrl(env.VITE_SOCIAL_URL),
  privacy: safeUrl(env.VITE_PRIVACY_URL),
  terms: safeUrl(env.VITE_TERMS_URL),
};

export function requireCloud() {
  if (!cloud) throw new Error('Cloud setup is required for this action.');
  return cloud;
}

export async function result(request) {
  const {data, error} = await request;
  if (error) throw new Error(error.message || 'The request could not be completed.');
  return data;
}

export function table(name) {
  return requireCloud().from(name);
}

export function rpc(name, args = {}) {
  return result(requireCloud().rpc(name, args));
}

export function otpCallback() {
  const url = new URL(location.href);
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');
  return tokenHash && ['email', 'signup', 'recovery'].includes(type) ? {token_hash: tokenHash, type} : null;
}

export function clearOtpCallback() {
  const url = new URL(location.href);
  url.searchParams.delete('token_hash');
  url.searchParams.delete('type');
  history.replaceState(null, '', url);
}
