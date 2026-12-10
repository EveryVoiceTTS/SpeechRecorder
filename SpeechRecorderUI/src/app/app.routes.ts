import { Routes } from '@angular/router';

import { anonymousOnly, requireRoles } from './core/auth/authorization.guards';
import { ROUTE_ROLES } from './core/auth/authorization-policy';
import { confirmLeaving } from './features/record/record-page/leave-guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
    canActivate: [anonymousOnly],
  },
  // Public: reached from links a coordinator shares (invites and password resets).
  {
    path: 'join',
    loadComponent: () => import('./features/join/join-page').then((m) => m.JoinPage),
  },
  {
    path: 'reset',
    loadComponent: () =>
      import('./features/reset-password/reset-password-page').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'access-denied',
    loadComponent: () =>
      import('./features/access-denied/access-denied-page').then((m) => m.AccessDeniedPage),
  },
  // The prompt alone, for a monitor in the recording booth, opened from the
  // Record page. No sign-in needed: it only shows what that page sends it.
  {
    path: 'record/booth',
    title: 'Booth display · EveryVoice SpeechRecorder',
    loadComponent: () => import('./features/record/booth/booth-page').then((m) => m.BoothPage),
    data: { hideNav: true },
  },
  {
    path: 'record',
    loadComponent: () =>
      import('./features/record/record-page/record-page').then((m) => m.RecordPage),
    canActivate: [requireRoles(...ROUTE_ROLES.record)],
    canDeactivate: [confirmLeaving],
  },
  {
    path: 'prompts',
    loadComponent: () =>
      import('./features/prompt-management/prompt-management-page').then(
        (m) => m.PromptManagementPage,
      ),
    canActivate: [requireRoles(...ROUTE_ROLES.prompts)],
  },
  {
    path: 'review',
    loadComponent: () => import('./features/review/review-page').then((m) => m.ReviewPage),
    canActivate: [requireRoles(...ROUTE_ROLES.review)],
  },
  {
    path: 'export',
    loadComponent: () => import('./features/export/export-page').then((m) => m.ExportPage),
    canActivate: [requireRoles(...ROUTE_ROLES.export)],
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
    canActivate: [requireRoles(...ROUTE_ROLES.admin)],
  },
  {
    path: 'me',
    loadComponent: () => import('./features/stats/my-activity-page').then((m) => m.MyActivityPage),
    canActivate: [requireRoles(...ROUTE_ROLES.me)],
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
];
