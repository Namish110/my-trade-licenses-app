import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { SystemSettings } from './system-settings';
import { ensureWebStorage } from '../../testing/portal-test-utils';

describe('SystemSettings', () => {
  let component: SystemSettings;
  let fixture: ComponentFixture<SystemSettings>;

  beforeEach(async () => {
    ensureWebStorage();
    await TestBed.configureTestingModule({
      imports: [SystemSettings],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SystemSettings);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads and saves the validity setting through the API', () => {
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/api/admin/licence-validity').flush({ years: 1 });
    component.validityYears = 2;
    component.saveValidity();
    const request = http.expectOne('/api/api/admin/licence-validity');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ years: 2 });
    request.flush({ years: 2 });
    expect(component.validityMessage).toContain('saved');
  });
  it('does not offer a Save that only writes to the browser (no settings API exists)', () => {
    const el: HTMLElement = fixture.nativeElement;
    const buttons = Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(buttons).not.toContain('Save Settings');
    expect(el.querySelector('.alert-warning')?.textContent).toContain('Not available yet');
    expect((el.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
  });
});
