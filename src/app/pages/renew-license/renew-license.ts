import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { NotificationService } from '../../shared/components/notification/notification.service';
import {
  RenewableLicence,
  RenewalStep,
  RenewLicensesService,
  renewalStageLabel,
  renewalSteps,
} from './renew-licenses.service';

/**
 * Renew License: the trader's approved licences, their validity, and - for each - the renewal
 * status (this page replaces the separate Renewal Status page) with the action that comes next.
 */
@Component({
  selector: 'app-renew-license',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './renew-license.html',
  styleUrl: './renew-license.css',
})
export class RenewLicense implements OnInit {
  private readonly service = inject(RenewLicensesService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  loadError = '';
  validityYears: number | null = null;
  renewalEnabled = true;
  licences: RenewableLicence[] = [];

  /** Years chosen per licence (defaults to the minimum the licence needs). */
  years: Record<number, number> = {};
  /** Licence / draft id an action is running for (disables its buttons). */
  busyId: number | null = null;

  readonly stageLabel = renewalStageLabel;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.service
      .getMyLicences()
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: (res) => {
          this.validityYears = res?.validityYears ?? null;
          this.renewalEnabled = !!res?.renewalEnabled;
          this.licences = res?.licences ?? [];
          for (const l of this.licences) {
            this.years[l.licenceApplicationID] ??= Math.max(1, l.minimumYears || 1);
          }
        },
        error: () => {
          this.loadError = 'Your licences could not be loaded. Please try again.';
        },
      });
  }

  get dueCount(): number {
    return this.licences.filter((l) => l.canRenew).length;
  }

  get inProgressCount(): number {
    return this.licences.filter((l) => l.renewal && !['Approved', 'Rejected'].includes(l.renewal.stage)).length;
  }

  /** Year choices: the minimum the licence needs and a few more (the API checks the minimum). */
  yearOptions(lic: RenewableLicence): number[] {
    if (this.validityYears) return [this.validityYears];
    const min = Math.max(1, lic.minimumYears || 1);
    return [min, min + 1, min + 2, min + 3, min + 4];
  }

  steps(lic: RenewableLicence): RenewalStep[] {
    return renewalSteps(lic.renewal);
  }

  validityLabel(lic: RenewableLicence): string {
    switch (lic.validity) {
      case 'Expired': return 'Expired';
      case 'DueForRenewal': return 'Renewal due';
      default: return 'Active';
    }
  }

  /** Renew: create the renewal draft from the licence, then open the pre-filled form. */
  startRenewal(lic: RenewableLicence): void {
    if (this.busyId) return;
    const years = Number(this.years[lic.licenceApplicationID] || lic.minimumYears || 1);
    this.busyId = lic.licenceApplicationID;
    this.service
      .startRenewal(lic.licenceApplicationID, years)
      .pipe(finalize(() => { this.busyId = null; this.cdr.markForCheck(); }))
      .subscribe({
        next: (res) => {
          if (res.resumed) {
            this.notifications.show('You already started this renewal. Opening it so you can continue.', 'info');
          }
          this.openRenewalForm(res.draftLicenceApplicationID);
        },
        error: (err) => this.showError(err, 'Could not start the renewal. Please try again.'),
      });
  }

  /** Opens the renewal draft in the application form (it restores everything saved). */
  openRenewalForm(draftId: number): void {
    localStorage.setItem('draftLicenceApplicationId', String(draftId));
    this.router.navigate(['/trader/new-licenses']);
  }

  cancelRenewal(lic: RenewableLicence): void {
    const draftId = lic.renewal?.draftLicenceApplicationID;
    if (!draftId || this.busyId) return;
    if (!confirm(`Cancel the renewal of ${lic.tradeName || 'this licence'}? Nothing has been paid; you can start again later.`)) {
      return;
    }
    this.busyId = draftId;
    this.service
      .cancelRenewal(draftId)
      .pipe(finalize(() => { this.busyId = null; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => {
          if (localStorage.getItem('draftLicenceApplicationId') === String(draftId)) {
            localStorage.removeItem('draftLicenceApplicationId');
          }
          this.notifications.show('Renewal cancelled.', 'success');
          this.load();
        },
        error: (err) => this.showError(err, 'Could not cancel the renewal. Please try again.'),
      });
  }

  /** Paid but the submission did not run (payment redirect failed): submit now, no new payment. */
  completeSubmission(lic: RenewableLicence): void {
    const draftId = lic.renewal?.draftLicenceApplicationID;
    if (!draftId || this.busyId) return;
    this.busyId = draftId;
    this.service
      .completeSubmission(draftId)
      .pipe(finalize(() => { this.busyId = null; this.cdr.markForCheck(); }))
      .subscribe({
        next: (res) => {
          this.notifications.show(
            `Renewal submitted${res?.applicationNumber ? ' (No. ' + res.applicationNumber + ')' : ''}. Your licence is provisionally renewed.`,
            'success'
          );
          this.load();
        },
        error: (err) => this.showError(err, 'Could not complete the submission. Please try again.'),
      });
  }

  viewRenewalApplication(lic: RenewableLicence): void {
    const draftId = lic.renewal?.draftLicenceApplicationID;
    if (draftId) this.router.navigate(['/trader/view-licenses-application', draftId]);
  }

  trackRenewal(lic: RenewableLicence): void {
    const search = lic.renewal?.finalApplicationNumber;
    this.router.navigate(['/trader/track-application'], search ? { queryParams: { search } } : {});
  }

  /** Certificate of the licence (current one), or of the renewed licence once approved. */
  downloadCertificate(licenceApplicationId: number | null | undefined, name: string | null | undefined): void {
    if (!licenceApplicationId || this.busyId) return;
    this.busyId = licenceApplicationId;
    this.service
      .downloadCertificate(licenceApplicationId)
      .pipe(finalize(() => { this.busyId = null; this.cdr.markForCheck(); }))
      .subscribe({
        next: (blob) => {
          const safe = String(name || licenceApplicationId).replace(/[^a-z0-9-_]/gi, '_');
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Licence_${safe}.pdf`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        },
        error: (err) => {
          if (err?.status === 404 && name) {
            this.router.navigate(['/trader/licence-certificate', name], { queryParams: { download: '1' } });
            return;
          }
          this.notifications.show('The licence certificate is not available yet. Please contact the GBA office.', 'warning');
        },
      });
  }

  private showError(err: any, fallback: string): void {
    const body = err?.error;
    const msg = body?.message || body?.Message || (typeof body === 'string' && !body.trim().startsWith('<') ? body : '') || fallback;
    this.notifications.show(msg, err?.status === 409 ? 'warning' : 'error');
  }
}
