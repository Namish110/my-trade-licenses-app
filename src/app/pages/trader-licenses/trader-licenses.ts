
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { TokenService } from '../../core/services/token.service';
import { TradeLicensesService } from './trader-licenses.service';
import { NotificationService } from '../../shared/components/notification/notification.service';
import { LoaderService } from '../../shared/components/loader/loader.service';
import { AppliedLicensesResponse, LicenceApplicationDetails } from '../../core/models/trade-licenses-details.model';
import { RenewableLicence, RenewLicensesService, renewalStageLabel } from '../renew-license/renew-licenses.service';

/** A notice at the top of the dashboard, built from the trader's own data. */
export interface DashboardAlert {
  tone: 'warning' | 'info' | 'danger';
  icon: string;
  text: string;
  link?: string;
  linkText?: string;
}

@Component({
  selector: 'app-trader-licenses',
  imports: [CommonModule, RouterModule],
  templateUrl: './trader-licenses.html',
  styleUrl: './trader-licenses.css',
})
export class TraderLicenses implements OnInit {

  userName = '';
  showInspectionDisclaimer = true;
  private readonly inspectionDisclaimerStorageKey = 'trader_inspection_disclaimer_seen';

  constructor(private router: Router,
    private tokenservice: TokenService,
    private tradelicensesservice: TradeLicensesService,
    private notificationservice: NotificationService,
    private loaderservice: LoaderService,
    private renewLicensesService: RenewLicensesService,
    private cdr: ChangeDetectorRef) {}

  ngOnInit(){
    this.loadAppliedLicensesApplicationByLoginId();
    this.loadLicences();
    this.userName = this.tokenservice.getUserFullName();
    const loginId = this.tokenservice.getUserId();
    const key = loginId
      ? `${this.inspectionDisclaimerStorageKey}_${loginId}`
      : this.inspectionDisclaimerStorageKey;
    this.showInspectionDisclaimer = sessionStorage.getItem(key) !== '1';
  }

  allLicensesApplications : LicenceApplicationDetails[] = [];
  readonly pageSize = 5;
  licencePage = 1;
  applicationPage = 1;

  get licencePageCount(): number {
    return Math.max(1, Math.ceil((this.licences !== null ? this.currentLicences.length : this.approvedLicences.length) / this.pageSize));
  }

  get applicationPageCount(): number {
    return Math.max(1, Math.ceil(this.allLicensesApplications.length / this.pageSize));
  }

  get visibleCurrentLicences(): RenewableLicence[] {
    const start = (this.licencePage - 1) * this.pageSize;
    return this.currentLicences.slice(start, start + this.pageSize);
  }

  get visibleLicences(): LicenceApplicationDetails[] {
    const start = (this.licencePage - 1) * this.pageSize;
    return this.approvedLicences.slice(start, start + this.pageSize);
  }

  get visibleApplications(): LicenceApplicationDetails[] {
    const start = (this.applicationPage - 1) * this.pageSize;
    return this.allLicensesApplications.slice(start, start + this.pageSize);
  }
  loading = true;
  loadFailed = false;

  /** Approved licences with validity and renewal status (null until loaded / when unavailable). */
  licences: RenewableLicence[] | null = null;

  readonly stageLabel = renewalStageLabel;

  /** Licences in force: one replaced by an approved renewal is shown as the renewed licence instead. */
  get currentLicences(): RenewableLicence[] {
    return (this.licences ?? []).filter((l) => l.renewal?.stage !== 'Approved');
  }

