import type { Routes } from '@angular/router';
import { AccountsApi } from './accounts-api.service';
export const ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    providers: [AccountsApi],
    children: [
      { path: '', loadComponent: () => import('./accounts.page').then((m) => m.AccountsPage) },
      {
        path: ':id',
        loadComponent: () => import('./account-detail.page').then((m) => m.AccountDetailPage),
      },
    ],
  },
];
