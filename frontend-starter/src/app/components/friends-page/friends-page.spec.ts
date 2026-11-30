import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FriendLists, Friendship, UserSearchResult } from '../../shared/models/friend.model';
import { FriendsPageComponent } from './friends-page';

function link(id: string, name: string, status: Friendship['status']): Friendship {
  return {
    id,
    user: { id: `u-${name}`, name },
    status,
    createdAt: '2026-11-30T10:00:00.000Z',
    acceptedAt: status === 'friend' ? '2026-11-30T11:00:00.000Z' : null,
  };
}

const lists: FriendLists = {
  friends: [link('f1', 'Bob', 'friend')],
  received: [link('r1', 'Chloé', 'received')],
  sent: [link('s1', 'Dan', 'sent')],
};

describe('FriendsPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  function create(initial: FriendLists = lists) {
    const fixture = TestBed.createComponent(FriendsPageComponent);
    httpMock.expectOne('/api/friends').flush(initial);
    fixture.detectChanges();
    return fixture;
  }

  it('shows received invitations, friends and sent invitations', () => {
    const text = create().nativeElement.textContent as string;
    expect(text).toContain('Invitations reçues (1)');
    expect(text).toContain('Chloé');
    expect(text).toContain('Mes amis (1)');
    expect(text).toContain('Bob');
    expect(text).toContain('Invitations envoyées (1)');
    expect(text).toContain('Dan');
  });

  it('search() refuses less than 2 characters without calling the API', () => {
    const fixture = create();
    fixture.componentInstance.query.setValue('a');
    fixture.componentInstance.search();
    expect(fixture.componentInstance.searchError()).toBe('Saisissez au moins 2 caractères.');
  });

  it('search() displays one action per relationship status', () => {
    const fixture = create();
    fixture.componentInstance.query.setValue('mu');
    fixture.componentInstance.search();

    const results: UserSearchResult[] = [
      { id: 'u1', name: 'Nora', status: 'none', requestId: null },
      { id: 'u2', name: 'Omar', status: 'sent', requestId: 'r2' },
      { id: 'u3', name: 'Pia', status: 'received', requestId: 'r3' },
      { id: 'u4', name: 'Quentin', status: 'friend', requestId: 'f4' },
    ];
    httpMock.expectOne((r) => r.url === '/api/users/search').flush(results);
    fixture.detectChanges();

    const rows = [...fixture.nativeElement.querySelectorAll('.card:first-child .people li')].map(
      (row: Element) => row.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows[0]).toContain('Inviter');
    expect(rows[1]).toContain('Invitation envoyée');
    expect(rows[2]).toContain('Accepter');
    expect(rows[3]).toContain('✓ Ami');
  });

  it('invite() posts the invitation then reloads lists and search results', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    component.query.setValue('nora');
    component.search();
    httpMock
      .expectOne((r) => r.url === '/api/users/search')
      .flush([{ id: 'u1', name: 'Nora', status: 'none', requestId: null }]);

    component.invite({ id: 'u1', name: 'Nora', status: 'none', requestId: null });
    expect(component.busyId()).toBe('u1');

    const req = httpMock.expectOne('/api/friends/requests');
    expect(req.request.body).toEqual({ userId: 'u1' });
    req.flush(link('r9', 'Nora', 'sent'));

    expect(component.busyId()).toBeNull();
    httpMock.expectOne('/api/friends').flush(lists);
    const refreshed = httpMock.expectOne((r) => r.url === '/api/users/search');
    expect(refreshed.request.params.get('q')).toBe('nora');
    refreshed.flush([{ id: 'u1', name: 'Nora', status: 'sent', requestId: 'r9' }]);
    expect(component.results()?.[0].status).toBe('sent');
  });

  it('accept() accepts the invitation and reloads the lists', () => {
    const component = create().componentInstance;
    component.accept('r1', 'Chloé');

    const req = httpMock.expectOne('/api/friends/requests/r1/accept');
    expect(req.request.method).toBe('POST');
    req.flush(link('r1', 'Chloé', 'friend'));

    httpMock.expectOne('/api/friends').flush({ ...lists, received: [] });
    expect(component.lists().received).toHaveLength(0);
  });

  it('decline() deletes the invitation', () => {
    const component = create().componentInstance;
    component.decline('r1', 'Chloé');

    expect(httpMock.expectOne('/api/friends/requests/r1').request.method).toBe('DELETE');
  });

  it('remove() asks for confirmation and does nothing if cancelled', () => {
    const component = create().componentInstance;
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    component.remove('u-Bob', 'Bob');
    httpMock.expectNone('/api/friends/u-Bob');
  });

  it('remove() deletes the friendship once confirmed', () => {
    const component = create().componentInstance;
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    component.remove('u-Bob', 'Bob');
    const req = httpMock.expectOne('/api/friends/u-Bob');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    httpMock.expectOne('/api/friends').flush({ ...lists, friends: [] });
    expect(component.lists().friends).toHaveLength(0);
  });

  it('an API error is shown and the lists are reloaded', () => {
    const component = create().componentInstance;
    component.invite({ id: 'u1', name: 'Nora', status: 'none', requestId: null });
    httpMock
      .expectOne('/api/friends/requests')
      .flush({ message: 'Invitation déjà envoyée' }, { status: 409, statusText: 'Conflict' });

    expect(component.busyId()).toBeNull();
    httpMock.expectOne('/api/friends').flush(lists);
  });
});
