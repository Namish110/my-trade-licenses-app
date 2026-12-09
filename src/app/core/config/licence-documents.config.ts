export interface LicenceDocumentDefinition {
  readonly key: string;
  readonly documentId: number;
  readonly label: string;
  readonly required: boolean;
}

/**
 * Hardcoded fallback used when the API GET /master-documents/active is unreachable.
 * The canonical list now lives in the Master_Document table and is fetched at runtime.
 * Commencement Certificate (documentId 5) has been removed — it is deactivated in the DB.
 */
export const LICENCE_DOCUMENTS: readonly LicenceDocumentDefinition[] = [
  { key: 'doc_1', documentId: 1, label: 'Owner Consent / Lease Agreement', required: true },
  { key: 'doc_9', documentId: 9, label: 'Electricity Bill', required: true },
  { key: 'doc_8', documentId: 8, label: 'Occupancy Certificate', required: true },
  { key: 'doc_2', documentId: 2, label: 'Neighbour Consent', required: true },
  { key: 'doc_7', documentId: 7, label: 'Details of no objections and other sanctions', required: true },
  { key: 'doc_6', documentId: 6, label: 'Plan sanction details', required: true },
  { key: 'doc_4', documentId: 4, label: 'Tax paid receipt', required: true },
  { key: 'doc_3', documentId: 3, label: 'Khata receipt', required: true },
];

export const LICENCE_DOCUMENTS_FALLBACK = LICENCE_DOCUMENTS;

/** Steps of the new-licence form, in the order of its stepper (pages/new-licenses). */
export const NEW_LICENCE_STEPS: readonly { readonly label: string; readonly detail: string }[] = [
  { label: 'Basic', detail: 'Applicant representation, trade name, mobile number, corporation, zone, ward, BESCOM RR number and address.' },
  { label: 'Trade', detail: 'Major, minor and sub trade (Schedule X classification) and parking details.' },
  { label: 'Fee', detail: 'Zone classification and proposed commencement; the licence fee is calculated automatically.' },
  { label: 'Location', detail: 'Mark the premises on the map and confirm the road width.' },
  { label: 'Documents', detail: 'Upload the documents to be enclosed and the power / generator details.' },
  { label: 'OTP', detail: 'Verify the application with the OTP sent to your mobile number.' },
  { label: 'Preview', detail: 'Accept the declaration, review the application and fee summary, then pay or choose Save & Pay Later.' },
];

/** Upload rules enforced by the new-licence form (accept="application/pdf", 2 MB check). */
export const LICENCE_DOCUMENT_RULES = {
  acceptedFormat: 'PDF',
  maxFileSizeMb: 2,
} as const;
