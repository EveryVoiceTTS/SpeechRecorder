// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-21.

import { describe, expect, it } from 'vitest';
import type { UserRole } from '@speech-recorder/speech-recorder-api/auth';

import { defaultRouteForRoles } from './authorization-policy';

describe('defaultRouteForRoles', () => {
  it.each([
    [['speaker'], '/record'],
    [['coordinator'], '/prompts'],
    [['reviewer'], '/review'],
    [['operator'], '/admin'],
    [['speaker', 'coordinator'], '/record'],
    [[], '/access-denied'],
  ] satisfies readonly [readonly UserRole[], string][])(
    'returns %s for the role set',
    (roles, expectedRoute) => {
      expect(defaultRouteForRoles(roles)).toBe(expectedRoute);
    },
  );
});
