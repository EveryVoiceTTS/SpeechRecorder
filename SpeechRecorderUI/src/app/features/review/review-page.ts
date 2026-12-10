import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  inject,
  Injector,
  linkedSignal,
  resource,
  signal,
  viewChildren,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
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
import { ConfigService } from '../../core/services/config';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { isActivatable, isTextEntry } from '../../shared/keyboard';
import { ClipPlayer } from './clip-player/clip-player';
import { ClipWaveform } from './clip-waveform/clip-waveform';
import { CorrectTextDialog } from './dialogs/correct-text-dialog';
import {
  InvalidReasonDialog,
  InvalidReasonDialogData,
  InvalidReasonResult,
} from './dialogs/invalid-reason-dialog';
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
 * Each row shows only what a reviewer judges with: the player, the prompt
 * text, the speaker, and the decision (redesigned 2026-12-10). The pressed
 * Valid / Invalid button is the clip's status, so there's no separate status
 * column. Everything else (the waveform, `ClipWaveform`, PRD 6.4; when it was
 * recorded; its language and dataset; when it was reviewed) is in a details
 * row under the clip, open for one clip at a time.
 *
 * Keyboard shortcuts (added 2026-12-08) act on the current clip, which is
 * highlighted: J / K move to the next / previous clip (clicking a row also
 * chooses it), Space plays or pauses, V marks it valid, I invalid, C corrects
 * its text, and D shows or hides its details. They're ignored while typing or
 * while a dialog is open. The list of them is behind a button.
 */
@Component({
  selector: 'app-review-page',
  imports: [
    NeedsSupabase,
    ClipPlayer,
    ClipWaveform,
    DatePipe,
    MatButtonModule,
    MatButtonToggleModule,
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
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class ReviewPage {
  private readonly reviewService = inject(ReviewService);
  private readonly promptService = inject(PromptService);
  private readonly configService = inject(ConfigService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly injector = inject(Injector);

  protected readonly available = this.reviewService.available;
  protected readonly columns = ['audio', 'prompt', 'speaker', 'decision'];
  protected readonly showShortcuts = signal(false);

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

  /**
   * The row keyboard shortcuts act on. It stays at the same position when the
   * list reloads, so after a decision removes a clip from the list, the next
   * one is current.
   */
  protected readonly currentIndex = linkedSignal<ReviewableClip[], number>({
    source: () => this.page.value().clips,
    computation: (clips, previous) => Math.max(0, Math.min(previous?.value ?? 0, clips.length - 1)),
  });
  /** The clip whose details row is open, if any. */
  protected readonly detailsClipId = signal<string | null>(null);
  private readonly players = viewChildren(ClipPlayer);

  /** The languages (for the filter) and the datasets' names (for the details). */
  protected readonly filterOptions = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.promptService.filterOptions(),
    defaultValue: { languages: [], datasets: [], categories: [] },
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
    const { invalidReasons, allowOtherInvalidReason } = this.configService.getConfig().review;
    const result = await firstValueFrom(
      this.dialog
        .open<InvalidReasonDialog, InvalidReasonDialogData, InvalidReasonResult>(
          InvalidReasonDialog,
          { data: { clip, reasons: invalidReasons, allowOther: allowOtherInvalidReason } },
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

  protected toggleDetails(clip: ReviewableClip): void {
    this.detailsClipId.update((open) => (open === clip.clipId ? null : clip.clipId));
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.dialog.openDialogs.length > 0) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && isTextEntry(target)) return;

    const clips = this.page.value().clips;
    const index = this.currentIndex();
    const clip = clips[index];
    if (!clip) return;

    switch (event.key.toLowerCase()) {
      case 'j':
        this.moveTo(Math.min(index + 1, clips.length - 1));
        break;
      case 'k':
        this.moveTo(Math.max(index - 1, 0));
        break;
      case ' ':
        // A focused button already responds to Space; let it.
        if (target && isActivatable(target)) return;
        event.preventDefault();
        void this.players()[index]?.toggle();
        break;
      case 'v':
        void this.markValid(clip);
        break;
      case 'i':
        void this.markInvalid(clip);
        break;
      case 'c':
        void this.correctText(clip);
        break;
      case 'd':
        this.toggleDetails(clip);
        break;
    }
  }

  /** Makes another row current and scrolls it into view. */
  private moveTo(index: number): void {
    this.currentIndex.set(index);
    afterNextRender(
      () => document.getElementById(`review-row-${index}`)?.scrollIntoView?.({ block: 'nearest' }),
      { injector: this.injector },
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
    return this.filterOptions.value().languages.find((l) => l.id === id)?.displayName ?? id;
  }

  protected datasetName(id: string): string {
    return this.filterOptions.value().datasets.find((d) => d.id === id)?.displayName ?? id;
  }
}
