import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { RenewLicense } from './renew-license';
import { RenewableLicence, RenewalProgress } from './renew-licenses.service';
import { ensureWebStorage, isDeclaredRoute } from '../../testing/portal-test-utils';

const MINE = '/api/api/licence-renewal/mine';

function licence(over: Partial<RenewableLicence> = {}): RenewableLicence {
  return {
    licenceApplicationID: 501,
    applicationNumber: 'N2501',
    licenceNumber: 'GBA/TL/501',
    tradeName: 'Corner Bakery',
    applicantName: 'Owner',
    address: '12, Main Road, 560001',
    validFrom: '2025-04-01T00:00:00',
    validUpto: '2027-03-31T00:00:00',
    validity: 'DueForRenewal',
    canRenew: true,
    cannotRenewReason: null,
    minimumYears: 1,
    renewalFrom: '2027-04-01T00:00:00',
    renewal: null,
    ...over,
  };
}

function progress(over: Partial<RenewalProgress> = {}): RenewalProgress {
  return {
    renewalId: 1,
    draftLicenceApplicationID: 9001,
    stage: 'Draft',
    years: 1,
    renewalFrom: '2027-04-01T00:00:00',
    renewalTo: '2028-03-31T00:00:00',
    startedOn: '2026-11-30T10:00:00',
    paidOn: null,
    amountPaid: null,
    provisionalValidUntil: null,
    finalLicenceApplicationID: null,
    finalApplicationNumber: null,
    finalStatusName: null,
    ...over,
  };
}

describe('RenewLicense', () => {
  let component: RenewLicense;
  let fixture: ComponentFixture<RenewLicense>;
  let http: HttpTestingController;

  beforeEach(async () => {
    ensureWebStorage();
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [RenewLicense],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RenewLicense);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  async function render() {
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const button = (label: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes(label));

  it('lists only the licences the API returns for the signed-in trader (no sample data)', async () => {
    http.expectOne(MINE).flush({ renewalEnabled: true, today: '2026-11-30', licences: [licence()] });
    await render();
    expect(text()).toContain('Corner Bakery');
    expect(text()).toContain('Renewal due');
    expect(text()).toContain('31 Mar 2027');
    expect(text()).not.toContain('TL-GBA-2021-4587');
    expect(text()).not.toContain('Ravi Bakery');
  });

  it('starts a renewal for the chosen years and opens the pre-filled form', async () => {
    http.expectOne(MINE).flush({ renewalEnabled: true, today: '2026-11-30', licences: [licence({ minimumYears: 2, validity: 'Expired' })] });
    await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(component.years[501]).toBe(2); // defaults to the minimum the licence needs
    button('Renew now')!.click();

    const req = http.expectOne('/api/api/licence-renewal/start');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ licenceApplicationId: 501, years: 2 });
    req.flush({ draftLicenceApplicationID: 9001, resumed: false, years: 2 });

    expect(localStorage.getItem('draftLicenceApplicationId')).toBe('9001');
    expect(navigate).toHaveBeenCalledWith(['/trader/new-licenses']);
  });

  it('shows the renewal status inside the licence card (no separate status page)', async () => {
    http.expectOne(MINE).flush({
      renewalEnabled: true, today: '2026-11-30',
      licences: [licence({
        canRenew: false,
        renewal: progress({
          stage: 'Provisional', paidOn: '2026-11-01T00:00:00', amountPaid: 2200,
          provisionalValidUntil: '2027-01-30T00:00:00', finalApplicationNumber: 'N2611', finalLicenceApplicationID: 777,
        }),
      })],
    });
    await render();
    const el: HTMLElement = fixture.nativeElement;
    expect(text()).toContain('Renewal Status');
    expect(text()).toContain('Provisional licence valid until 30 Jan 2027');
    const steps = Array.from(el.querySelectorAll('.status-steps li')).map((li) => li.className);
    expect(steps).toEqual(['done', 'done', 'current', 'pending', 'pending']);
    expect(button('Renew now')).toBeUndefined();
    expect(button('Track renewal')).toBeDefined();
  });

  it('continues or cancels an unpaid renewal with real API calls', async () => {
    http.expectOne(MINE).flush({ renewalEnabled: true, today: '2026-11-30', licences: [licence({ canRenew: false, renewal: progress() })] });
    await render();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    button('Cancel renewal')!.click();
    const del = http.expectOne('/api/api/licence-application/draft/9001');
    expect(del.request.method).toBe('DELETE');
    del.flush({ deleted: true });
    http.expectOne(MINE).flush({ renewalEnabled: true, today: '2026-11-30', licences: [] });
  });

  it('explains when online renewal is not enabled', async () => {
    http.expectOne(MINE).flush({ renewalEnabled: false, today: '2026-11-30', licences: [licence({ canRenew: false, cannotRenewReason: 'x' })] });
    await render();
    expect(text()).toContain('Online renewal is not enabled yet');
  });

  it('shows a retry message when loading fails', async () => {
    http.expectOne(MINE).flush('boom', { status: 500, statusText: 'Server Error' });
    await render();
    expect(text()).toContain('could not be loaded');
  });

  it('only links to declared routes', async () => {
    http.expectOne(MINE).flush({ renewalEnabled: true, today: '2026-11-30', licences: [] });
    await render();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a[href]'));
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(isDeclaredRoute(a.getAttribute('href')!)).toBe(true);
    }
  });
});
