import { DatePipe } from '@angular/common';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { saveBlob } from '../../shared/download';
import { MUSIC_STYLES, OTHER_STYLE, parseTags, resolveStyle } from '../../shared/music';
import { PublicUser } from '../../shared/models/friend.model';
import { Track, Visibility } from '../../shared/models/track.model';
import { FriendService } from '../../shared/services/friend.service';
import { TrackService } from '../../shared/services/track.service';

const ACCEPTED_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a'];
const MAX_SIZE_BYTES = 25 * 1024 * 1024;

@Component({
  imports: [ReactiveFormsModule, DatePipe, RouterLink],
  templateUrl: './tracks-page.html',
  styleUrl: './tracks-page.css',
})
export class TracksPageComponent implements OnDestroy {
  private readonly service = inject(TrackService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly friendService = inject(FriendService);

  readonly tracks = signal<Track[]>([]);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly loading = signal(false);
  readonly listError = signal('');

  readonly title = new FormControl('', { nonNullable: true });
  /** Optional musical metadata sent along with the file. */
  readonly meta = new FormGroup({
    visibility: new FormControl<Visibility>('private', { nonNullable: true }),
    style: new FormControl('', { nonNullable: true }),
    /** Free text shown only when "Autre" is selected. */
    otherStyle: new FormControl('', { nonNullable: true }),
    tags: new FormControl('', { nonNullable: true }),
  });
  readonly styles = MUSIC_STYLES;
  readonly otherStyle = OTHER_STYLE;
  readonly styleChoice = toSignal(this.meta.controls.style.valueChanges, { initialValue: '' });
  file?: File;
  readonly fileError = signal('');
  readonly uploading = signal(false);
  readonly uploadProgress = signal(0);
  readonly uploadError = signal('');
  readonly uploadSuccess = signal('');

  readonly audioUrl = signal('');
  readonly playingTrackId = signal<string | null>(null);
  readonly audioError = signal('');
  readonly deletingId = signal<string | null>(null);
  readonly updatingId = signal<string | null>(null);

  /** Track whose share panel is open, my friends, and the ones ticked in the panel. */
  readonly sharingTrack = signal<Track | null>(null);
  readonly friends = signal<PublicUser[]>([]);
  readonly selectedFriendIds = signal<string[]>([]);
  readonly savingShares = signal(false);

  constructor() {
    this.load();
  }

  choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.[0];
    this.fileError.set('');
    this.file = undefined;

    if (!selected) return;

    const extension = selected.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ACCEPTED_EXTENSIONS.includes(extension)) {
      this.fileError.set('Format non accepté. Utilisez MP3, WAV, OGG ou M4A.');
      input.value = '';
      return;
    }
    if (selected.size > MAX_SIZE_BYTES) {
      this.fileError.set('Fichier trop volumineux (25 Mo maximum).');
      input.value = '';
      return;
    }

