import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface PreviewApplicationData {
  applicationNumber: string;
  applicantName: string;
  tradeName: string;
  mobileNumber: string;
  emailID: string;
  address: string;
  wardName: string;
  zoneName: string;
  mohName: string;
  gstNumber: string;
  panNumber: string;
  statusName: string;
  submittedOn: string;
  trades: { tradeMajorName: string; tradeMinorName: string; tradeSubName: string; tradeFee: number }[];
  totalFee: number;
  amountPaid: number | null;
  gba?: { corporationName: string; zoneName: string; wardNo: number; wardName: string } | null;
}

export interface PreviewDocument {
  documentName: string;
  blob: Blob;
}

export async function buildApplicationPreviewPdf(
  data: PreviewApplicationData,
  documents: PreviewDocument[]
): Promise<Blob> {
  const merged = await PDFDocument.create();
  const bold = await merged.embedFont(StandardFonts.HelveticaBold);
  const regular = await merged.embedFont(StandardFonts.Helvetica);

  // --- Cover Page ---
  const page = merged.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  let y = height - 50;
  const left = 50;
  const lineHeight = 18;
  const sectionGap = 12;

  const drawTitle = (text: string) => {
    y -= sectionGap;
    page.drawText(text, { x: left, y, size: 14, font: bold, color: rgb(0.1, 0.1, 0.4) });
    y -= 4;
    page.drawLine({ start: { x: left, y }, end: { x: width - 50, y }, thickness: 0.8, color: rgb(0.1, 0.1, 0.4) });
    y -= lineHeight;
  };

  const drawRow = (label: string, value: string) => {
    if (y < 60) return;
    page.drawText(label + ':', { x: left, y, size: 10, font: bold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText(value || '—', { x: left + 160, y, size: 10, font: regular, color: rgb(0.1, 0.1, 0.1) });
    y -= lineHeight;
  };

  // Header
  page.drawText('GBA Trade Licence — Application Preview', {
    x: left, y, size: 16, font: bold, color: rgb(0.05, 0.05, 0.3)
  });
  y -= lineHeight + 4;

  drawTitle('Application');
  drawRow('Application No', data.applicationNumber);
  drawRow('Status', data.statusName);
  drawRow('Submitted On', data.submittedOn);

  drawTitle('Applicant & Trade');
  drawRow('Applicant Name', data.applicantName);
  drawRow('Trade Name', data.tradeName);
  drawRow('Mobile', data.mobileNumber);
  drawRow('Email', data.emailID);
  drawRow('GST Number', data.gstNumber);
  drawRow('PAN Number', data.panNumber);

  drawTitle('Address & Jurisdiction');
  const addressLines = wrapText(data.address, regular, 10, width - 50 - left - 160);
  for (const line of addressLines) {
    if (addressLines.indexOf(line) === 0) {
      drawRow('Business Address', line);
    } else {
      if (y < 60) break;
      page.drawText(line, { x: left + 160, y, size: 10, font: regular, color: rgb(0.1, 0.1, 0.1) });
      y -= lineHeight;
    }
  }
  drawRow('Ward (old BBMP)', data.wardName);
  drawRow('Zone', data.zoneName);
  drawRow('Health Office (MOH)', data.mohName);
  if (data.gba) {
    drawRow('Corporation (GBA)', data.gba.corporationName);
    drawRow('Zone (GBA)', data.gba.zoneName);
    drawRow('Ward (GBA)', `${data.gba.wardNo} - ${data.gba.wardName}`);
  }

  drawTitle('Trade Classification & Fees');
  for (const t of data.trades) {
    if (y < 60) break;
    const tradeText = [t.tradeMajorName, t.tradeMinorName, t.tradeSubName].filter(Boolean).join(' > ');
    page.drawText(tradeText, { x: left, y, size: 9, font: regular, color: rgb(0.15, 0.15, 0.15) });
    page.drawText(`Rs. ${t.tradeFee?.toLocaleString('en-IN') ?? '0'}`, {
      x: width - 120, y, size: 9, font: regular, color: rgb(0.15, 0.15, 0.15)
    });
    y -= lineHeight;
  }
  y -= 4;
  drawRow('Total Licence Fee', `Rs. ${data.totalFee?.toLocaleString('en-IN') ?? '0'}`);
  if (data.amountPaid != null) {
    drawRow('Amount Paid', `Rs. ${data.amountPaid.toLocaleString('en-IN')}`);
  }

  if (documents.length > 0) {
    drawTitle('Attached Documents');
    for (let i = 0; i < documents.length; i++) {
      if (y < 60) break;
      page.drawText(`${i + 1}. ${documents[i].documentName}`, {
        x: left, y, size: 10, font: regular, color: rgb(0.15, 0.15, 0.15)
      });
      y -= lineHeight;
    }
  }

  // Footer
  page.drawText(`Generated on ${new Date().toLocaleString('en-IN')}`, {
    x: left, y: 30, size: 8, font: regular, color: rgb(0.5, 0.5, 0.5)
  });

  // --- Merge attached PDFs ---
  for (const doc of documents) {
    try {
      const bytes = await doc.blob.arrayBuffer();
      const ext = detectFileType(new Uint8Array(bytes));
      if (ext === 'pdf') {
        const docPdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const copiedPages = await merged.copyPages(docPdf, docPdf.getPageIndices());
        for (const p of copiedPages) {
          merged.addPage(p);
        }
      } else {
        // Non-PDF (image): embed on a new page
        const imgPage = merged.addPage([595.28, 841.89]);
        imgPage.drawText(doc.documentName, {
          x: 50, y: 841.89 - 40, size: 12, font: bold, color: rgb(0.1, 0.1, 0.4)
        });
        try {
          let image;
          if (ext === 'png') {
            image = await merged.embedPng(bytes);
          } else {
            image = await merged.embedJpg(bytes);
          }
          const maxW = 495;
          const maxH = 740;
          const scale = Math.min(maxW / image.width, maxH / image.height, 1);
          imgPage.drawImage(image, {
            x: 50, y: 841.89 - 60 - image.height * scale,
            width: image.width * scale, height: image.height * scale
          });
        } catch {
          imgPage.drawText('(Image could not be embedded)', {
            x: 50, y: 841.89 - 80, size: 10, font: regular, color: rgb(0.6, 0.2, 0.2)
          });
        }
      }
    } catch {
      // Skip documents that can't be loaded
    }
  }

  const pdfBytes = await merged.save();
  const byteCopy = new Uint8Array(pdfBytes.byteLength);
  byteCopy.set(pdfBytes);
  return new Blob([byteCopy.buffer], { type: 'application/pdf' });
}

function detectFileType(bytes: Uint8Array): 'pdf' | 'png' | 'jpg' | 'unknown' {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
    return 'pdf';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47)
    return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF)
    return 'jpg';
  return 'unknown';
}

function wrapText(text: string, font: any, fontSize: number, maxWidth: number): string[] {
  if (!text) return ['—'];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (font.widthOfTextAtSize(test, fontSize) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : ['—'];
}