  /** Approved applications = the trader's licences (used when the licence list is unavailable). */
  get approvedLicences(): LicenceApplicationDetails[] {
    return this.allLicensesApplications.filter((a) => this.isApproved(a.applicationStatus));
  }

/** Notices: renewals due / expired, provisional renewals, paid-but-not-submitted and unpaid drafts. */
  get alerts(): DashboardAlert[] {
    const alerts: DashboardAlert[] = [];
    for (const l of this.currentLicences) {
      const name = l.tradeName || 'your licence';
      if (l.canRenew && l.validity === 'Expired') {
        alerts.push({ tone: 'danger', icon: 'bi-exclamation-octagon',
          text: `Licence for ${name} expired on ${this.formatDate(l.validUpto)}.`, link: '/trader/renew-license', linkText: 'Renew now' });
      } else if (l.canRenew) {
        alerts.push({ tone: 'warning', icon: 'bi-exclamation-circle',
          text: `License renewal due by ${this.formatDate(l.validUpto)} for ${name}.`, link: '/trader/renew-license', linkText: 'Renew now' });
      }
      const r = l.renewal;
      if (r?.stage === 'Draft') {
        alerts.push({ tone: 'warning', icon: 'bi-hourglass-split',
          text: `Renewal of ${name} is started but not paid yet.`, link: '/trader/renew-license', linkText: 'Continue' });
      } else if (r?.stage === 'Provisional' && r.provisionalValidUntil) {
        alerts.push({ tone: 'info', icon: 'bi-info-circle',
          text: `${name} is provisionally renewed until ${this.formatDate(r.provisionalValidUntil)} while officers verify it.`,
          link: '/trader/renew-license', linkText: 'View status' });
      } else if (r?.stage === 'PaymentCompleted') {
        alerts.push({ tone: 'warning', icon: 'bi-exclamation-triangle',
          text: `Renewal payment for ${name} was received but not submitted.`, link: '/trader/renew-license', linkText: 'Complete submission' });
      }
    }
    const awaiting = this.allLicensesApplications.filter((a) => a.awaitingSubmission).length;
    if (awaiting) {
      alerts.push({ tone: 'warning', icon: 'bi-exclamation-triangle',
        text: `${awaiting} paid application${awaiting > 1 ? 's have' : ' has'} not reached the officers yet. Use "Complete Submission" below (no new payment).` });
    }
    const drafts = this.allLicensesApplications.filter((a) => this.isDraft(a.applicationStatus)).length;
    if (drafts) {
      alerts.push({ tone: 'info', icon: 'bi-pencil-square',
        text: `You have ${drafts} saved application${drafts > 1 ? 's' : ''} waiting for payment.` });
    }
    return alerts;
  }

  loadAppliedLicensesApplicationByLoginId() {
    const loginId = this.tokenservice.getUserId();

    if (!loginId) {
      this.loading = false;
      this.loadFailed = true;
      this.notificationservice.show(
        'Previous applied applications cannot be loaded!',
        'warning'
      );
      return;
    }

    this.loading = true;
    this.loadFailed = false;
    this.loaderservice.show();
    this.tradelicensesservice
      .getAppliedLicensesApplications(loginId)
      .subscribe({
        next: (res: AppliedLicensesResponse) => {
          this.allLicensesApplications = res?.applications ?? [];
          this.licencePage = 1;
          this.applicationPage = 1;
          this.loading = false;
          this.loaderservice.hide();
          this.cdr.markForCheck();
        },
        error: () => {
          this.loading = false;
          this.loadFailed = true;
          this.loaderservice.hide();
          this.notificationservice.show(
            'Problem with loading application details',
            'warning'
          );
          this.cdr.markForCheck();
        }
      });
  }

  /** Licences with "valid until" and renewal status; on failure the approved applications are shown instead. */
  loadLicences(): void {
    this.renewLicensesService.getMyLicences().subscribe({
      next: (res) => { this.licences = res?.licences ?? []; this.cdr.markForCheck(); },
      error: () => { this.licences = null; this.cdr.markForCheck(); },
    });
  }

  getProgress(status: string): number {
    switch ((status || '').trim().toUpperCase()) {
      case 'ENTERED':
        return 10;
      case 'APPLIED':
        return 30;
      case 'OBJECTION':
        return 45;
      case 'INSPECTED':
        return 60;
      case 'FORWARD':
      case 'FORWARD TO HIGHER AUTHORITY':
        return 80;
      case 'APPROVED':
      case 'REJECTED':
        return 100;
      default:
        return 10;
    }
  }

  statusTone(status: string): 'success' | 'danger' | 'warning' | 'info' {
    const s = (status || '').trim().toUpperCase();
    if (s === 'APPROVED') return 'success';
    if (s === 'REJECTED') return 'danger';
    if (s === 'ENTERED' || s === 'OBJECTION') return 'warning';
    return 'info';
  }

  statusText(status: string): string {
    return this.isDraft(status) ? 'Draft – payment pending' : (status || '-');
  }

  openApplication(app: LicenceApplicationDetails): void {
    // Legacy applications listed by their submitted id open through the submitted view
    this.router.navigate(
      ['trader/view-licenses-application', app.licenceApplicationID],
      app.isSubmittedId ? { queryParams: { submitted: 1 } } : {}
    );
  }

