import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

/** The roles a coordinator can give someone, with what each lets them do. */
export const ROLE_OPTIONS: readonly { role: UserRole; label: string; hint: string }[] = [
  { role: 'speaker', label: 'Speaker', hint: 'Records prompts' },
  { role: 'reviewer', label: 'Reviewer', hint: 'Marks recordings valid or invalid' },
  { role: 'coordinator', label: 'Coordinator', hint: 'Manages prompts and people' },
  { role: 'operator', label: 'Operator', hint: 'Runs the instance' },
];

/** "Speaker, Reviewer". */
export function roleLabels(roles: readonly UserRole[]): string {
  return ROLE_OPTIONS.filter((option) => roles.includes(option.role))
    .map((option) => option.label)
    .join(', ');
}
