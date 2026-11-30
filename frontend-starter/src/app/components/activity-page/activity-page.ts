import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivityEvent } from '../../shared/models/activity.model';
import { ActivityService } from '../../shared/services/activity.service';
import { TrackService } from '../../shared/services/track.service';
import { TrackPlayer } from '../../shared/track-player';

/** Friends activity feed: tracks they published or shared with me. */
@Component({
  imports: [DatePipe, RouterLink],
  templateUrl: './activity-page.html',
  styleUrl: './activity-page.css',
})
export class ActivityPageComponent implements OnDestroy {
  private readonly service = inject(ActivityService);
  readonly player = new TrackPlayer(inject(TrackService));

  readonly events = signal<ActivityEvent[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.feed().subscribe({
      next: (events) => {
        console.debug('[ActivityPage] Événements chargés', events.length);
        this.events.set(events);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('[ActivityPage] Chargement impossible', error);
        this.error.set(error.error?.message ?? "Impossible de charger l'activité.");
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.player.revoke();
  }
}
