import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { Track } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { TrackPlayer } from '../../shared/track-player';

const PAGE_SIZE = 6;

/** "Shared with me" page: tracks my friends shared with me, even private ones. */
@Component({
  imports: [DatePipe],
  templateUrl: './shared-page.html',
  styleUrl: './shared-page.css',
})
export class SharedPageComponent implements OnDestroy {
  private readonly service = inject(TrackService);
  readonly player = new TrackPlayer(this.service);

  readonly tracks = signal<Track[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly loading = signal(false);
  readonly listError = signal('');

  constructor() {
    this.load();
  }

  load(page = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.listError.set('');
    this.service.sharedWithMe(page, PAGE_SIZE).subscribe({
      next: (response) => {
        console.debug('[SharedPage] Pistes partagées chargées', response.total);
        this.tracks.set(response.items);
        this.total.set(response.total);
        this.pages.set(response.pages);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[SharedPage] Chargement impossible', error);
        this.listError.set(error.error?.message ?? 'Impossible de charger les pistes partagées.');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.player.revoke();
  }
}
