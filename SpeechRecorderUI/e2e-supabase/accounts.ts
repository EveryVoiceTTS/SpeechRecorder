/** The test accounts global-setup.ts creates, one per role. */
export const ACCOUNTS = {
  coordinator: { email: 'coordinator@example.com', roles: ['coordinator'] },
  speaker: { email: 'speaker@example.com', roles: ['speaker'] },
  reviewer: { email: 'reviewer@example.com', roles: ['reviewer'] },
} as const;

export type Account = keyof typeof ACCOUNTS;

/** Every test account's password. The database is thrown away after the run. */
export const PASSWORD = 'e2e-password';

/** The bucket the storage broker writes to (STORAGE_BUCKET in the workflow). */
export const BUCKET = 'recordings';

/** A required environment variable, from `supabase status` in the workflow. */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name} (see .github/workflows/supabase-tests.yml).`);
  }
  return value;
}
