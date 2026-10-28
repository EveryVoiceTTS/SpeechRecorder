/**
 * Coarse user roles from PRD section 3 (Speaker, Reviewer, Coordinator,
 * Instance Operator).
 */
export type Role = 'speaker' | 'reviewer' | 'coordinator' | 'operator';

/**
 * Minimal speaker identity, just enough to attach a speakerId to clips.
 *
 * TODO: replace with a real authenticated user once auth is built. Real
 * username/password accounts are a stated PRD requirement (6.3), but
 * AuthenticationService has no defined API yet -- see
 * internal_documentation/implementation-plan.md open question 3.
 */
export interface Speaker {
  id: string;
  displayName: string;
}
