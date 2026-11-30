import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FriendService } from './friend.service';

describe('FriendService', () => {
  let service: FriendService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FriendService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists() reads /api/friends', () => {
    service.lists().subscribe();
    const req = httpMock.expectOne('/api/friends');
    expect(req.request.method).toBe('GET');
    req.flush({ friends: [], received: [], sent: [] });
  });

  it('searchUsers() sends the trimmed query', () => {
    service.searchUsers('  alice ').subscribe();
    const req = httpMock.expectOne((r) => r.url === '/api/users/search');
    expect(req.request.params.get('q')).toBe('alice');
    req.flush([]);
  });

  it('invite() posts the user id', () => {
    service.invite('u2').subscribe();
    const req = httpMock.expectOne('/api/friends/requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'u2' });
    req.flush({});
  });

  it('accept() posts to the accept route of the invitation', () => {
    service.accept('r1').subscribe();
    const req = httpMock.expectOne('/api/friends/requests/r1/accept');
    expect(req.request.method).toBe('POST');
    req.flush({});
  });

  it('cancel() deletes the invitation', () => {
    service.cancel('r1').subscribe();
    const req = httpMock.expectOne('/api/friends/requests/r1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('remove() deletes the friendship with that user', () => {
    service.remove('u2').subscribe();
    const req = httpMock.expectOne('/api/friends/u2');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
