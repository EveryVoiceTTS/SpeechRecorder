import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'record',
    loadComponent: () => import('./features/record/record-page').then((m) => m.RecordPage),
  },
  { path: '', redirectTo: 'record', pathMatch: 'full' },
  // TODO: add Sentence Management / Review / Export / Admin routes as they
  // get built -- see Docs/implementation-plan.md's build order.
];
