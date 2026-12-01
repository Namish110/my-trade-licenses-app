import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs/operators';
import { TokenService } from '../../core/services/token.service';
import { normalizeRole } from '../../core/utils/role-home';
import {
  LicenceApplicationByLoginItem,
  LicenceApplicationByLoginResponse,
  TrackApplicationService
} from './track-application.service';
import { LicenceProcessTimelineItem } from '../inspection/inspection.service';
import { NotificationService } from '../../shared/components/notification/notification.service';

type SearchResult = 'found' | 'not_found' | null;

interface TrackTimelineStep {
  label: string;
  date: string;
  completed: boolean;
  current: boolean;
  remarks: string;
  updatedBy: string;
}

interface TrackApplicationData {
  id: string;
  tradeName: string;
  applicantName: string;
  submittedOn: string;
  address: string;
  currentStatusLabel: string;
  timeline: TrackTimelineStep[];
}

/**
 * Track Application: the signed-in trader's own applications (the API scopes the list to the login
 * token), with search, paging and each application's processing history.
 */
@Component({
  selector: 'app-track-application',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './track-application.html',
  styleUrls: ['./track-application.css'],
})
export class TrackApplication implements OnInit {
  private readonly tokenservice = inject(TokenService);
  private readonly trackApplicationService = inject(TrackApplicationService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /** Opened inside the trader portal (sidebar layout) rather than the public page. */
  isUser = false;
  /** No signed-in trader: applications are listed per trader account, so ask them to sign in. */
  requiresSignIn = false;
  readonly signInQueryParams = { mode: 'user', returnUrl: '/trader/track-application' };

  applicationId = '';
  searchResult: SearchResult = null;
  loading = false;
  applicationsLoading = false;
  applicationData: TrackApplicationData | null = null;
  searchError = '';
  loadError = '';
  pageNumber = 1;
  pageSize = 10;
  totalRecords = 0;
  totalPages = 0;

  applications: LicenceApplicationByLoginItem[] = [];
  selectedApplication: LicenceApplicationByLoginItem | null = null;

  private readonly search$ = new Subject<string>();

  ngOnInit(): void {
    const role = normalizeRole(
      this.tokenservice.getEffectiveRole() || this.tokenservice.getUserRole() || this.tokenservice.getRole()
    );
    this.isUser = role === 'tradeowner' || role === 'trader';
    // The list is the signed-in trader's own: without a trader session there is nothing to show.
    this.requiresSignIn = !this.isUser || !this.tokenservice.getUserId();

    this.search$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageNumber = 1;
        this.loadApplications();
      });

    if (this.requiresSignIn) {
      return;
    }

