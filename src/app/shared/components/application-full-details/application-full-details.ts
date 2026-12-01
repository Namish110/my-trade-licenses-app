import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  ApplicationView,
  ViewLicensesApplicationService,
} from '../../../pages/view-licenses-application/view-licenses-application.service';
import { acknowledgementBlocker } from '../../utils/gba-document.mapper';
import { findCorporationTemplate } from '../../../core/config/corporation-templates.config';
import { buildApplicationPreviewPdf, PreviewApplicationData, PreviewDocument } from '../../utils/pdf-preview.util';

/**
 * Read-only "Full Application Details" for officer screens (inspector, zone approver, senior
 * approver, admin): applicant, address, GBA corporation / zone / ward, trades + fees, every
 * payment and the progress history. Loads by the SUBMITTED application id. It only displays
 * data - the page's own actions (Inspected / Forward / Approve ...) are not touched.
 */
@Component({
  selector: 'app-application-full-details',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './application-full-details.html',
  styleUrl: './application-full-details.css',
})
export class ApplicationFullDetails implements OnChanges {
  /** Submitted (Licence_Application) id of the application. */
  @Input() licenceApplicationId: number | null | undefined;

  loading = false;
  errorMessage = '';
  view: ApplicationView | null = null;
  private loadedId: number | null = null;

  constructor(
    private readonly viewService: ViewLicensesApplicationService,
    private readonly cdr: ChangeDetectorRef,
    private readonly router: Router
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    const id = Number(this.licenceApplicationId);
    if (!id || id === this.loadedId) return;
    this.loadedId = id;
    this.loading = true;
    this.errorMessage = '';
    this.viewService.getSubmittedApplication(id).subscribe({
      next: (res) => {
        this.view = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'Unable to load the full application details.';
        this.cdr.markForCheck();
      },
    });
  }

  /** Header overlaid with the licence record's applicant / address / ward / MOH. */
  get app(): any {
    const base = this.view?.application ?? {};
    const master = this.view?.master ?? {};
    const filled = Object.fromEntries(
      Object.entries(master).filter(([, v]) => v !== null && v !== undefined && v !== '')
    );
    return { ...base, ...filled };
  }

  get statusName(): string {
    return (this.view?.final?.statusName || this.app.licenceApplicationStatusName || '—').trim();
  }

  get isApproved(): boolean {
    return this.statusName.toUpperCase() === 'APPROVED';
  }

  /** '/admin', '/senior-approver', '/approver', '/zone-approver' - whichever section this is rendered in. */
  private get sectionPrefix(): string {
    return '/' + (this.router.url.split('/').filter(Boolean)[0] || 'admin');
  }

  viewCertificate(): void {
    if (!this.licenceApplicationId) return;
    const appNo = this.view?.final?.applicationNumber;
    if (appNo) {
      this.router.navigate([`${this.sectionPrefix}/licence-certificate`, appNo], {
        queryParams: { from: this.sectionPrefix.slice(1), licenceApplicationId: this.licenceApplicationId },
      });
    } else {
      this.router.navigate([`${this.sectionPrefix}/licence-certificate`, this.licenceApplicationId], {
        queryParams: { from: this.sectionPrefix.slice(1) },
      });
    }
  }

  /** Submitted, gateway-confirmed payment, configured GBA corporation (see acknowledgementBlocker). */
  get canViewAcknowledgement(): boolean {
    return acknowledgementBlocker(this.view) === null && !!findCorporationTemplate(this.view?.gba?.corporationName);
  }

  viewAcknowledgement(): void {
    if (!this.licenceApplicationId) return;
    this.router.navigate([`${this.sectionPrefix}/licence-acknowledgement`, this.licenceApplicationId]);
  }

  get address(): string {
    const a = this.app;
    return [a.doorNumber, a.address1, a.address2, a.address3, a.street, a.pincode]
      .map((x) => String(x ?? '').trim())
      .filter((x) => x)
      .join(', ');
  }

  timelineStep(t: any): { name: string; remarks: string; by: string; on: string | null } {
    return {
      name: t.licenceProcessName ?? t.LicenceProcessName ?? t.status ?? t.Status ?? '—',
      remarks: t.remarks ?? t.Remarks ?? '',
      by: t.updatedByUser ?? t.UpdatedByUser ?? '',
      on: t.entryDate ?? t.EntryDate ?? null,
    };
  }

  paymentBadge(status: string): string {
    const s = (status || '').toUpperCase();
    if (s === 'SUCCESS') return 'bg-success';
    if (s === 'INITIATED' || s === 'PENDING') return 'bg-warning text-dark';
    return 'bg-danger';
  }

  // --- Download Preview PDF ---
  previewDownloading = false;

  downloadPreview(): void {
    if (!this.view || this.previewDownloading) return;
    this.previewDownloading = true;
    this.cdr.markForCheck();

    const app = this.app;
    const v = this.view;
    const address = this.address;

    const data: PreviewApplicationData = {
      applicationNumber: v.final?.applicationNumber || app.applicationNumber || '—',
      applicantName: app.applicantName || '—',
      tradeName: app.tradeName || '—',
      mobileNumber: app.mobileNumber || '—',
      emailID: app.emailID || '—',
      address,
      wardName: app.wardName || '—',
      zoneName: v.extra?.zoneName || '—',
      mohName: app.mohName || '—',
      gstNumber: app.GSTNumber || app.gstNumber || '—',
      panNumber: app.PANNumber || app.panNumber || '—',
      statusName: this.statusName,
      submittedOn: v.final?.applicationSubmitDate
        ? new Date(v.final.applicationSubmitDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—',
      trades: v.trades,
      totalFee: v.fees.totalTradeFee,
      amountPaid: v.fees.amountPaid,
      gba: v.gba,
    };

    const pdfDocs = (v.documents || []).filter(d => d.ApplicationDocumentID);
    if (pdfDocs.length === 0) {
      this.generateAndSave(data, []);
      return;
    }

    const downloads = pdfDocs.map(d =>
      this.viewService.downloadDocument(d.ApplicationDocumentID).pipe(
        catchError(() => of(null))
      )
    );

    forkJoin(downloads).subscribe({
      next: (blobs) => {
        const docs: PreviewDocument[] = [];
        blobs.forEach((blob, i) => {
          if (blob) {
            docs.push({ documentName: pdfDocs[i].documentName || pdfDocs[i].FileName, blob });
          }
        });
        this.generateAndSave(data, docs);
      },
      error: () => {
        this.generateAndSave(data, []);
      }
    });
  }

  private async generateAndSave(data: PreviewApplicationData, docs: PreviewDocument[]): Promise<void> {
    try {
      const blob = await buildApplicationPreviewPdf(data, docs);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Application_Preview_${data.applicationNumber.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      console.error('Failed to generate preview PDF', e);
    } finally {
      this.previewDownloading = false;
      this.cdr.markForCheck();
    }
  }
}
