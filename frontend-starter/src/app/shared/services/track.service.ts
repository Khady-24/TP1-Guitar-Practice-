import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { Page } from '../models/page.model';
import { Track, TrackMeta, TrackSearch } from '../models/track.model';

/** Encapsulates all HTTP operations for backing tracks. */
@Injectable({ providedIn: 'root' })
export class TrackService {
  private readonly http = inject(HttpClient);

  list(page = 1, limit = 5) {
    return this.http.get<Page<Track>>('/api/tracks', {
      params: { page, limit },
    });
  }

  /** Latest public tracks from every user. */
  recent(limit = 8) {
    return this.http.get<Track[]>('/api/tracks/recent', { params: { limit } });
  }

  /** Searches accessible tracks; empty criteria are not sent. */
  search(criteria: TrackSearch) {
    const params: Record<string, string | number> = {};
    for (const [name, value] of Object.entries(criteria)) {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        params[name] = typeof value === 'string' ? value.trim() : value;
      }
    }
    return this.http.get<Page<Track>>('/api/tracks/search', { params });
  }

  /** Uploads a track and reports progress events (used to show a percentage). */
  upload(file: File, title: string, meta: Partial<TrackMeta> = {}) {
    const body = new FormData();
    body.append('audio', file);
    body.append('title', title);
    if (meta.visibility) body.append('visibility', meta.visibility);
    if (meta.style) body.append('style', meta.style);
    // Multipart only carries strings: tags travel as "blues, shuffle".
    if (meta.tags?.length) body.append('tags', meta.tags.join(','));
    if (meta.description) body.append('description', meta.description);
    return this.http.post<Track>('/api/tracks', body, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /** Partially updates the title, visibility or metadata of one of my tracks. */
  update(id: string, changes: Partial<TrackMeta & { title: string }>) {
    return this.http.patch<Track>(`/api/tracks/${id}`, changes);
  }

  /** Tracks my friends shared with me. */
  sharedWithMe(page = 1, limit = 6) {
    return this.http.get<Page<Track>>('/api/tracks/shared-with-me', { params: { page, limit } });
  }

  /** Replaces the list of friends receiving one of my tracks (empty list = stop all). */
  setShares(id: string, userIds: string[]) {
    return this.http.put<Track>(`/api/tracks/${id}/shares`, { userIds });
  }

  /** Stops sharing one of my tracks with one friend. */
  unshare(id: string, userId: string) {
    return this.http.delete<Track>(`/api/tracks/${id}/shares/${userId}`);
  }

  audio(id: string) {
    return this.http.get(`/api/tracks/${id}/audio`, {
      responseType: 'blob',
    });
  }

  /** Same file as audio(), sent by the API as an attachment. */
  download(id: string) {
    return this.http.get(`/api/tracks/${id}/audio`, {
      params: { download: 1 },
      responseType: 'blob',
    });
  }

  delete(id: string) {
    return this.http.delete<void>(`/api/tracks/${id}`);
  }
}

export type UploadEvent = HttpEvent<Track>;
