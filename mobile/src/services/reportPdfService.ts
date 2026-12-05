import { Alert, Platform, Share } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { DiagnosisRecord, FarmReport, UserProfile } from '../types';
import { formatConfidence, formatDate } from '../utils/formatters';

export interface PdfGenerationInput {
  report: FarmReport;
  diagnosis?: DiagnosisRecord | null;
  user?: UserProfile | null;
}

export interface SaveToDeviceResult {
  saved: boolean;
  cancelled?: boolean;
  uri?: string;
}

const REPORTS_SUBDIR = 'agrivision_reports';

function sanitizePdfText(raw: unknown): string {
  const input = String(raw ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B0/g, ' deg ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return input;
}

function escapePdfLiteral(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!word) continue;
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

class PdfPageCanvas {
  private pages: string[][] = [[]];
  private y = 760;

  private currentOps(): string[] {
    return this.pages[this.pages.length - 1];
  }

  private ensureSpace(needed: number) {
    if (this.y - needed < 64) {
      this.pages.push([]);
      this.y = 780;
    }
  }

  addBanner(title: string, subtitle: string) {
    const ops = this.currentOps();
    // Deep Agrivision crop green header box (A4: 595 x 842 pt)
    ops.push('q');
    ops.push('0.106 0.369 0.125 rg');
    ops.push('36 742 523 68 re f');
    ops.push('Q');

    ops.push(
      `BT /F2 20 Tf 1 1 1 rg 52 782 Td (${escapePdfLiteral(sanitizePdfText(title))}) Tj ET`
    );
    ops.push(
      `BT /F1 10 Tf 0.86 0.98 0.90 rg 52 762 Td (${escapePdfLiteral(
        sanitizePdfText(subtitle)
      )}) Tj ET`
    );
    this.y = 720;
  }

  addMetaGrid(rows: [string, string, string, string][]) {
    const rowHeight = 20;
    const totalHeight = rows.length * rowHeight + 8;
    this.ensureSpace(totalHeight + 8);
    const ops = this.currentOps();
    const topY = this.y;

    ops.push('q');
    ops.push('0.945 0.976 0.933 rg');
    ops.push(`36 ${topY - totalHeight} 523 ${totalHeight} re f`);
    ops.push('0.106 0.369 0.125 RG 1 w');
    ops.push(`36 ${topY - totalHeight} 523 ${totalHeight} re S`);
    ops.push('Q');

    let rowY = topY - 17;
    for (const [k1, v1, k2, v2] of rows) {
      ops.push(
        `BT /F2 9 Tf 0.10 0.25 0.13 rg 46 ${rowY} Td (${escapePdfLiteral(
          sanitizePdfText(k1)
        )}) Tj ET`
      );
      ops.push(
        `BT /F1 9 Tf 0.12 0.16 0.14 rg 128 ${rowY} Td (${escapePdfLiteral(
          sanitizePdfText(v1).slice(0, 28)
        )}) Tj ET`
      );
      ops.push(
        `BT /F2 9 Tf 0.10 0.25 0.13 rg 310 ${rowY} Td (${escapePdfLiteral(
          sanitizePdfText(k2)
        )}) Tj ET`
      );
      ops.push(
        `BT /F1 9 Tf 0.12 0.16 0.14 rg 392 ${rowY} Td (${escapePdfLiteral(
          sanitizePdfText(v2).slice(0, 28)
        )}) Tj ET`
      );
      rowY -= rowHeight;
    }

    this.y = topY - totalHeight - 16;
  }

  addSectionHeading(heading: string) {
    this.ensureSpace(34);
    const ops = this.currentOps();
    ops.push(
      `BT /F2 12 Tf 0.106 0.369 0.125 rg 36 ${this.y} Td (${escapePdfLiteral(
        sanitizePdfText(heading)
      )}) Tj ET`
    );
    ops.push('q 0.78 0.87 0.76 RG 0.8 w');
    ops.push(`36 ${this.y - 5} m 559 ${this.y - 5} l S Q`);
    this.y -= 20;
  }

  addKeyValueRows(pairs: [string, string][]) {
    for (const [label, value] of pairs) {
      const wrapped = wrapText(value, 60);
      const lines = wrapped.length > 0 ? wrapped : ['-'];
      this.ensureSpace(lines.length * 14 + 6);
      const ops = this.currentOps();

      ops.push(
        `BT /F2 9.5 Tf 0.20 0.26 0.22 rg 42 ${this.y} Td (${escapePdfLiteral(
          sanitizePdfText(label)
        )}) Tj ET`
      );
      for (let i = 0; i < lines.length; i++) {
        ops.push(
          `BT /F1 9.5 Tf 0.10 0.13 0.11 rg 200 ${this.y - i * 13} Td (${escapePdfLiteral(
            lines[i]
          )}) Tj ET`
        );
      }
      this.y -= lines.length * 13 + 5;
    }
    this.y -= 6;
  }

  addBulletList(headingLabel: string, items: string[]) {
    if (!items || items.length === 0) return;
    this.ensureSpace(28);
    this.currentOps().push(
      `BT /F2 10 Tf 0.12 0.24 0.14 rg 42 ${this.y} Td (${escapePdfLiteral(
        sanitizePdfText(headingLabel)
      )}) Tj ET`
    );
    this.y -= 15;

    for (const item of items.slice(0, 6)) {
      const lines = wrapText(item, 84);
      if (lines.length === 0) continue;
      this.ensureSpace(lines.length * 13 + 4);
      const ops = this.currentOps();
      ops.push(
        `BT /F2 9.5 Tf 0.106 0.369 0.125 rg 46 ${this.y} Td (*) Tj ET`
      );
      for (let i = 0; i < lines.length; i++) {
        ops.push(
          `BT /F1 9.5 Tf 0.13 0.17 0.15 rg 58 ${this.y - i * 13} Td (${escapePdfLiteral(
            lines[i]
          )}) Tj ET`
        );
      }
      this.y -= lines.length * 13 + 4;
    }
    this.y -= 6;
  }

  addFooterNote(text: string) {
    this.ensureSpace(44);
    const ops = this.currentOps();
    ops.push('q 0.80 0.84 0.80 RG 0.6 w');
    ops.push(`36 ${this.y} m 559 ${this.y} l S Q`);
    this.y -= 14;
    const lines = wrapText(text, 95);
    for (const line of lines) {
      this.ensureSpace(14);
      this.currentOps().push(
        `BT /F1 8 Tf 0.38 0.42 0.40 rg 36 ${this.y} Td (${escapePdfLiteral(line)}) Tj ET`
      );
      this.y -= 11;
    }
  }

  buildPdfBytes(): Uint8Array {
    // Add page footers on every page
    const pageCount = this.pages.length;
    for (let idx = 0; idx < pageCount; idx++) {
      this.pages[idx].push(
        `BT /F1 8 Tf 0.42 0.48 0.44 rg 36 28 Td (Generated by Agrivision AI+ Mobile Pathology Engine) Tj ET`
      );
      this.pages[idx].push(
        `BT /F1 8 Tf 0.42 0.48 0.44 rg 500 28 Td (Page ${idx + 1} of ${pageCount}) Tj ET`
      );
    }

    // Object numbering:
    // 1: Catalog
    // 2: Pages
    // 3: Font Helvetica (/F1)
    // 4: Font Helvetica-Bold (/F2)
    // Then pairs per page: Page obj + Content stream obj
    const pageObjIds: number[] = [];
    const objects: string[] = [];

    for (let i = 0; i < pageCount; i++) {
      pageObjIds.push(5 + i * 2);
    }

    objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
        .map((id) => `${id} 0 R`)
        .join(' ')}] /Count ${pageCount} >>\nendobj\n`
    );
    objects.push(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
    );
    objects.push(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    );

    for (let i = 0; i < pageCount; i++) {
      const pageId = 5 + i * 2;
      const contentId = pageId + 1;
      const streamBody = this.pages[i].join('\n');

      objects.push(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
      );
      objects.push(
        `${contentId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\nendobj\n`
      );
    }

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += obj;
    }

    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    return asciiBytes(pdf);
  }
}

/**
 * Assemble standards-compliant PDF 1.4 bytes for any FarmReport + optional DiagnosisRecord.
 */
export function buildDiagnosisPdfBytes({
  report,
  diagnosis,
  user,
}: PdfGenerationInput): Uint8Array {
  const canvas = new PdfPageCanvas();
  const formattedDate = formatDate(report.generatedDate, 'dd MMM yyyy, HH:mm');
  const locationParts = [user?.village, user?.district, user?.state].filter(Boolean);
  const locationLabel = locationParts.length > 0 ? locationParts.join(', ') : 'Maharashtra, India';
  const confidenceVal = diagnosis?.confidence ?? report.confidence ?? 90;
  const confidenceText = formatConfidence(confidenceVal);
  const severityClass = diagnosis?.severity?.severityClass || report.severity || 'moderate';
  const diseasedPct = diagnosis?.severity?.diseasedAreaPercent ?? 25;
  const actionWindow = diagnosis?.severity?.urgencyWindow || 'Within 48 Hours';

  canvas.addBanner(
    'AGRIVISION AI+ OFFICIAL REPORT',
    'Crop Pathology Diagnosis & Integrated Farm Advisory (ICAR Guidelines)'
  );

  canvas.addMetaGrid([
    ['Report ID:', `#${report.id}`, 'Date:', formattedDate],
    ['Farmer:', report.farmerName || user?.fullName || 'Farmer', 'Phone:', user?.phoneNumber || 'Verified App User'],
    ['Crop:', String(report.crop || 'Crop').toUpperCase(), 'Location:', locationLabel],
  ]);

  canvas.addSectionHeading('1. ML Diagnostic Assessment');
  const diagRows: [string, string][] = [
    ['Detected Condition:', report.disease || diagnosis?.diseaseName || 'Crop Disease'],
    ['ML Confidence:', confidenceText],
    ['Assessed Severity:', `${String(severityClass).toUpperCase()} (${diseasedPct}% leaf area affected)`],
    ['Recommended Action Window:', actionWindow],
  ];
  if (diagnosis?.pathogen && diagnosis.pathogen.toLowerCase() !== 'none') {
    diagRows.splice(1, 0, ['Causal Pathogen:', diagnosis.pathogen]);
  }
  if (diagnosis?.ensemble?.models?.length) {
    diagRows.push([
      'ML Engine Pipeline:',
      diagnosis.ensemble.models.map((m) => m.modelName).join(' + '),
    ]);
  }
  canvas.addKeyValueRows(diagRows);

  if (diagnosis?.symptoms && diagnosis.symptoms.length > 0) {
    canvas.addSectionHeading('2. Observed Symptoms & Leaf Findings');
    canvas.addBulletList('Visual Symptoms', diagnosis.symptoms);
  }

  canvas.addSectionHeading('3. Integrated Treatment & Management Plan');
  const rec = diagnosis?.recommendations;
  if (rec) {
    canvas.addKeyValueRows([
      ['Recommended Dosage:', rec.dosage || 'Consult agrochemical label'],
      ['Spray Interval:', `Every ${rec.intervalDays || 10} days`],
    ]);
    canvas.addBulletList('Organic & Bio-Control Options', rec.organic);
    canvas.addBulletList('Chemical Control Options', rec.chemical);
    canvas.addBulletList('Cultural & Field Practices', rec.cultural);
    canvas.addBulletList('Operator Safety & Pre-Harvest', rec.safety);
  } else {
    canvas.addKeyValueRows([
      ['Advisory Action:', 'Follow recommended crop protection spray and inspect field in 48 hours.'],
    ]);
  }

  if (diagnosis?.imageUri && /^https?:\/\//i.test(diagnosis.imageUri)) {
    canvas.addSectionHeading('4. Cloud Evidence Records');
    const evidenceRows: [string, string][] = [['Leaf Photo URL:', diagnosis.imageUri]];
    if (
      diagnosis.explainability?.heatmapUri &&
      /^https?:\/\//i.test(diagnosis.explainability.heatmapUri)
    ) {
      evidenceRows.push(['Grad-CAM Heatmap URL:', diagnosis.explainability.heatmapUri]);
    }
    canvas.addKeyValueRows(evidenceRows);
  }

  canvas.addFooterNote(
    'Disclaimer: This diagnostic report is generated by Agrivision AI+ ML pathology models against ICAR agronomy guidelines. Always verify label dosage with your local Krishi Vigyan Kendra (KVK). Kisan Call Centre Toll-Free Helpline: 1800-180-1551.'
  );

  return canvas.buildPdfBytes();
}

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export const reportPdfService = {
  /**
   * Check whether a local PDF URI already exists on disk.
   */
  hasLocalPdf(pdfUri?: string | null): boolean {
    if (!pdfUri) return false;
    try {
      return new File(pdfUri).exists;
    } catch {
      return false;
    }
  },

  /**
   * Create a real binary `.pdf` file on device storage if missing, or reuse existing one.
   */
  async ensurePdfFile({ report, diagnosis, user }: PdfGenerationInput): Promise<string> {
    if (report.pdfUri && this.hasLocalPdf(report.pdfUri)) {
      return report.pdfUri;
    }

    const reportsDir = new Directory(Paths.document, REPORTS_SUBDIR);
    if (!reportsDir.exists) {
      reportsDir.create({ intermediates: true, idempotent: true });
    }

    const safeId = sanitizeFileName(report.id || `REP_${Date.now()}`);
    const fileName = `Agrivision_Report_${safeId}.pdf`;
    const pdfFile = new File(reportsDir, fileName);
    if (!pdfFile.exists) {
      pdfFile.create({ overwrite: true, intermediates: true });
    }

    const pdfBytes = buildDiagnosisPdfBytes({ report, diagnosis, user });
    await pdfFile.write(pdfBytes);

    return pdfFile.uri;
  },

  /**
   * Share the generated PDF file via the OS Share Sheet so WhatsApp AND all installed apps appear.
   */
  async sharePdfFile(
    pdfUri: string,
    report: FarmReport,
    fallbackText?: string
  ): Promise<void> {
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      await Share.share({
        title: `Agrivision AI+ PDF Report #${report.id}`,
        message:
          fallbackText ||
          `AGRIVISION AI+ ADVISORY REPORT #${report.id}\nFarmer: ${report.farmerName}\nCrop: ${report.crop.toUpperCase()}\nDisease: ${report.disease}\nSeverity: ${report.severity.toUpperCase()}`,
      });
      return;
    }

    await Sharing.shareAsync(pdfUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: `Share Report #${report.id} via WhatsApp or Any App`,
    });
  },

  /**
   * Save PDF directly into user-visible device storage (Android Downloads/Folder or iOS Files).
   */
  async savePdfToDevice(
    pdfUri: string,
    report: FarmReport
  ): Promise<SaveToDeviceResult> {
    const baseName = `Agrivision_Report_${sanitizeFileName(report.id)}`;

    if (Platform.OS === 'android') {
      const initialUri = LegacyFS.StorageAccessFramework.getUriForDirectoryInRoot('Download');
      const permission =
        await LegacyFS.StorageAccessFramework.requestDirectoryPermissionsAsync(initialUri);

      if (!permission.granted) {
        return { saved: false, cancelled: true };
      }

      const fileObj = new File(pdfUri);
      const base64Pdf = await fileObj.base64();
      const targetUri = await LegacyFS.StorageAccessFramework.createFileAsync(
        permission.directoryUri,
        baseName,
        'application/pdf'
      );

      await LegacyFS.writeAsStringAsync(targetUri, base64Pdf, {
        encoding: LegacyFS.EncodingType.Base64,
      });

      Alert.alert(
        'PDF Saved to Device',
        `${baseName}.pdf has been saved to your selected device folder.`
      );
      return { saved: true, uri: targetUri };
    }

    // iOS: Native Share Sheet presents "Save to Files" directly for PDF UTIs
    await Sharing.shareAsync(pdfUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: `Save ${baseName}.pdf to Files`,
    });
    return { saved: true, uri: pdfUri };
  },
};