    this.file = selected;
    console.debug('[TracksPage] Fichier sélectionné', this.file.name);
  }

  load(): void {
    this.loading.set(true);
    this.listError.set('');
    this.service.list(this.page()).subscribe({
      next: (response) => {
        console.debug('[TracksPage] Pistes chargées', response.items.length);
        this.tracks.set(response.items);
        this.pages.set(response.pages);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Chargement impossible', error);
        this.listError.set(error.error?.message ?? 'Impossible de charger la bibliothèque.');
        this.loading.set(false);
      },
    });
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  /** Uploads the selected file, tracking progress events emitted by HttpClient. */
  upload(): void {
    if (!this.file || this.uploading()) return;

    this.uploading.set(true);
    this.uploadProgress.set(0);
    this.uploadError.set('');
    this.uploadSuccess.set('');

    const { tags, style, otherStyle, ...meta } = this.meta.getRawValue();
    this.service
      .upload(this.file, this.title.value || this.file.name, {
        ...meta,
        style: resolveStyle(style, otherStyle),
        tags: parseTags(tags),
      })
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.uploadProgress.set(Math.round((100 * event.loaded) / event.total));
          } else if (event.type === HttpEventType.Response && event.body) {
            const track = event.body;
            console.debug('[TracksPage] Piste envoyée', track.id);
            this.uploading.set(false);
            this.uploadSuccess.set(`« ${track.title} » a été ajoutée à votre bibliothèque.`);
            this.title.setValue('');
            this.meta.reset();
            this.file = undefined;
            this.page.set(1);
            this.load();
          }
        },
        error: (error: HttpErrorResponse) => {
          console.error('[TracksPage] Envoi impossible', error);
          this.uploading.set(false);
          this.uploadError.set(error.error?.message ?? "Échec de l'envoi du fichier.");
        },
      });
  }

  /** Switches a track between private and public, then updates it in place. */
  toggleVisibility(track: Track): void {
    if (this.updatingId()) return;
    const visibility: Visibility = track.visibility === 'public' ? 'private' : 'public';

    this.updatingId.set(track.id);
    this.service.update(track.id, { visibility }).subscribe({
      next: (updated) => {
        console.debug('[TracksPage] Visibilité modifiée', updated.id, updated.visibility);
        this.updatingId.set(null);
        this.replaceTrack(updated);
        this.snackBar.open(
          updated.visibility === 'public'
            ? `« ${updated.title} » est maintenant publique.`
            : `« ${updated.title} » est maintenant privée.`,
          'OK',
          { duration: 4000 },
        );
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Modification impossible', error);
        this.updatingId.set(null);
        this.snackBar.open(
          error.error?.message ?? 'Impossible de modifier cette piste.',
          'OK',
          { duration: 4000 },
        );
      },
    });
  }

  /** Opens the share panel, ticking the friends who already receive the track. */
  openShare(track: Track): void {
    this.sharingTrack.set(track);
    this.selectedFriendIds.set((track.sharedWith ?? []).map((user) => user.id));
    this.friendService.lists().subscribe({
      next: (lists) => this.friends.set(lists.friends.map((friend) => friend.user)),
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Amis indisponibles', error);
        this.snackBar.open('Impossible de charger vos amis.', 'OK', { duration: 4000 });
      },
    });
  }

  closeShare(): void {
    this.sharingTrack.set(null);
  }

  toggleFriend(userId: string): void {
    this.selectedFriendIds.update((ids) =>
      ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId],
    );
  }

  /** Saves the ticked friends; unticking a friend stops sharing with them. */
  saveShares(): void {
    const track = this.sharingTrack();
    if (!track || this.savingShares()) return;

    this.savingShares.set(true);
    this.service.setShares(track.id, this.selectedFriendIds()).subscribe({
      next: (updated) => {
        console.debug('[TracksPage] Partages enregistrés', updated.id, updated.sharedWith?.length);
        this.savingShares.set(false);
        this.replaceTrack(updated);
        this.sharingTrack.set(null);
        const count = updated.sharedWith?.length ?? 0;
        this.snackBar.open(
          count ? `« ${updated.title} » est partagée avec ${count} ami(s).` : `« ${updated.title} » n'est plus partagée.`,
          'OK',
          { duration: 4000 },
        );
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Partage impossible', error);
        this.savingShares.set(false);
        this.snackBar.open(error.error?.message ?? 'Impossible de partager cette piste.', 'OK', {
          duration: 4000,
        });
      },
    });
  }

  /** Stops sharing a track with one friend straight from the card. */
  stopShare(track: Track, user: { id: string; name: string }): void {
    this.service.unshare(track.id, user.id).subscribe({
      next: (updated) => {
        console.debug('[TracksPage] Partage stoppé', updated.id, user.id);
        this.replaceTrack(updated);
        this.snackBar.open(`Partage avec ${user.name} stoppé.`, 'OK', { duration: 4000 });
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Arrêt du partage impossible', error);
        this.snackBar.open(error.error?.message ?? 'Impossible de stopper ce partage.', 'OK', {
          duration: 4000,
        });
        this.load();
      },
    });
  }

  download(track: Track): void {
    this.service.download(track.id).subscribe({
      next: (blob) => saveBlob(blob, track.originalName),
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Téléchargement impossible', error);
        this.snackBar.open('Impossible de télécharger ce morceau.', 'OK', { duration: 4000 });
      },
    });
  }

  private replaceTrack(updated: Track): void {
    this.tracks.update((tracks) => tracks.map((t) => (t.id === updated.id ? updated : t)));
  }

  play(track: Track): void {
    this.audioError.set('');
    this.service.audio(track.id).subscribe({
      next: (blob) => {
        console.debug('[TracksPage] Audio chargé', track.id);
        const previousUrl = this.audioUrl();
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        this.audioUrl.set(URL.createObjectURL(blob));
        this.playingTrackId.set(track.id);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Lecture impossible', error);
        this.audioError.set(error.error?.message ?? 'Impossible de lire ce morceau.');
        this.playingTrackId.set(null);
      },
    });
  }

  /** Deletes a track after confirmation; the backend is the real authority on ownership. */
  remove(track: Track): void {
    if (this.deletingId()) return;
    if (!confirm(`Supprimer « ${track.title} » ? Cette action est irréversible.`)) return;

    this.deletingId.set(track.id);
    this.service.delete(track.id).subscribe({
      next: () => {
        console.debug('[TracksPage] Piste supprimée', track.id);
        this.deletingId.set(null);
        this.snackBar.open(`« ${track.title} » a été supprimée.`, 'OK', { duration: 4000 });
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        console.error('[TracksPage] Suppression impossible', error);
        this.deletingId.set(null);
        if (error.status === 404) {
          // Already deleted elsewhere (e.g. another tab): reflect that locally too.
          this.snackBar.open('Cette piste avait déjà été supprimée.', 'OK', { duration: 4000 });
          this.load();
          return;
        }
        this.snackBar.open(
          error.error?.message ?? 'Impossible de supprimer cette piste.',
          'OK',
          { duration: 4000 },
        );
      },
    });
  }

  ngOnDestroy(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }

  formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  formatName(mimeType: string): string {
    return mimeType.split('/').pop()?.toUpperCase() ?? mimeType;
  }
}
