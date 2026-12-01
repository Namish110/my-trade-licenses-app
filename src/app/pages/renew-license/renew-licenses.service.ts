import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Validity of a licence today (LicenceRenewalRules.Validity on the API). */
export type LicenceValidity = 'Active' | 'DueForRenewal' | 'Expired';

/** Where a renewal stands (LicenceRenewalRules.Stage on the API). */
export type RenewalStage =
  | 'Draft'
  | 'PaymentCompleted'
  | 'Provisional'
  | 'UnderVerification'
  | 'Approved'
  | 'Rejected';

export interface RenewalProgress {
  renewalId: number;
  draftLicenceApplicationID: number;
  stage: RenewalStage;
  years: number;
  renewalFrom: string;
  renewalTo: string;
  startedOn: string;
  paidOn: string | null;
  amountPaid: number | null;
  provisionalValidUntil: string | null;
  finalLicenceApplicationID: number | null;
  finalApplicationNumber: string | null;
  finalStatusName: string | null;
}

export interface RenewableLicence {
  licenceApplicationID: number;
  applicationNumber: string | null;
  licenceNumber: string | null;
  tradeName: string | null;
  applicantName: string | null;
  address: string;
  validFrom: string | null;
  validUpto: string;
  validity: LicenceValidity;
  canRenew: boolean;
  cannotRenewReason: string | null;
  minimumYears: number;
  renewalFrom: string;
  renewal: RenewalProgress | null;
}

export interface MyLicencesResponse {
  validityYears?: number | null;
  renewalEnabled: boolean;
  today: string;
  licences: RenewableLicence[];
}

export interface StartRenewalResponse {
  draftLicenceApplicationID: number;
  resumed: boolean;
  years: number;
}

/** Renewal details the pre-filled form shows (GET api/licence-renewal/draft/{id}). */
export interface RenewalDraftContext {
  validityYears?: number | null;
  draftLicenceApplicationID: number;
  sourceLicenceApplicationID: number;
  sourceApplicationNumber: string | null;
  licenceNumber: string | null;
  tradeName: string | null;
  tradeTypeID: number | null;
  validUpto: string;
  renewalFrom: string;
  renewalTo: string;
  years: number;
  minimumYears: number;
  /** Load recorded on the licence: a renewal may declare more, never less (the API enforces it). */
  minimumPowerHP?: number;
  minimumGeneratorHP?: number;
  provisionalValidityDays: number;
  locationLocked: boolean;
}

export type RenewalStepState = 'done' | 'current' | 'pending' | 'failed';

export interface RenewalStep {
  label: string;
  state: RenewalStepState;
  detail?: string;
}

/**
 * The five renewal steps (Renewal Initiated -> Payment Completed -> Provisionally Renewed (90 days)
 * -> Under Verification -> Final Approval) and how far a renewal has got.
 */
export function renewalSteps(renewal: RenewalProgress | null): RenewalStep[] {
  const labels = [
    'Renewal Initiated',
    'Payment Completed',
    'Provisionally Renewed (90 Days)',
    'Under Verification',
    'Final Approval',
  ];
  // index of the step currently in progress (all before it are done)
  const currentIndex: Record<RenewalStage, number> = {
    Draft: 1,             // initiated; payment pending
    PaymentCompleted: 2,  // paid; submission (provisional licence) pending
    Provisional: 2,       // provisional licence running (officers verify meanwhile)
    UnderVerification: 3, // provisional period over; still verifying
    Approved: 5,          // everything done
    Rejected: 4,          // final decision step failed
  };
  if (!renewal) {
    return labels.map((label) => ({ label, state: 'pending' as RenewalStepState }));
  }
  const at = currentIndex[renewal.stage] ?? 0;
  return labels.map((label, i) => {
    let state: RenewalStepState = i < at ? 'done' : i === at ? 'current' : 'pending';
    if (renewal.stage === 'Rejected' && i === 4) state = 'failed';
    return { label, state };
  });
}

/** Short status text for a renewal stage. */
export function renewalStageLabel(stage: RenewalStage): string {
  switch (stage) {
    case 'Draft': return 'Renewal started – payment pending';
    case 'PaymentCompleted': return 'Payment received – submission pending';
    case 'Provisional': return 'Provisionally renewed – under verification';
    case 'UnderVerification': return 'Under verification';
    case 'Approved': return 'Renewed';
    case 'Rejected': return 'Renewal rejected';
  }
}

@Injectable({
  providedIn: 'root'
})
export class RenewLicensesService {

  private baseUrl = '/api/api'; // proxy through Angular in dev

  constructor(private http: HttpClient) {}

  /** The signed-in trader's approved licences with validity and renewal status. */
  getMyLicences(): Observable<MyLicencesResponse> {
    return this.http.get<MyLicencesResponse>(`${this.baseUrl}/licence-renewal/mine`);
  }

  /** Creates (or resumes) the renewal draft of one licence, pre-filled from the licence. */
  startRenewal(licenceApplicationId: number, years: number): Observable<StartRenewalResponse> {
    return this.http.post<StartRenewalResponse>(`${this.baseUrl}/licence-renewal/start`, { licenceApplicationId, years });
  }

  getRenewalDraft(draftId: number): Observable<RenewalDraftContext> {
    return this.http.get<RenewalDraftContext>(`${this.baseUrl}/licence-renewal/draft/${draftId}`);
  }

  /** Cancels an unpaid renewal: deletes its draft (the existing draft delete). */
  cancelRenewal(draftId: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/licence-application/draft/${draftId}`);
  }

  /** Paid but not submitted (payment redirect failed): run the submission steps (no new payment). */
  completeSubmission(draftId: number): Observable<{ submitted: boolean; applicationNumber?: string }> {
    return this.http.post<{ submitted: boolean; applicationNumber?: string }>(
      `${this.baseUrl}/licence-application-view/${draftId}/complete-submission`, {}
    );
  }

  /** Licence certificate of an approved (submitted) application. */
  downloadCertificate(licenceApplicationId: number): Observable<Blob> {
    return this.http.get(
      `${this.baseUrl}/licence/certificate/generated/${licenceApplicationId}/download`,
      { responseType: 'blob' }
    );
  }
}
