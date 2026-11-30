import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivityEvent } from '../models/activity.model';

/** Reads the friends activity feed. */
@Injectable({ providedIn: 'root' })
export class ActivityService {
  private readonly http = inject(HttpClient);

  feed(limit = 20) {
    return this.http.get<ActivityEvent[]>('/api/activity', { params: { limit } });
  }
}
