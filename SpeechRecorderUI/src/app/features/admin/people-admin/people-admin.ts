import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { firstValueFrom } from 'rxjs';

import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { Invite, Person } from '../../../core/models/person';
import { PeopleService } from '../../../core/services/people';
import { PersonDialog, PersonDialogData, PersonDialogResult } from '../dialogs/person-dialog';
import { roleLabels } from '../dialogs/roles';
import { ShareLinkDialog, ShareLinkDialogData } from '../dialogs/share-link-dialog';
import { NeedsSupabase } from '../../../shared/needs-supabase/needs-supabase';

/**
 * The Admin page's people section, for coordinators: invite people with
 * one-time links, approve their accounts, change roles and display names,
 * disable or re-enable accounts, and create password reset links. No email is
 * sent at any point (decided 2026-10-29).
 */
@Component({
  selector: 'app-people-admin',
  imports: [
    NeedsSupabase,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTableModule,
    MatTabsModule,
  ],
  templateUrl: './people-admin.html',
  styleUrl: './people-admin.scss',
})
export class PeopleAdmin {
  private readonly peopleService = inject(PeopleService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly authentication = inject(AuthenticationStateService);

  protected readonly available = this.peopleService.available;
  protected readonly roleLabels = roleLabels;
  protected readonly peopleColumns = ['name', 'roles', 'status', 'actions'];
  protected readonly inviteColumns = ['name', 'roles', 'dates', 'state', 'actions'];

  protected readonly people = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.peopleService.listPeople(),
    defaultValue: [],
  });
  protected readonly invites = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.peopleService.listInvites(),
    defaultValue: [],
  });

  protected readonly pendingCount = computed(
    () => this.people.value().filter((p) => p.status === 'pending').length,
  );
  protected readonly myId = computed(() => {
    const state = this.authentication.authenticationState();
    return state.status === 'authenticated' ? state.session.user.id : null;
  });

  protected async invite(): Promise<void> {
    const details = await this.openPersonDialog({ mode: 'invite' });
    if (!details) {
      return;
    }
    try {
      const link = await this.peopleService.createInvite(
        details.displayName,
        details.roles,
        details.validDays,
      );
      this.invites.reload();
      this.showLink({
        title: `Invite for ${details.displayName}`,
        description:
          `This link lets ${details.displayName} choose a username and password. It works ` +
          `once, for ${details.validDays} day${details.validDays === 1 ? '' : 's'}. ` +
          "You'll approve their account after they use it.",
        link,
      });
    } catch (error) {
      this.showError(error);
    }
  }

  protected async edit(person: Person): Promise<void> {
    const details = await this.openPersonDialog({
      mode: 'edit',
      displayName: person.displayName,
      roles: person.roles,
    });
    if (details) {
      await this.run(
        () => this.peopleService.updatePerson(person.id, details.displayName, details.roles),
        `Saved ${details.displayName}`,
      );
    }
  }

  protected async approve(person: Person): Promise<void> {
    await this.run(
      () => this.peopleService.approve(person.id),
      `${person.displayName} can now sign in`,
    );
  }

  protected async disable(person: Person): Promise<void> {
    await this.run(
      () => this.peopleService.disable(person.id),
      `${person.displayName} can no longer sign in`,
    );
  }

  protected async enable(person: Person): Promise<void> {
    await this.run(
      () => this.peopleService.enable(person.id),
      `${person.displayName} can sign in again`,
    );
  }

  protected async createResetLink(person: Person): Promise<void> {
    try {
      const link = await this.peopleService.createResetLink(person.id);
      this.showLink({
        title: `Password reset for ${person.displayName}`,
        description:
          `This link lets ${person.displayName} (${person.username}) choose a new password. ` +
          'It works once, for 24 hours, and replaces any earlier reset link for them.',
        link,
      });
    } catch (error) {
      this.showError(error);
    }
  }

  protected async revoke(invite: Invite): Promise<void> {
    try {
      await this.peopleService.revokeInvite(invite.id);
      this.snackBar.open(`Invite for ${invite.displayName} cancelled`, undefined, {
        duration: 3000,
      });
    } catch (error) {
      this.showError(error);
    }
    this.invites.reload();
  }

  protected errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private openPersonDialog(data: PersonDialogData): Promise<PersonDialogResult | undefined> {
    return firstValueFrom(
      this.dialog
        .open<PersonDialog, PersonDialogData, PersonDialogResult>(PersonDialog, { data })
        .afterClosed(),
    );
  }

  private showLink(data: ShareLinkDialogData): void {
    this.dialog.open(ShareLinkDialog, { data, width: '36rem' });
  }

  /** Runs a change to someone's account, then shows `message` and reloads the list. */
  private async run(change: () => Promise<void>, message: string): Promise<void> {
    try {
      await change();
      this.snackBar.open(message, undefined, { duration: 3000 });
    } catch (error) {
      this.showError(error);
    }
    this.people.reload();
  }

  private showError(error: unknown): void {
    this.snackBar.open(this.errorMessage(error), 'Dismiss');
  }
}
