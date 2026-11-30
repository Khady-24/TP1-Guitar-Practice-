/** Relationship between the current user and someone else. */
export type FriendStatus = 'none' | 'sent' | 'received' | 'friend';

/** Public identity of another user (the email is never exposed). */
export interface PublicUser {
  id: string;
  name: string;
}

/** A friendship or a pending invitation, seen from the current user. */
export interface Friendship {
  /** Friendship id, used to accept, decline or cancel an invitation. */
  id: string;
  user: PublicUser;
  status: FriendStatus;
  createdAt: string;
  acceptedAt: string | null;
}

/** Everything displayed on the friends page, returned by GET /api/friends. */
export interface FriendLists {
  friends: Friendship[];
  received: Friendship[];
  sent: Friendship[];
}

/** User search result with the current relationship. */
export interface UserSearchResult extends PublicUser {
  status: FriendStatus;
  /** Pending invitation id when status is 'sent' or 'received'. */
  requestId: string | null;
}
