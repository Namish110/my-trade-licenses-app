import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from 'pdf-lib';
import { ApplicationView } from '../../pages/view-licenses-application/view-licenses-application.service';
import { findCorporationTemplate, GBA_TEMPLATE_ASSETS } from '../../core/config/corporation-templates.config';

export interface PreviewApplicationData {
  applicationNumber: string;
  corporationName: string;
  sections: { title: string; rows: [string, string][] }[];
  declaration: string[];
  documentNames: string[];
}
export interface PreviewDocument { documentName: string; blob: Blob; }

/** Map the same saved application record used by applicant and staff views. */
export function buildPreviewData(view: ApplicationView): PreviewApplicationData {
  const base = view.application ?? {};
  const master = Object.fromEntries(Object.entries(view.master ?? {}).filter(([, value]) => value !== null && value !== undefined && value !== ''));
  const app: any = { ...base, ...master };
  const val = (v: unknown) => v === null || v === undefined || String(v).trim() === '' ? 'Not recorded' : String(v);
  const date = (v: any) => { if (!v) return 'Not recorded'; const d = new Date(v); return isNaN(d.getTime()) ? val(v) : d.toLocaleDateString('en-GB'); };
  const money = (v: number | null | undefined) => v == null ? 'Not recorded' : `Rs. ${Number(v).toLocaleString('en-IN')}`;
  const representation = app.applicantRepersenting ?? app.ApplicantRepersenting;
  const parking = app.isParkingAreaProvided ?? app.IsParkingAreaProvided;
  const parkingText = parking === true || parking === 1 || parking === 'Y' ? 'Yes' : parking === false || parking === 0 || parking === 'N' ? 'No' : 'Not recorded';
  const location = view.gba;
  const address = [app.doorNumber, view.extra?.floorNumber ? `Floor ${view.extra.floorNumber}` : '', app.address1, app.address2, app.address3, app.street, app.pincode].filter(Boolean).join(', ');
  const rows: PreviewApplicationData['sections'] = [
    { title: 'Application details', rows: [
      ['Application number', val(view.final?.applicationNumber || app.newApplicationNumber || app.applicationNumber)],
      ['Status', val(view.final?.statusName || app.licenceApplicationStatusName)],
      ['Application date', date(app.applicationEntryDate || app.licenceFromDate)],
      ['Submitted on', date(view.final?.applicationSubmitDate || app.applicationSubmitDate)],
      ['Acknowledgement number', val(view.final?.acknowledgementNumber)],
      ['Trade type', val(view.extra?.tradeTypeName || app.licenseType)],
      ['Proposed commencement', date(app.licenceToDate)],
      ['Years applied', val(app.noOfYearsApplied ?? app.NoOfYearsApplied)],
      ['Parking provided', parkingText],
      ['Zone classification', val(view.extra?.zonalClassificationName)],
    ] },
    { title: 'Applicant and trade details', rows: [
      ['Applicant representation', ['Proprietor', 'Partner', 'Director', 'Authorized Signatory'][Number(representation) - 1] || 'Not recorded'],
      ['Applicant name', val(app.applicantName)], ['Trade name', val(app.tradeName)],
      ['Mobile', val(app.mobileNumber)], ['Email', val(app.emailID)],
      ['Telephone', val(view.extra?.landLineNumber || app.landLineNumber)],
      ['BESCOM RR number', val(app.bescomRRNumber)], ['GST number', val(app.GSTNumber || app.gstNumber)],
      ['PAN number', val(app.PANNumber || app.panNumber)],
    ] },
    { title: 'Address and jurisdiction', rows: [
      ['Business address', val(address)], ['Floor number', val(view.extra?.floorNumber)],
      ['PID number', val(app.PIDNumber || app.pidNumber)], ['Khatha number', val(app.khathaNumber)],
      ['Survey number', val(app.surveyNumber)], ['Corporation', val(location?.corporationName)],
      ['Zone (GBA)', val(location?.zoneName)], ['Ward (GBA)', location ? `${location.wardNo} - ${location.wardName}` : 'Not recorded'],
      ['Assembly constituency', val(location?.assemblyName)], ['Ward (old BBMP)', val(app.wardName)],
      ['Zone (old BBMP)', val(view.extra?.zoneName)], ['Health office', val(app.mohName)],
    ] },
    { title: 'Trade classification', rows: view.trades.length ? view.trades.map((t, i) => [`Trade ${i + 1}`, [t.tradeMajorName, t.tradeMinorName, t.tradeSubName, money(t.tradeFee)].filter(Boolean).join(' / ')]) : [['Trades', 'Not recorded']] },
    { title: 'Location and power details', rows: [
      ['Latitude', val(view.geo?.Latitude)], ['Longitude', val(view.geo?.Longitude)],
      ['Road type', val((view.geo as any)?.RoadType || (view.geo as any)?.RoadCategoryCode)],
      ['Road category', val(view.geo?.RoadCategory)], ['Road width', view.geo?.RoadWidthMtrs == null ? 'Not recorded' : `${view.geo.RoadWidthMtrs} m`],
      ['Power licence (HP)', val(view.powerDetails?.powerHP)], ['Generator (HP)', val(view.powerDetails?.generatorHP)],
    ] },
    { title: 'Fees and payments', rows: [
      ['Trade licence fee', money(view.fees.totalTradeFee)], ['Amount paid', money(view.fees.amountPaid)],
      ['Payment status', val(view.fees.paymentStatus)], ['Receipt number', val(app.receiptNumber)],
      ...view.payments.map((p, i): [string, string] => [`Payment ${i + 1}`, `${val(p.txnId)} / ${money(p.amount)} / ${val(p.status)} / ${date(p.paidOn)} / ${val(p.mode)}`]),
    ] },
  ];
  return {
    applicationNumber: val(view.final?.applicationNumber || app.newApplicationNumber || app.applicationNumber),
    corporationName: location?.corporationName || '', sections: rows,
    documentNames: view.documents.map(d => [d.documentName, d.FileName].filter(Boolean).join(' - ')),
    declaration: [
      `I/We ${val(app.applicantName)} do hereby affirm and state that the information to be furnished by me/us in the trade license new or renewal application are true and correct to the best of my/our knowledge and belief.`,
      'I/We further declare that I/We am/are aware that the trade license application is specifically for the trade for which it is to be issued and does not regularize un authorized constructions, or violations of building bye laws and regulations and that I/We may be prosecuted for such infringements even though I/We obtained a Trade Licence under the act.',
      'I/We further understand that the Trade Licence may be suspended or cancelled in the event it is found that the business is being run in premises that the violating existing rules and zonal regulations as per the Comprehensive Development Plan 2015 issued by Bangalore Development Authority.',
      'I/We further undertake to have no objection in revoking the Trade License in the case that there are any discrepancies/disputes/defects/falls information in any documentation that may be provided by me or stated in the application form.',
      'I/We undertake that I will not employ/engage child labour for the purpose of carrying out the trade.',
      'I/We declare that incase of any objections/Complaints raised by immediate neighbours, I/We shall furnish all the documents and take corrective action as per the Greater Bengaluru Governance Act, 2024.',
      'I/We hereby declare that if there is any violations as pointed by the Municipal Corporation I undertake and agree to file affidavit that I have no objections to voluntarily close my trade premises.',
    ],
  };
}

