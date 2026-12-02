-- The storage broker Edge Function (supabase/functions/storage) runs as the
-- service role. This project doesn't grant new tables to any role
-- automatically, so the broker couldn't read prompts or clips: every upload
-- failed with "permission denied" (a 500 from the function).
--
-- It reads `prompt` for the per-clip metadata file, and `clip_record` to refuse
-- clips that are already saved and to find a clip's audio for playback.
grant select on public.prompt, public.clip_record to service_role;
