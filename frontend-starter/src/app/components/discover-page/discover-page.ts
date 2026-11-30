import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { saveBlob } from '../../shared/download';
import { MUSIC_STYLES, OTHER_STYLE } from '../../shared/music';
import { AuthService } from '../../shared/services/auth.service';
import { Track } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';

const PAGE_SIZE = 6;

/**
 * Community page: latest public tracks and search across accessible tracks.
 * The selected tag lives in the URL (/discover?tag=jam) so a tag clicked in the
 * library opens its whole "family" here, and the link can be shared.
 */
@Component({
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './discover-page.html',
  styleUrl: './discover-page.css',
})
export class DiscoverPageComponent implements OnDestroy {
  private readonly service = inject(TrackService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** Used to tell my private tracks apart from private tracks shared with me. */
  readonly me = inject(AuthService).userId;

  readonly recent = signal<Track[]>([]);
  readonly recentError = signal('');

  readonly criteria = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    style: new FormControl('', { nonNullable: true }),
  });
  readonly styles = MUSIC_STYLES;
  readonly otherStyle = OTHER_STYLE;
  readonly activeTag = signal('');

  readonly results = signal<Track[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly searching = signal(false);
  readonly searchError = signal('');

  readonly audioUrl = signal('');
  readonly playingTrackId = signal<string | null>(null);
  readonly audioError = signal('');

  constructor() {
    this.loadRecent();
    // Emits immediately with the current URL, then on every tag change:
    // this runs the initial search as well as each tag filter.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.activeTag.set(params.get('tag') ?? '');
      this.search();
    });
  }

  loadRecent(): void {
    this.recentError.set('');
    this.service.recent().subscribe({
      next: (tracks) => {
        console.debug('[DiscoverPage] Pistes récentes chargées', tracks.length);
        this.recent.set(tracks);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[DiscoverPage] Chargement des pistes récentes impossible', error);
        this.recentError.set(error.error?.message ?? 'Impossible de charger les nouveautés.');
      },
    });
  }

  /** Runs the search with the current criteria; a new search starts at page 1. */
  search(page = 1): void {
    this.page.set(page);
    this.searching.set(true);
    this.searchError.set('');

    const criteria = { ...this.criteria.getRawValue(), tag: this.activeTag(), page, limit: PAGE_SIZE };
    this.service.search(criteria).subscribe({
      next: (response) => {
        console.debug('[DiscoverPage] Résultats de recherche', response.total);
        this.results.set(response.items);
        this.total.set(response.total);
        this.pages.set(response.pages);
        this.searching.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[DiscoverPage] Recherche impossible', error);
        this.searchError.set(error.error?.message ?? 'La recherche a échoué.');
        this.searching.set(false);
      },
    });
  }

  /** Shows the whole family of a tag; the URL change triggers the search. */
  filterByTag(tag: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tag } });
  }

  clearTag(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  clear(): void {
    this.criteria.reset();
    if (this.activeTag()) this.clearTag();
    else this.search();
  }

  download(track: Track): void {
    this.audioError.set('');
    this.service.download(track.id).subscribe({
      next: (blob) => saveBlob(blob, track.originalName),
      error: (error: HttpErrorResponse) => {
        console.error('[DiscoverPage] Téléchargement impossible', error);
        this.audioError.set('Impossible de télécharger ce morceau.');
      },
    });
  }

  play(track: Track): void {
    this.audioError.set('');
    this.service.audio(track.id).subscribe({
      next: (blob) => {
        console.debug('[DiscoverPage] Audio chargé', track.id);
        const previousUrl = this.audioUrl();
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        this.audioUrl.set(URL.createObjectURL(blob));
        this.playingTrackId.set(track.id);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[DiscoverPage] Lecture impossible', error);
        this.audioError.set(error.error?.message ?? 'Impossible de lire ce morceau.');
        this.playingTrackId.set(null);
      },
    });
  }

  ngOnDestroy(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }
}
