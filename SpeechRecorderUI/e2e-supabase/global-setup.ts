import { createClient } from '@supabase/supabase-js';

import { ACCOUNTS, BUCKET, env, PASSWORD } from './accounts';

/**
 * Creates the test accounts (with their roles) and the storage bucket in the
 * local Supabase, with the service-role key. Accounts are made directly,
 * as in the Supabase dashboard, rather than through invites.
 */
export default async function globalSetup(): Promise<void> {
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });

  for (const { email, roles } of Object.values(ACCOUNTS)) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: email.split('@')[0] },
    });
    if (error) {
      throw new Error(`Couldn't create ${email}: ${error.message}`);
    }
    const update = await admin
      .from('profile')
      .update({ roles: [...roles] })
      .eq('id', data.user.id);
    if (update.error) {
      throw new Error(`Couldn't set the roles of ${email}: ${update.error.message}`);
    }
  }

  const bucket = await admin.storage.createBucket(BUCKET, { public: false });
  if (bucket.error) {
    throw new Error(`Couldn't create the ${BUCKET} bucket: ${bucket.error.message}`);
  }
}
