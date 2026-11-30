import { PublicUser } from './friend.model';
import { Track } from './track.model';

/** "published": a friend made a track public; "shared": a friend shared a track with me. */
export type ActivityType = 'published' | 'shared';

/** One event of the friends activity feed (GET /api/activity). */
export interface ActivityEvent {
  id: string;
  type: ActivityType;
  actor: PublicUser;
  track: Track;
  createdAt: string;
}
