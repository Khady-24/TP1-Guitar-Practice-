export type Visibility = 'private' | 'public';

/** Editable musical metadata of a track (upload form and PATCH body). */
export interface TrackMeta {
  visibility: Visibility;
  style: string;
  /** Free keywords chosen by the owner to group tracks into "families". */
  tags: string[];
  description: string;
}

/** Audio track metadata returned by the API. */
export interface Track extends TrackMeta {
  id: string;
  ownerId: string;
  /** Only present on lists that mix several users (recent, search, shared). */
  owner?: { id: string; name: string };
  /** Friends receiving this track; only sent to its owner (my library). */
  sharedWith?: { id: string; name: string }[];
  title: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

/** Search criteria sent to GET /api/tracks/search. */
export interface TrackSearch {
  q?: string;
  style?: string;
  /** Exact tag: returns every accessible track of that family. */
  tag?: string;
  page?: number;
  limit?: number;
}
