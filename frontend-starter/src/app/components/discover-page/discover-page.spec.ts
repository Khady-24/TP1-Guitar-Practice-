import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { AuthService } from '../../shared/services/auth.service';
import { DiscoverPageComponent } from './discover-page';

function track(overrides: Partial<Track>): Track {
  return {
    id: '1',
    ownerId: 'u1',
    owner: { id: 'u1', name: 'Alice' },
    title: 'Blues in A',
    originalName: 'blues.mp3',
    mimeType: 'audio/mpeg',
    size: 1000,
    createdAt: '2026-11-30T10:00:00.000Z',
    visibility: 'public',
    style: 'Blues',
    tags: ['shuffle'],
    description: '',
    ...overrides,
  };
}

const emptyPage = { items: [], page: 1, limit: 6, total: 0, pages: 1 };

describe('DiscoverPageComponent', () => {
  let httpMock: HttpTestingController;
  // The URL query string is simulated so each test controls the "?tag=" value.
  let queryParams: BehaviorSubject<ParamMap>;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams } },
        { provide: Router, useValue: { navigate } },
        // The logged-in user is "me": lets the badges tell my tracks apart.
        { provide: AuthService, useValue: { userId: signal('me') } },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function create() {
    const fixture = TestBed.createComponent(DiscoverPageComponent);
    httpMock.expectOne((r) => r.url === '/api/tracks/recent').flush([]);
    return fixture;
  }

  it('loads recent public tracks and an initial search on creation', () => {
    const fixture = TestBed.createComponent(DiscoverPageComponent);

    httpMock.expectOne((r) => r.url === '/api/tracks/recent').flush([track({})]);
    const search = httpMock.expectOne((r) => r.url === '/api/tracks/search');
    expect(search.request.params.has('q')).toBe(false);
    expect(search.request.params.has('tag')).toBe(false);
    search.flush({ ...emptyPage, items: [track({ id: '2', title: 'Funk in E' })], total: 1 });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Blues in A');
    expect(text).toContain('par Alice');
    expect(text).toContain('Funk in E');
    expect(text).toContain('1 piste(s) trouvée(s)');
  });

  it('search() sends the criteria typed by the user and starts at page 1', () => {
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/tracks/search').flush(emptyPage);

    const component = fixture.componentInstance;
    component.criteria.setValue({ q: 'blues', style: 'Blues' });
    component.search();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/search');
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('style')).toBe('Blues');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(emptyPage);
    expect(component.total()).toBe(0);
  });

  it('a tag in the URL filters the search on that family and is displayed', () => {
    queryParams.next(convertToParamMap({ tag: 'jam' }));
    const fixture = create();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/search');
    expect(req.request.params.get('tag')).toBe('jam');
    req.flush(emptyPage);

    fixture.detectChanges();
    expect(fixture.componentInstance.activeTag()).toBe('jam');
    expect(fixture.nativeElement.querySelector('.active-tag').textContent).toContain('#jam');
  });

  it('a new tag in the URL runs a new search', () => {
    create();
    httpMock.expectOne((r) => r.url === '/api/tracks/search').flush(emptyPage);

    queryParams.next(convertToParamMap({ tag: 'warmup' }));
    const req = httpMock.expectOne((r) => r.url === '/api/tracks/search');
    expect(req.request.params.get('tag')).toBe('warmup');
    req.flush(emptyPage);
  });

  it('clicking a tag puts it in the URL', () => {
    const fixture = create();
    httpMock
      .expectOne((r) => r.url === '/api/tracks/search')
      .flush({ ...emptyPage, items: [track({ tags: ['shuffle'] })], total: 1 });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.tag') as HTMLButtonElement).click();

    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tag: 'shuffle' } }));
  });

  it('shows the API message when the search fails', () => {
    const fixture = create();
    httpMock
      .expectOne((r) => r.url === '/api/tracks/search')
      .flush({ message: 'Jeton invalide ou expiré' }, { status: 401, statusText: 'Unauthorized' });

    expect(fixture.componentInstance.searchError()).toBe('Jeton invalide ou expiré');
    expect(fixture.componentInstance.searching()).toBe(false);
  });

  it('clear() resets the criteria and searches again when no tag is selected', () => {
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/tracks/search').flush(emptyPage);

    const component = fixture.componentInstance;
    component.criteria.setValue({ q: 'jazz', style: 'Jazz' });
    component.clear();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/search');
    expect(req.request.params.has('q')).toBe(false);
    expect(req.request.params.has('style')).toBe(false);
    req.flush(emptyPage);
  });

  it('clear() removes the tag from the URL when one is selected', () => {
    queryParams.next(convertToParamMap({ tag: 'jam' }));
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/tracks/search').flush(emptyPage);

    fixture.componentInstance.clear();

    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: {} }));
  });

  it('badges tell public, my private and shared-with-me tracks apart', () => {
    const fixture = create();
    httpMock.expectOne((r) => r.url === '/api/tracks/search').flush({
      ...emptyPage,
      total: 3,
      items: [
        track({ id: 'a', visibility: 'public' }),
        track({ id: 'b', visibility: 'private', ownerId: 'me' }),
        track({ id: 'c', visibility: 'private', ownerId: 'u-bob' }),
      ],
    });
    fixture.detectChanges();

    const badges = [...fixture.nativeElement.querySelectorAll('.result .badge')].map((b: Element) =>
      b.textContent?.trim(),
    );
    expect(badges).toEqual(['🌍 Publique', '🔒 Privée (la vôtre)', '🤝 Partagée avec vous']);
  });
});
