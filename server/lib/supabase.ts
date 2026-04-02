import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ?? ''

const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

// Default client (no auth context)
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Service role client (bypasses RLS — for server-side operations like Telegram bot)
export function createServiceClient() {
  return createClient(supabaseUrl, supabaseServiceRoleKey)
}

// Create a client authenticated as a specific user (for RLS)
export function createUserClient(accessToken: string) {
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  })
}
