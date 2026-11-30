import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TrackService } from './track.service';

describe('TrackService', () => {
  let service: TrackService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TrackService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('list() sends page and limit as query parameters', () => {
    service.list(2, 10).subscribe();

    const req = httpMock.expectOne((request) => request.url === '/api/tracks');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');

    req.flush({ items: [], page: 2, limit: 10, total: 0, pages: 1 });
  });

  it('delete() sends a DELETE request to /api/tracks/:id', () => {
    service.delete('abc123').subscribe();

    const req = httpMock.expectOne('/api/tracks/abc123');
    expect(req.request.method).toBe('DELETE');

    req.flush(null);
  });

  it('recent() requests the latest public tracks with a limit', () => {
    service.recent(4).subscribe();

    const req = httpMock.expectOne((request) => request.url === '/api/tracks/recent');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('limit')).toBe('4');

    req.flush([]);
  });

  it('search() sends filled criteria only, trimmed', () => {
    service.search({ q: '  blues ', style: '', tag: 'jam', page: 2 }).subscribe();

    const req = httpMock.expectOne((request) => request.url === '/api/tracks/search');
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('tag')).toBe('jam');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.has('style')).toBe(false);

    req.flush({ items: [], page: 2, limit: 5, total: 0, pages: 1 });
  });

  it('upload() sends the metadata as multipart fields', () => {
    const file = new File(['audio'], 'riff.mp3', { type: 'audio/mpeg' });
    service
      .upload(file, 'Riff', { visibility: 'public', style: 'Rock', tags: ['riff', 'drop d'] })
      .subscribe();

    const req = httpMock.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(req.request.method).toBe('POST');
    expect(body.get('audio')).toBe(file);
    expect(body.get('title')).toBe('Riff');
    expect(body.get('visibility')).toBe('public');
    expect(body.get('style')).toBe('Rock');
    expect(body.get('tags')).toBe('riff,drop d');
    expect(body.has('description')).toBe(false);

    req.flush(null);
  });

  it('upload() without metadata only sends the file and the title', () => {
    service.upload(new File(['a'], 'a.mp3'), 'A').subscribe();

    const body = httpMock.expectOne('/api/tracks').request.body as FormData;
    expect([...body.keys()]).toEqual(['audio', 'title']);
  });

  it('update() sends a PATCH with the changed fields', () => {
    service.update('abc123', { visibility: 'public' }).subscribe();

    const req = httpMock.expectOne('/api/tracks/abc123');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'public' });

    req.flush({});
  });

  it('sharedWithMe() reads the shared tracks page', () => {
    service.sharedWithMe(2, 6).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/shared-with-me');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('6');
    req.flush({ items: [], page: 2, limit: 6, total: 0, pages: 1 });
  });

  it('setShares() replaces the list of friends with a PUT', () => {
    service.setShares('t1', ['u1', 'u2']).subscribe();

    const req = httpMock.expectOne('/api/tracks/t1/shares');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ userIds: ['u1', 'u2'] });
    req.flush({});
  });

  it('unshare() stops sharing with one friend', () => {
    service.unshare('t1', 'u2').subscribe();

    const req = httpMock.expectOne('/api/tracks/t1/shares/u2');
    expect(req.request.method).toBe('DELETE');
    req.flush({});
  });

  it('download() asks the audio route for an attachment, as a blob', () => {
    service.download('t1').subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/t1/audio');
    expect(req.request.params.get('download')).toBe('1');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a']));
  });
});
