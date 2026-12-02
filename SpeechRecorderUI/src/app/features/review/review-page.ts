import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import { ReviewableClip, ReviewInput, ReviewQuery } from '../../core/models/review';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { ClipPlayer } from './clip-player/clip-player';
import { CorrectTextDialog } from './dialogs/correct-text-dialog';
import { InvalidReasonDialog, InvalidReasonResult } from './dialogs/invalid-reason-dialog';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

/** The review reason recorded when a clip's audio isn't in storage. */
const MISSING_AUDIO_REASON = 'The audio file is missing from storage.';

/** How long to wait after typing before searching. */
const SEARCH_DELAY_MS = 300;

/**
 * Lets reviewers mark recorded clips valid or invalid, and correct a clip's
 * text to match what was said (PRD 5.3, 6.4). An invalid clip sends its prompt
 * back to the speaker and isn't exported; a corrected clip counts as valid.
 *
 * Each clip shows who recorded it and, once reviewed, who reviewed it, and can
 * be played (`ClipPlayer`, through the storage broker).
 * TODO: keyboard shortcuts for faster review.
 */
@Component({
  selector: 'app-review-page',
  imports: [
    NeedsSupabase,
    ClipPlayer,
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatCardModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  providers: [provideNativeDateAdapter()],
  templateUrl: './review-page.html',
  styleUrl: './review-page.scss',
})
export class ReviewPage {
  private readonly reviewService = inject(ReviewService);
  private readonly promptService = inject(PromptService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly available = this.reviewService.available;
  protected readonly columns = ['audio', 'prompt', 'speaker', 'details', 'status', 'actions'];

  protected readonly status = signal<ReviewQuery['status']>('unreviewed');
  /** What's typed in the search box; `search` follows it after a short pause. */
  protected readonly searchText = signal('');
  private readonly search = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly languageId = signal<string | null>(null);
  protected readonly speakerId = signal<string | null>(null);
  protected readonly from = signal<Date | null>(null);
  protected readonly to = signal<Date | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(25);

  protected readonly page = resource({
    params: (): ReviewQuery | undefined =>
      this.available
        ? {
            status: this.status(),
            search: this.search(),
            languageId: this.languageId(),
            speakerId: this.speakerId(),
            from: this.from(),
            to: this.to(),
            pageIndex: this.pageIndex(),
            pageSize: this.pageSize(),
          }
        : undefined,
    loader: ({ params }) => this.reviewService.listClips(params),
    defaultValue: { clips: [], total: 0 },
  });

  /** The choices for the language and speaker filters. */
  protected readonly languages = resource({
    params: () => (this.available ? true : undefined),
    loader: async () => (await this.promptService.filterOptions()).languages,
    defaultValue: [],
  });
  protected readonly speakers = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.reviewService.speakers(),
    defaultValue: [],
  });

  protected setLanguage(languageId: string | null): void {
    this.languageId.set(languageId);
    this.pageIndex.set(0);
  }

  protected setSpeaker(speakerId: string | null): void {
    this.speakerId.set(speakerId);
    this.pageIndex.set(0);
  }

  protected setStatus(status: ReviewQuery['status']): void {
    this.status.set(status);
    this.pageIndex.set(0);
  }

  protected onSearchInput(text: string): void {
    this.searchText.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.search.set(text);
      this.pageIndex.set(0);
    }, SEARCH_DELAY_MS);
  }

  protected setFrom(day: Date | null): void {
    this.from.set(day);
    this.pageIndex.set(0);
  }

  protected setTo(day: Date | null): void {
    this.to.set(day);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected async markValid(clip: ReviewableClip): Promise<void> {
    await this.save(clip, { status: 'valid', reason: null, correctedText: null }, 'Marked valid');
  }

  protected async markInvalid(clip: ReviewableClip): Promise<void> {
    const result = await firstValueFrom(
      this.dialog
        .open<InvalidReasonDialog, { clip: ReviewableClip }, InvalidReasonResult>(
          InvalidReasonDialog,
          { data: { clip } },
        )
        .afterClosed(),
    );
    if (!result) {
      return;
    }
    await this.save(
      clip,
      { status: 'invalid', reason: result.reason || null, correctedText: null },
      'Marked invalid. The speaker will be asked to record it again.',
    );
  }

  /**
   * A clip whose audio isn't in storage can't be used, so it's marked invalid
   * straight away (decided 2026-12-02). Its prompt goes back to the speaker.
   */
  protected async markAudioMissing(clip: ReviewableClip): Promise<void> {
    if (clip.status === 'invalid') {
      return;
    }
    await this.save(
      clip,
      { status: 'invalid', reason: MISSING_AUDIO_REASON, correctedText: null },
      "Marked invalid: this clip's audio is missing. The speaker will be asked to record it again.",
    );
  }

  protected async correctText(clip: ReviewableClip): Promise<void> {
    const text = await firstValueFrom(
      this.dialog
        .open<CorrectTextDialog, { clip: ReviewableClip }, string>(CorrectTextDialog, {
          data: { clip },
        })
        .afterClosed(),
    );
    if (!text) {
      return;
    }
    // Text that matches what the speaker was shown isn't a correction.
    const correctedText = text === clip.textRecorded ? null : text;
    await this.save(
      clip,
      { status: 'valid', reason: null, correctedText },
      correctedText ? 'Text corrected and marked valid' : 'Marked valid',
    );
  }

  protected errorMessage(): string {
    const error = this.page.error();
    return error instanceof Error ? error.message : String(error);
  }

  private async save(clip: ReviewableClip, input: ReviewInput, message: string): Promise<void> {
    try {
      await this.reviewService.review(clip.clipId, input);
      this.snackBar.open(message, undefined, { duration: 3000 });
    } catch (error) {
      this.snackBar.open(error instanceof Error ? error.message : String(error), 'Dismiss');
    }
    this.page.reload();
  }

  protected languageName(id: string): string {
    return this.languages.value().find((language) => language.id === id)?.displayName ?? id;
  }
}
