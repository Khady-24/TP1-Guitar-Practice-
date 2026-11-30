import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ActivityEvent } from '../../shared/models/activity.model';
import { Track } from '../../shared/models/track.model';
import { ActivityPageComponent } from './activity-page';

function track(title: string): Track {
  return {
    id: `t-${title}`,
    ownerId: 'u1',
    title,
    originalName: `${title}.mp3`,
    mimeType: 'audio/mpeg',
    size: 1000,
    createdAt: '2026-11-30T10:00:00.000Z',
    visibility: 'public',
    style: 'Blues',
    tags: [],
    description: '',
  };
}

const events: ActivityEvent[] = [
  {
    id: 'e1',
    type: 'shared',
    actor: { id: 'u-vera', name: 'Vera' },
    track: track('Pour toi'),
    createdAt: '2026-11-30T12:00:00.000Z',
  },
  {
    id: 'e2',
    type: 'published',
    actor: { id: 'u-ugo', name: 'Ugo' },
    track: track('Nouveau riff'),
    createdAt: '2026-11-30T11:00:00.000Z',
  },
];

describe('ActivityPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('describes each event: shared with me or published', () => {
    const fixture = TestBed.createComponent(ActivityPageComponent);
    httpMock.expectOne((r) => r.url === '/api/activity').flush(events);
    fixture.detectChanges();

    const rows = [...fixture.nativeElement.querySelectorAll('.feed li')].map((row: Element) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows[0]).toContain('Vera a partagé « Pour toi » avec vous');
    expect(rows[1]).toContain('Ugo a publié « Nouveau riff »');
  });

  it('shows an empty state with a link to find friends', () => {
    const fixture = TestBed.createComponent(ActivityPageComponent);
    httpMock.expectOne((r) => r.url === '/api/activity').flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Rien de neuf pour l');
    expect(fixture.nativeElement.querySelector('a[href="/friends"]')).not.toBeNull();
  });

  it('shows the API message when the feed cannot load', () => {
    const fixture = TestBed.createComponent(ActivityPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/activity')
      .flush({ message: 'Jeton invalide ou expiré' }, { status: 401, statusText: 'Unauthorized' });

    expect(fixture.componentInstance.error()).toBe('Jeton invalide ou expiré');
  });
});