const safe = (s: string) => (s || 'Not recorded').replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D]/g, '?');
export async function buildApplicationPreviewPdf(data: PreviewApplicationData, documents: PreviewDocument[]): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const template = findCorporationTemplate(data.corporationName);
  async function logo(path: string, type: 'png' | 'jpg') {
    try { const response = await fetch(new URL(path, document.baseURI)); if (!response.ok) return null; const bytes = await response.arrayBuffer(); return type === 'png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes); } catch { return null; }
  }
  const [gbaLogo, corporationLogo] = await Promise.all([logo(GBA_TEMPLATE_ASSETS.gbaLogoUrl, 'png'), template ? logo(template.sealUrl, 'jpg') : Promise.resolve(null)]);
  const left = 42, right = 553, bottom = 45;
  let page: PDFPage; let y = 0;
  const newPage = () => {
    page = pdf.addPage([595.28, 841.89]); y = 801;
    if (gbaLogo) page.drawImage(gbaLogo, { x: left, y: 751, width: 48, height: 48 });
    if (corporationLogo) page.drawImage(corporationLogo, { x: right - 48, y: 751, width: 48, height: 48 });
    const center = (text: string, yy: number, size: number) => { const v = safe(text); page.drawText(v, { x: Math.max(100, (595.28 - bold.widthOfTextAtSize(v, size)) / 2), y: yy, size, font: bold, color: rgb(0.05, 0.18, 0.38) }); };
    center('GREATER BENGALURU AUTHORITY', 790, 12);
    center(template?.fullName || data.corporationName || 'TRADE LICENCE', 774, 9);
    center('APPLICATION PREVIEW', 759, 10);
    page.drawLine({ start: { x: left, y: 742 }, end: { x: right, y: 742 }, thickness: 0.7, color: rgb(0.1, 0.22, 0.4) });
    y = 723;
  };
  const ensure = (height: number) => { if (y - height < bottom) newPage(); };
  const lines = (value: string, font: PDFFont, size: number, maxWidth: number): string[] => {
    const words = safe(value).split(/\s+/); const out: string[] = []; let line = '';
    for (let word of words) {
      while (font.widthOfTextAtSize(word, size) > maxWidth && word.length > 1) {
        if (line) { out.push(line); line = ''; }
        let cut = 1; while (cut < word.length && font.widthOfTextAtSize(word.slice(0, cut + 1), size) <= maxWidth) cut++;
        out.push(word.slice(0, cut)); word = word.slice(cut);
      }
      const candidate = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) { out.push(line); line = word; } else line = candidate;
    }
    if (line) out.push(line); return out.length ? out : ['Not recorded'];
  };
  const title = (text: string) => { ensure(35); y -= 8; page.drawText(safe(text), { x: left, y, font: bold, size: 11, color: rgb(0.1, 0.22, 0.4) }); y -= 17; };
  const row = (label: string, value: string) => {
    const content = lines(value, regular, 9, 330); let first = true;
    for (const line of content) { ensure(16); if (first) page.drawText(safe(label), { x: left, y, size: 9, font: bold }); page.drawText(line, { x: 215, y, size: 9, font: regular }); y -= 14; first = false; }
  };
  const paragraph = (text: string) => { for (const line of lines(text, regular, 9, right - left)) { ensure(14); page.drawText(line, { x: left, y, size: 9, font: regular }); y -= 13; } y -= 6; };
  newPage();
  for (const section of data.sections) { title(section.title); for (const [label, value] of section.rows) row(label, value); }
  title('Documents enclosed');
  if (!data.documentNames.length) paragraph('No documents recorded.');
  data.documentNames.forEach((name, i) => paragraph(`${i + 1}. ${name}`));
  title('Declaration by applicant');
  data.declaration.forEach((item, i) => paragraph(`${i + 1}. ${item}`));
  paragraph('Declaration acceptance was not stored separately for this application.');

  for (const doc of documents) {
    try {
      const bytes = await doc.blob.arrayBuffer(); const ext = detectFileType(new Uint8Array(bytes));
      if (ext === 'pdf') { const source = await PDFDocument.load(bytes, { ignoreEncryption: true }); for (const p of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(p); }
      else if (ext === 'png' || ext === 'jpg') { const image = ext === 'png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes); const p = pdf.addPage([595.28, 841.89]); p.drawText(safe(doc.documentName).slice(0, 80), { x: 50, y: 800, size: 10, font: bold }); const scale = Math.min(495 / image.width, 740 / image.height, 1); p.drawImage(image, { x: 50, y: 780 - image.height * scale, width: image.width * scale, height: image.height * scale }); }
    } catch { /* The list above still identifies documents that could not be embedded. */ }
  }
  const bytes = await pdf.save(); const copy = new Uint8Array(bytes.length); copy.set(bytes); return new Blob([copy.buffer], { type: 'application/pdf' });
}
function detectFileType(b: Uint8Array): 'pdf' | 'png' | 'jpg' | 'unknown' {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return 'unknown';
}