  /** Not yet submitted (status ENTERED): can be continued / paid. */
  isDraft(status: string): boolean {
    return (status || '').trim().toUpperCase() === 'ENTERED';
  }

  /** Re-open a half-filled application in the application form (it restores everything saved). */
  continueApplication(licenceApplicationID: number): void {
    localStorage.setItem('draftLicenceApplicationId', String(licenceApplicationID));
    this.router.navigate(['/trader/new-licenses']);
  }

  deletingId: number | null = null;

  deleteDraft(app: LicenceApplicationDetails): void {
    if (this.deletingId || app.isSubmittedId || app.awaitingSubmission || !this.isDraft(app.applicationStatus)) return;
    if (!window.confirm('Delete this unpaid draft application? This cannot be undone.')) return;
    const id = app.licenceApplicationID;
    this.deletingId = id;
    this.tradelicensesservice.deleteDraft(id).subscribe({
      next: () => {
        this.deletingId = null;
        if (localStorage.getItem('draftLicenceApplicationId') === String(id)) {
          localStorage.removeItem('draftLicenceApplicationId');
          localStorage.removeItem('newLicenceFormDraft');
        }
        this.notificationservice.show('Draft deleted.', 'success');
        this.loadAppliedLicensesApplicationByLoginId();
        this.loadLicences();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.deletingId = null;
        this.notificationservice.show(err?.error?.message || err?.error?.Message || 'Unable to delete this draft. Please try again.', 'error');
        this.cdr.markForCheck();
      }
    });
  }

  completingId: number | null = null;

  /** Paid but never reached the officers (payment redirect failed): submit it now, no new payment. */
  completeSubmission(app: LicenceApplicationDetails): void {
    if (this.completingId) return;
    this.completingId = app.licenceApplicationID;
    this.loaderservice.show();
    this.tradelicensesservice.completeSubmission(app.licenceApplicationID).subscribe({
      next: (res) => {
        this.completingId = null;
        this.loaderservice.hide();
        this.notificationservice.show(
          `Application submitted${res?.applicationNumber ? ' (No. ' + res.applicationNumber + ')' : ''}. It is now with the inspecting officer.`,
          'success'
        );
        this.loadAppliedLicensesApplicationByLoginId();
        this.loadLicences();
      },
      error: (err) => {
        this.completingId = null;
        this.loaderservice.hide();
        this.notificationservice.show(
          err?.error?.message || err?.error?.Message || 'Could not complete the submission. Please try again.',
          'warning'
        );
      },
    });
  }

  isApproved(status: string): boolean {
    return (status || '').trim().toUpperCase() === 'APPROVED';
  }

  /** Certificate of an approved application listed on this dashboard. */
  downloadCertificate(application: LicenceApplicationDetails): void {
    if (!application?.licenceApplicationID) {
      this.notificationservice.show('Invalid application selected.', 'warning');
      return;
    }
    this.saveCertificate(
      this.tradelicensesservice.downloadGeneratedCertificate(application.licenceApplicationID, !application.isSubmittedId),
      application.applicationNumber || String(application.licenceApplicationID)
    );
  }

  /** Certificate of a licence from the licence list (submitted application id). */
  downloadLicenceCertificate(licence: RenewableLicence): void {
    this.saveCertificate(
      this.tradelicensesservice.downloadGeneratedCertificate(licence.licenceApplicationID, false),
      licence.applicationNumber || String(licence.licenceApplicationID)
    );
  }

  private saveCertificate(request: ReturnType<TradeLicensesService['downloadGeneratedCertificate']>, name: string): void {
    this.loaderservice.show();
    request.subscribe({
      next: (blob) => {
        this.loaderservice.hide();
        const safe = name.replace(/[^a-z0-9-_]/gi, '_');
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
        this.loaderservice.hide();
        if (err?.status === 404 && name && !/^\d+$/.test(name)) {
          this.router.navigate(['/trader/licence-certificate', name], { queryParams: { download: '1' } });
          return;
        }
        this.notificationservice.show('Unable to download the licence. Please try again.', 'warning');
      }
    });
  }

  dismissInspectionDisclaimer(): void {
    this.showInspectionDisclaimer = false;
    const loginId = this.tokenservice.getUserId();
    const key = loginId
      ? `${this.inspectionDisclaimerStorageKey}_${loginId}`
      : this.inspectionDisclaimerStorageKey;
    sessionStorage.setItem(key, '1');
  }

  private formatDate(value: string | null | undefined): string {
    if (!value) return '-';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
}
