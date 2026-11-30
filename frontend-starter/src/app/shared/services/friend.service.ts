import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FriendLists, Friendship, UserSearchResult } from '../models/friend.model';

/** Encapsulates all HTTP operations for friends and invitations. */
@Injectable({ providedIn: 'root' })
export class FriendService {
  private readonly http = inject(HttpClient);

  /** My friends plus received and sent invitations. */
  lists() {
    return this.http.get<FriendLists>('/api/friends');
  }

  /** Finds users by name fragment or exact email (at least 2 characters). */
  searchUsers(q: string) {
    return this.http.get<UserSearchResult[]>('/api/users/search', { params: { q: q.trim() } });
  }

  /** Sends an invitation; accepts it directly if that user had already invited me. */
  invite(userId: string) {
    return this.http.post<Friendship>('/api/friends/requests', { userId });
  }

  accept(requestId: string) {
    return this.http.post<Friendship>(`/api/friends/requests/${requestId}/accept`, {});
  }

  /** Declines a received invitation or cancels a sent one. */
  cancel(requestId: string) {
    return this.http.delete<void>(`/api/friends/requests/${requestId}`);
  }

  /** Removes a friend for both users. */
  remove(userId: string) {
    return this.http.delete<void>(`/api/friends/${userId}`);
  }
}
