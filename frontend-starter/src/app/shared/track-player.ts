import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { saveBlob } from './download';
import { Track } from './models/track.model';
import { TrackService } from './services/track.service';

/**
 * Playback and download state shared by the pages listing other users' tracks.
 * The audio route needs the JWT header, so the file is fetched as a blob and
 * played through an object URL, revoked when replaced or when the page closes.
 */
export class TrackPlayer {
  readonly url = signal('');
  readonly playingId = signal<string | null>(null);
  readonly error = signal('');

  constructor(private readonly service: TrackService) {}

  play(track: Track): void {
    this.error.set('');
    this.service.audio(track.id).subscribe({
      next: (blob) => {
        console.debug('[TrackPlayer] Audio chargé', track.id);
        this.revoke();
        this.url.set(URL.createObjectURL(blob));
        this.playingId.set(track.id);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TrackPlayer] Lecture impossible', error);
        this.error.set(error.error?.message ?? 'Impossible de lire ce morceau.');
        this.playingId.set(null);
      },
    });
  }

  download(track: Track): void {
    this.error.set('');
    this.service.download(track.id).subscribe({
      next: (blob) => saveBlob(blob, track.originalName),
      error: (error: HttpErrorResponse) => {
        console.error('[TrackPlayer] Téléchargement impossible', error);
        this.error.set('Impossible de télécharger ce morceau.');
      },
    });
  }

  /** Releases the object URL; call it from ngOnDestroy. */
  revoke(): void {
    const url = this.url();
    if (url) URL.revokeObjectURL(url);
  }
}
