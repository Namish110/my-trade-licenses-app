import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { ApplicationView, ViewLicensesApplicationService } from '../../../pages/view-licenses-application/view-licenses-application.service';

@Component({
  selector: 'app-application-entered-details',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './application-entered-details.html',
})
export class ApplicationEnteredDetails {
  @Input({ required: true }) view!: ApplicationView;
  @Input() showDocuments = false;
  documentError = '';
  constructor(private readonly service: ViewLicensesApplicationService) {}

  get app(): any { return { ...(this.view?.application ?? {}), ...(this.view?.master ?? {}) }; }
  get representation(): string {
    const value = this.app.applicantRepersenting ?? this.app.ApplicantRepersenting;
    return ['Proprietor', 'Partner', 'Director', 'Authorized Signatory'][Number(value) - 1] ?? 'Not recorded';
  }
  get parking(): string {
    const value = this.app.isParkingAreaProvided ?? this.app.IsParkingAreaProvided;
    if (value === true || value === 1 || value === 'Y') return 'Yes';
    if (value === false || value === 0 || value === 'N') return 'No';
    return 'Not recorded';
  }
  openDocument(id: number): void {
    this.documentError = '';
    this.service.downloadDocument(id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: () => { this.documentError = 'Unable to open the document.'; },
    });
  }
}
