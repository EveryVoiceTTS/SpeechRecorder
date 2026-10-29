import { inject } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import { ConfigService } from '../services/config';
import { SUPABASE_CLIENT } from './supabase-client.token';

/**
 * The Supabase client when this community uses Supabase, otherwise `null`
 * (e.g. `authentication: { type: none }` for local development). Supabase is
 * both the authentication service and the application database, so the
 * `authentication` block of community-config.yaml decides both.
 *
 * Must be called in an injection context, such as a field initializer.
 */
export function injectSupabaseClientIfConfigured(): SupabaseClient | null {
  return inject(ConfigService).getAuthConfig().type === 'supabase' ? inject(SUPABASE_CLIENT) : null;
}
