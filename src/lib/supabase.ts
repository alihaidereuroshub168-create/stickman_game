/**
 * Supabase client. Created ONLY when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
 * are present. Otherwise null, and the app runs in guest/localStorage mode.
 *
 * IMPORTANT: only the anon (public) key is ever used here. The service-role key must
 * never be put in frontend code or committed to the repo.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;

export const isSupabaseConfigured = (): boolean => supabase !== null;