    this.applicationId = (this.route.snapshot.queryParamMap.get('search') ?? '').trim();
    this.loadApplications();
  }

  /** Search box: filters on the server (application no., trade name, application / licence id). */
  onSearch(): void {
    this.search$.next(this.applicationId.trim());
  }

  onSelectApplication(app: LicenceApplicationByLoginItem): void {
    this.selectedApplication = app;
    this.applicationData = this.mapApplicationData(app);
    this.searchResult = 'found';
    this.searchError = '';
    this.loading = true;

    this.trackApplicationService
      .getLicenceProcessTimeline(app.licenceApplicationID)
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: (timeline) => {
          if (this.applicationData && this.selectedApplication === app) {
            this.applicationData.timeline = this.mapTimeline(timeline);
          }
        },
        error: () => {
          this.searchError = 'Unable to load the processing history.';
        }
      });
  }

  closeDetails(): void {
    this.selectedApplication = null;
    this.applicationData = null;
    this.searchResult = this.applications.length ? null : 'not_found';
  }

  resetSearch(): void {
    this.applicationId = '';
    this.pageNumber = 1;
    this.loadApplications();
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.pageNumber) {
      return;
    }
    this.pageNumber = page;
    this.loadApplications();
  }

  get currentTimelineStep(): TrackTimelineStep | null {
    if (!this.applicationData?.timeline?.length) {
      return null;
    }
    return (
      this.applicationData.timeline.find((step) => step.current) ??
      this.applicationData.timeline[this.applicationData.timeline.length - 1]
    );
  }

  get canViewAcknowledgement(): boolean {
    if (!this.selectedApplication?.applicationNumber) return false;
    const status = this.statusOf(this.selectedApplication);
    return status !== '' && status !== 'DRAFT' && status !== 'PAYMENT PENDING' && status !== 'SAVED';
  }

  get canDownloadCertificate(): boolean {
    return this.statusOf(this.selectedApplication) === 'APPROVED';
  }

  /** Chip colour for a status. */
  statusTone(app: LicenceApplicationByLoginItem | null): 'success' | 'danger' | 'warning' | 'info' {
    const s = this.statusOf(app);
    if (s === 'APPROVED') return 'success';
    if (s === 'REJECTED') return 'danger';
    if (s === 'OBJECTION' || s === 'ENTERED' || s === 'DRAFT') return 'warning';
    return 'info';
  }

  statusLabel(app: LicenceApplicationByLoginItem): string {
    return app.licenceApplicationStatusName || app.currentStatusDescription || '-';
  }

  private statusOf(app: LicenceApplicationByLoginItem | null): string {
    return (app?.licenceApplicationStatusName || app?.currentStatusDescription || '').trim().toUpperCase();
  }

  /**
   * Opens the corporation-specific payment acknowledgement. That page itself checks the application
   * was submitted and the payment is gateway-confirmed, and explains why when it is not.
   */
  openAcknowledgement(): void {
    const app = this.selectedApplication;
    if (!app?.licenceApplicationID || !app.applicationNumber) {
      this.notificationService.show('The acknowledgement is available only after payment is successfully done.', 'warning');
      return;
    }
    this.router.navigate(['/trader/licence-acknowledgement', app.licenceApplicationID]);
  }

  downloadCertificateFromTrack(): void {
    const app = this.selectedApplication;
    if (!app?.licenceApplicationID) {
      this.notificationService.show('Invalid application selected.', 'warning');
      return;
    }

    if (!this.canDownloadCertificate) {
      this.notificationService.show('Certificate can be downloaded only after approval.', 'warning');
      return;
    }

    this.loading = true;
    this.trackApplicationService
      .downloadGeneratedCertificate(app.licenceApplicationID)
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: (blob) => {
          const appNo = (app.applicationNumber || app.licenceApplicationID.toString())
            .replace(/[^a-z0-9-_]/gi, '_');
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Licence_${appNo}.pdf`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        },
        error: (err) => {
          if (err?.status === 404 && app.applicationNumber) {
            this.router.navigate(['/trader/licence-certificate', app.applicationNumber], { queryParams: { download: '1' } });
            return;
          }
          this.notificationService.show('Unable to download the licence. Please try again.', 'warning');
        }
      });
  }

  loadApplications(): void {
    if (this.requiresSignIn) return;

    this.applicationsLoading = true;
    this.loadError = '';

    this.trackApplicationService
      .getMyApplications(this.pageNumber, this.pageSize, this.applicationId)
      .pipe(finalize(() => { this.applicationsLoading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: (response) => {
          const page = this.normalizePagedResponse(response);
          this.applications = page.data;
          this.totalRecords = Number(page.totalRecords ?? 0);
          this.pageNumber = Number(page.pageNumber ?? this.pageNumber);
          this.pageSize = Math.max(1, Number(page.pageSize ?? this.pageSize));
          this.totalPages = Math.max(1, Math.ceil(this.totalRecords / this.pageSize));

          // keep the open application only if it is still in the list
          if (this.selectedApplication &&
              !this.applications.some((a) => a.licenceApplicationID === this.selectedApplication!.licenceApplicationID)) {
            this.selectedApplication = null;
            this.applicationData = null;
          }
          this.searchResult = this.applications.length ? (this.applicationData ? 'found' : null) : 'not_found';
          if (this.applications.length === 1 && !this.selectedApplication) {
            this.onSelectApplication(this.applications[0]);
          }
        },
        error: (err) => {
          this.applications = [];
          this.searchResult = null;
          this.loadError = err?.status === 403
            ? 'Only the trader who applied can see these applications. Please sign in with your trader account.'
            : 'Your applications could not be loaded. Please try again.';
        }
      });
  }

  private mapApplicationData(app: LicenceApplicationByLoginItem): TrackApplicationData {
    const addressParts = [app.doorNumber, app.address1, app.address2, app.address3, app.pincode]
      .filter((part) => (part ?? '').toString().trim().length > 0)
      .map((part) => String(part).trim());

    return {
      id: app.applicationNumber || String(app.licenceApplicationID),
      tradeName: app.tradeName || '-',
      applicantName: app.applicantName || '-',
      submittedOn: app.applicationSubmitDate,
      address: addressParts.length ? addressParts.join(', ') : '-',
      currentStatusLabel: this.statusLabel(app),
      timeline: []
    };
  }

  private mapTimeline(items: LicenceProcessTimelineItem[]): TrackTimelineStep[] {
    if (!items?.length) {
      return [];
    }

    const normalized = [...items].sort(
      (a, b) => new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime()
    );
    const lastIndex = normalized.length - 1;

    return normalized.map((item, index) => ({
      label: item.licenceProcessName || item.status || 'Updated',
      date: item.entryDate,
      completed: index < lastIndex,
      current: index === lastIndex,
      remarks: item.remarks || '-',
      updatedBy: item.updatedByUser || '-'
    }));
  }

  private normalizePagedResponse(response: any): LicenceApplicationByLoginResponse {
    const data = response?.data ?? response?.['Data'];
    return {
      totalRecords: Number(response?.totalRecords ?? response?.['TotalRecords'] ?? 0),
      pageNumber: Number(response?.pageNumber ?? response?.['PageNumber'] ?? this.pageNumber),
      pageSize: Number(response?.pageSize ?? response?.['PageSize'] ?? this.pageSize),
      data: Array.isArray(data) ? (data as LicenceApplicationByLoginItem[]) : []
    };
  }
}
