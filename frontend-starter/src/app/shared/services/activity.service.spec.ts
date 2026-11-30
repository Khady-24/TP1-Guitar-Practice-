import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ActivityService } from './activity.service';
import { readTokenSubject } from './auth.service';

describe('ActivityService', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('feed() reads /api/activity with a limit', () => {
    TestBed.inject(ActivityService).feed(10).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/activity');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('limit')).toBe('10');
    req.flush([]);
  });
});

describe('readTokenSubject', () => {
  /** Builds an unsigned JWT-like string carrying the given payload. */
  function fakeToken(payload: object): string {
    const encoded = btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `header.${encoded}.signature`;
  }

  it('reads the user id from the token payload', () => {
    expect(readTokenSubject(fakeToken({ sub: 'user-42', email: 'a@b.c' }))).toBe('user-42');
  });

  it('returns null for a missing or malformed token', () => {
    expect(readTokenSubject(null)).toBeNull();
    expect(readTokenSubject('not-a-jwt')).toBeNull();
    expect(readTokenSubject(fakeToken({ email: 'no-sub' }))).toBeNull();
  });
});
