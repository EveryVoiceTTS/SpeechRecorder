// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-20.

import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';

/** Explains why an authenticated account cannot open a protected route. */
@Component({
  selector: 'app-access-denied-page',
  imports: [MatButtonModule, MatCardModule, RouterLink],
  template: `
    <main class="access-denied-page">
      <mat-card appearance="outlined">
        <mat-card-header><mat-card-title>Access denied</mat-card-title></mat-card-header>
        <mat-card-content>
          <p>Your account does not have permission to open that page.</p>
        </mat-card-content>
        <mat-card-actions align="end">
          <a mat-button routerLink="/record">Go to recording</a>
        </mat-card-actions>
      </mat-card>
    </main>
  `,
  styles: `
    .access-denied-page {
      max-width: 40rem;
      margin: 0 auto;
      padding: 2rem 1rem;
    }
  `,
})
export class AccessDeniedPage {}
