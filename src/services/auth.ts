import { createClient } from '@supabase/supabase-js';
import { setAuthProvider } from '@/apis/client';

const { DEV, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_API_BASE_URL } = import.meta
  .env;
export const auth =
  VITE_SUPABASE_URL && VITE_SUPABASE_PUBLISHABLE_KEY && VITE_API_BASE_URL
    ? createClient(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: { flowType: 'pkce' },
      }).auth
    : null;
export const demoLogin = DEV && !VITE_SUPABASE_URL && !VITE_SUPABASE_PUBLISHABLE_KEY;

if (auth) {
  const client = auth;
  setAuthProvider({
    async getAccessToken() {
      const { data, error } = await client.getSession();
      if (error) throw error;
      return data.session
        ? { token: data.session.access_token, userId: data.session.user.id }
        : null;
    },
    async refreshAccessToken() {
      const { data, error } = await client.refreshSession();
      if (error) throw error;
      return data.session
        ? { token: data.session.access_token, userId: data.session.user.id }
        : null;
    },
  });
}
