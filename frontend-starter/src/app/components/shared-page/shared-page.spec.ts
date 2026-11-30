import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { SharedPageComponent } from './shared-page';

const track: Track = {
  id: 't1',
  ownerId: 'u-bob',
  owner: { id: 'u-bob', name: 'Bob' },
  title: 'Jam du mardi',
  originalName: 'jam.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  createdAt: '2026-11-30T10:00:00.000Z',
  visibility: 'private',
  style: 'Funk',
  tags: ['jam'],
  description: '',
};

describe('SharedPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists the tracks shared with me and who shared them', () => {
    const fixture = TestBed.createComponent(SharedPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/tracks/shared-with-me')
      .flush({ items: [track], page: 1, limit: 6, total: 1, pages: 1 });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('1 piste(s) partagée(s)');
    expect(text).toContain('Jam du mardi');
    expect(text).toContain('de Bob');
  });

  it('shows an empty state when nothing is shared', () => {
    const fixture = TestBed.createComponent(SharedPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/tracks/shared-with-me')
      .flush({ items: [], page: 1, limit: 6, total: 0, pages: 1 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aucun ami ne vous a encore partagé de piste.');
  });

  it('load(page) requests that page', () => {
    const fixture = TestBed.createComponent(SharedPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/tracks/shared-with-me')
      .flush({ items: [track], page: 1, limit: 6, total: 7, pages: 2 });

    fixture.componentInstance.load(2);
    const req = httpMock.expectOne((r) => r.url === '/api/tracks/shared-with-me');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({ items: [], page: 2, limit: 6, total: 7, pages: 2 });
    expect(fixture.componentInstance.page()).toBe(2);
  });

  it('download asks the API for an attachment', () => {
    const fixture = TestBed.createComponent(SharedPageComponent);
    httpMock
      .expectOne((r) => r.url === '/api/tracks/shared-with-me')
      .flush({ items: [track], page: 1, limit: 6, total: 1, pages: 1 });

    fixture.componentInstance.player.download(track);
    const req = httpMock.expectOne((r) => r.url === '/api/tracks/t1/audio');
    expect(req.request.params.get('download')).toBe('1');
  });
});
