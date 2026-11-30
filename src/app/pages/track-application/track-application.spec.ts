import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeToken } from '../../testing/portal-test-utils';

import { TrackApplication } from './track-application';

// Node >= 25 ships an experimental global `localStorage` that is undefined unless
// --localstorage-file is passed, shadowing jsdom's Storage; give the test an in-memory one.
function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    removeItem: (k: string) => { data.delete(k); },
    setItem: (k: string, v: string) => { data.set(k, String(v)); },
  };
}

describe('TrackApplication', () => {
  let component: TrackApplication;
  let fixture: ComponentFixture<TrackApplication>;

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrackApplication],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrackApplication);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('asks a visitor without a session to sign in instead of showing an empty search', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(component.requiresSignIn).toBe(true);
    expect(el.textContent).toContain('Sign in to track your applications');
    expect(el.querySelector('.search-box')).toBeNull();
    const signIn = Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.includes('Sign In with OTP'))!;
    expect(signIn.getAttribute('href')).toBe('/login?mode=user&returnUrl=%2Ftrader%2Ftrack-application');
  });

  describe('signed in', () => {
    function create(role: string, sub = 7) {
      localStorage.setItem('access_token', fakeToken(role, sub));
      fixture = TestBed.createComponent(TrackApplication);
      component = fixture.componentInstance;
      fixture.detectChanges();
      return TestBed.inject(HttpTestingController);
    }

    it("lists only the trader's own applications: the owner comes from the token, never from an id in the URL", () => {
      const http = create('trader', 7);
      const req = http.expectOne((r) => r.url === '/api/api/licence-application/mine');
      expect(req.request.params.get('pageNumber')).toBe('1');
      http.expectNone((r) => r.url.includes('/by-login/'));
      req.flush({ totalRecords: 1, pageNumber: 1, pageSize: 10, data: [
        { licenceApplicationID: 31, applicationNumber: 'N31', tradeLicenceID: 3, applicantName: 'Me', tradeName: 'My Shop',
          applicationSubmitDate: '2026-10-14', licenceApplicationStatusName: 'APPLIED', currentStatusDescription: '' },
      ] });
      // a single application opens directly with its processing history
      http.expectOne('/api/api/master/licence-process/application/31/timeline').flush([]);
      expect(component.applications.map((a) => a.licenceApplicationID)).toEqual([31]);
      expect(component.selectedApplication?.licenceApplicationID).toBe(31);
    });

    it('searches on the server', () => {
      vi.useFakeTimers();
      const http = create('trader', 7);
      http.expectOne((r) => r.url === '/api/api/licence-application/mine').flush({ totalRecords: 0, pageNumber: 1, pageSize: 10, data: [] });
      component.applicationId = 'N25';
      component.onSearch();
      vi.advanceTimersByTime(400);
      vi.useRealTimers();
      const req = http.expectOne((r) => r.url === '/api/api/licence-application/mine');
      expect(req.request.params.get('search')).toBe('N25');
      req.flush({ totalRecords: 0, pageNumber: 1, pageSize: 10, data: [] });
      expect(component.searchResult).toBe('not_found');
    });

    it('does not load any application list for an officer session', () => {
      const http = create('healthsupervisor', 9);
      expect(component.requiresSignIn).toBe(true);
      http.expectNone(() => true);
    });
  });
});
