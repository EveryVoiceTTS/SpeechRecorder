import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'record',
    loadComponent: () => import('./features/record/record-page/record-page').then((m) => m.RecordPage),
  },
  {
    path: 'sentences',
    loadComponent: () =>
      import('./features/sentence-management/sentence-management-page').then(
        (m) => m.SentenceManagementPage,
      ),
  },
  {
    path: 'review',
    loadComponent: () => import('./features/review/review-page').then((m) => m.ReviewPage),
  },
  {
    path: 'export',
    loadComponent: () => import('./features/export/export-page').then((m) => m.ExportPage),
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
];
