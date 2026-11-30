import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { TracksPageComponent } from './tracks-page';

const privateTrack: Track = {
  id: 't1',
  ownerId: 'u1',
  title: 'Blues in A',
  originalName: 'blues.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  createdAt: '2026-11-30T10:00:00.000Z',
  visibility: 'private',
  style: 'Blues',
  tags: ['jam'],
  description: '',
};

describe('TracksPageComponent (visibilité et métadonnées)', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createWithTracks(tracks: Track[]) {
    const fixture = TestBed.createComponent(TracksPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/tracks')
      .flush({ items: tracks, page: 1, limit: 5, total: tracks.length, pages: 1 });
    fixture.detectChanges();
    return fixture;
  }

  it('shows a private badge for a private track', () => {
    const fixture = createWithTracks([privateTrack]);
    expect(fixture.nativeElement.textContent).toContain('🔒 Privée');
  });

  it('toggleVisibility() publishes a private track and updates it in the list', () => {
    const fixture = createWithTracks([privateTrack]);
    const component = fixture.componentInstance;

    component.toggleVisibility(privateTrack);
    expect(component.updatingId()).toBe('t1');

    const req = httpMock.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'public' });
    req.flush({ ...privateTrack, visibility: 'public' });

    fixture.detectChanges();
    expect(component.updatingId()).toBeNull();
    expect(component.tracks()[0].visibility).toBe('public');
    expect(fixture.nativeElement.textContent).toContain('🌍 Publique');
  });

  it('toggleVisibility() keeps the track unchanged when the API refuses', () => {
    const fixture = createWithTracks([privateTrack]);
    const component = fixture.componentInstance;

    component.toggleVisibility(privateTrack);
    httpMock
      .expectOne('/api/tracks/t1')
      .flush({ message: 'Piste inconnue' }, { status: 404, statusText: 'Not Found' });

    expect(component.updatingId()).toBeNull();
    expect(component.tracks()[0].visibility).toBe('private');
  });

  it('each tag links to its family on the discover page', () => {
    const fixture = createWithTracks([privateTrack]);
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a.tag');

    expect(link.textContent?.trim()).toBe('#jam');
    expect(link.getAttribute('href')).toBe('/discover?tag=jam');
  });

  it('choosing "Autre" reveals a field and uploads the style typed in it', () => {
    const fixture = createWithTracks([]);
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).not.toContain('Précisez le style');

    component.meta.controls.style.setValue('Autre');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Précisez le style');

    component.meta.controls.otherStyle.setValue('Bossa nova');
    component.file = new File(['a'], 'bossa.mp3', { type: 'audio/mpeg' });
    component.upload();

    const body = httpMock.expectOne((r) => r.method === 'POST').request.body as FormData;
    expect(body.get('style')).toBe('Bossa nova');
    expect(body.has('otherStyle')).toBe(false);
  });

  describe('partage avec des amis', () => {
    const friendLists = {
      friends: [
        { id: 'f1', user: { id: 'u-bob', name: 'Bob' }, status: 'friend', createdAt: '', acceptedAt: '' },
        { id: 'f2', user: { id: 'u-eve', name: 'Eve' }, status: 'friend', createdAt: '', acceptedAt: '' },
      ],
      received: [],
      sent: [],
    };
    const sharedTrack: Track = { ...privateTrack, sharedWith: [{ id: 'u-bob', name: 'Bob' }] };

    it('shows who receives a track', () => {
      const fixture = createWithTracks([sharedTrack]);
      const chips = fixture.nativeElement.querySelector('.shared-with').textContent;
      expect(chips).toContain('Partagée avec');
      expect(chips).toContain('Bob');
    });

    it('openShare() lists my friends and ticks those already receiving the track', () => {
      const fixture = createWithTracks([sharedTrack]);
      const component = fixture.componentInstance;

      component.openShare(sharedTrack);
      httpMock.expectOne('/api/friends').flush(friendLists);
      fixture.detectChanges();

      const boxes: HTMLInputElement[] = [...fixture.nativeElement.querySelectorAll('.friend-choices input')];
      expect(boxes.map((box) => box.checked)).toEqual([true, false]);
      expect(component.selectedFriendIds()).toEqual(['u-bob']);
    });

    it('saveShares() sends the ticked friends and updates the card', () => {
      const fixture = createWithTracks([sharedTrack]);
      const component = fixture.componentInstance;
      component.openShare(sharedTrack);
      httpMock.expectOne('/api/friends').flush(friendLists);

      component.toggleFriend('u-bob');
      component.toggleFriend('u-eve');
      component.saveShares();

      const req = httpMock.expectOne('/api/tracks/t1/shares');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ userIds: ['u-eve'] });
      req.flush({ ...privateTrack, sharedWith: [{ id: 'u-eve', name: 'Eve' }] });

      expect(component.sharingTrack()).toBeNull();
      expect(component.tracks()[0].sharedWith).toEqual([{ id: 'u-eve', name: 'Eve' }]);
    });

    it('stopShare() stops sharing with one friend from the card', () => {
      const fixture = createWithTracks([sharedTrack]);
      const component = fixture.componentInstance;

      (fixture.nativeElement.querySelector('.share-chip button') as HTMLButtonElement).click();

      const req = httpMock.expectOne('/api/tracks/t1/shares/u-bob');
      expect(req.request.method).toBe('DELETE');
      req.flush({ ...privateTrack, sharedWith: [] });
      expect(component.tracks()[0].sharedWith).toEqual([]);
    });
  });
});
