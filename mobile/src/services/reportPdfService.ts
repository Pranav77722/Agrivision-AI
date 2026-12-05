import { Alert, Platform, Share } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { DiagnosisRecord, FarmReport, UserProfile } from '../types';
import { formatConfidence, formatDate } from '../utils/formatters';
import { hasDistinctGradCam, resolveMediaUri } from '../utils/imageUtils';
import { diagnosisService } from './diagnosisService';

export interface PdfJpegImage {
  width: number;
  height: number;
  components: number;
  bytes: Uint8Array;
}

export interface PdfGenerationInput {
  report: FarmReport;
  diagnosis?: DiagnosisRecord | null;
  user?: UserProfile | null;
  originalImage?: PdfJpegImage | null;
  heatmapImage?: PdfJpegImage | null;
}

export interface EnsuredPdfResult {
  pdfUri: string;
  generatedHeatmapUri?: string;
  generatedFocusDescription?: string;
}

export interface SaveToDeviceResult {
  saved: boolean;
  cancelled?: boolean;
  uri?: string;
}

const REPORTS_SUBDIR = 'agrivision_reports';
const PDF_FILE_PREFIX = 'Agrivision_Report_v2_';

function sanitizePdfText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B0/g, ' deg ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

function concatChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array {
  const merged = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return merged;
}

/**
 * Parse width, height, and color components from raw JPEG header frames (SOF0..SOF3).
 */
export function parseJpegImage(bytes: Uint8Array): PdfJpegImage | null {
  if (!bytes || bytes.length < 24) return null;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  let pos = 2;
  while (pos + 4 < bytes.length) {
    if (bytes[pos] !== 0xff) {
      pos += 1;
      continue;
    }
    while (pos < bytes.length && bytes[pos] === 0xff) {
      pos += 1;
    }
    if (pos >= bytes.length) break;
    const marker = bytes[pos];
    pos += 1;

    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break;
      continue;
    }
    if (marker === 0xda) {
      // SOS reached without finding SOF
      break;
    }
    if (pos + 2 > bytes.length) break;

    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > bytes.length) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof && segLen >= 8) {
      const height = (bytes[pos + 3] << 8) | bytes[pos + 4];
      const width = (bytes[pos + 5] << 8) | bytes[pos + 6];
      const components = bytes[pos + 7];
      if (width > 0 && height > 0 && (components === 1 || components === 3)) {
        return { width, height, components, bytes };
      }
      return null;
    }

    pos += segLen;
  }
  return null;
}

function toCloudinaryPdfJpegUrl(url: string): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  if (url.includes('f_jpg,fl_progressive:none')) {
    return url;
  }
  return url.replace(
    '/image/upload/',
    '/image/upload/f_jpg,fl_progressive:none,w_520,h_520,c_limit,q_82/'
  );
}

async function fetchPdfEmbeddableJpeg(
  rawUri?: string | null
): Promise<PdfJpegImage | null> {
  const resolved = resolveMediaUri(rawUri);
  if (!resolved) return null;

  let tempFile: File | null = null;
  try {
    let rawBytes: Uint8Array | null = null;

    if (/^https?:\/\//i.test(resolved)) {
      const fetchUrl = toCloudinaryPdfJpegUrl(resolved);
      const cacheTarget = new File(
        Paths.cache,
        `pdf_img_${Date.now()}_${Math.floor(Math.random() * 10000)}.jpg`
      );
      tempFile = await Promise.race([
        File.downloadFileAsync(fetchUrl, cacheTarget),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Image download timeout')), 12000)
        ),
      ]);
      rawBytes = await tempFile.bytes();
    } else {
      const localFile = new File(resolved);
      if (localFile.exists) {
        rawBytes = await localFile.bytes();
      }
    }

    if (!rawBytes) return null;
    return parseJpegImage(rawBytes);
  } catch (err) {
    console.warn('PDF image fetch notice:', err);
    return null;
  } finally {
    if (tempFile && tempFile.exists) {
      try {
        tempFile.delete();
      } catch {
        // ignore cache cleanup error
      }
    }
  }
}

interface EmbeddedImagePlacement {
  xObjectName: string;
  image: PdfJpegImage;
}

class PdfPageCanvas {
  private pages: string[][] = [[]];
  private pageXObjects: Set<string>[] = [new Set()];
  private images: EmbeddedImagePlacement[] = [];
  private y = 760;

  private currentOps(): string[] {
    return this.pages[this.pages.length - 1];
  }

  private currentXObjects(): Set<string> {
    return this.pageXObjects[this.pageXObjects.length - 1];
  }

  private ensureSpace(needed: number) {
    if (this.y - needed < 64) {
      this.pages.push([]);
      this.pageXObjects.push(new Set());
      this.y = 780;
    }
  }

  private registerImage(image: PdfJpegImage): string {
    const name = `/Im${this.images.length + 1}`;
    this.images.push({ xObjectName: name, image });
    this.currentXObjects().add(name);
    return name;
  }

  addBanner(title: string, subtitle: string) {
    const ops = this.currentOps();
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

  addPhotoComparisonPanel(
    originalImage?: PdfJpegImage | null,
    heatmapImage?: PdfJpegImage | null,
    captionNote?: string
  ) {
    const cards: {
      title: string;
      img?: PdfJpegImage | null;
      tintR: number;
      tintG: number;
      tintB: number;
      borderR: number;
      borderG: number;
      borderB: number;
      fallbackLabel: string;
    }[] = [
      {
        title: 'Original Crop Photo',
        img: originalImage,
        tintR: 0.94,
        tintG: 0.98,
        tintB: 0.94,
        borderR: 0.106,
        borderG: 0.369,
        borderB: 0.125,
        fallbackLabel: 'Leaf photo unavailable offline',
      },
      {
        title: 'Grad-CAM Lesion Heatmap',
        img: heatmapImage,
        tintR: 0.99,
        tintG: 0.95,
        tintB: 0.95,
        borderR: 0.75,
        borderG: 0.18,
        borderB: 0.18,
        fallbackLabel: 'Grad-CAM image pending sync',
      },
    ];

    const panelHeight = 180;
    const captionLines = captionNote ? wrapText(captionNote, 90) : [];
    const totalNeeded = panelHeight + (captionLines.length > 0 ? captionLines.length * 12 + 12 : 12);
    this.ensureSpace(totalNeeded);

    const topY = this.y;
    const cardBottomY = topY - panelHeight;
    const cardWidth = 252;
    const imgBoxW = 236;
    const imgBoxH = 144;

    cards.forEach((card, idx) => {
      const cardX = idx === 0 ? 36 : 307;
      const ops = this.currentOps();

      // Card container background and border
      ops.push('q');
      ops.push(`${card.tintR} ${card.tintG} ${card.tintB} rg`);
      ops.push(`${cardX} ${cardBottomY} ${cardWidth} ${panelHeight} re f`);
      ops.push(`${card.borderR} ${card.borderG} ${card.borderB} RG 0.9 w`);
      ops.push(`${cardX} ${cardBottomY} ${cardWidth} ${panelHeight} re S`);
      ops.push('Q');

      // Card title caption inside bottom footer of frame
      ops.push(
        `BT /F2 9 Tf ${card.borderR} ${card.borderG} ${card.borderB} rg ${cardX + 10} ${
          cardBottomY + 10
        } Td (${escapePdfLiteral(card.title)}) Tj ET`
      );

      const frameX = cardX + 8;
      const frameY = cardBottomY + 28;

      if (card.img) {
        const xObjName = this.registerImage(card.img);
        const aspect = card.img.width / Math.max(1, card.img.height);
        let drawW = imgBoxW;
        let drawH = drawW / aspect;
        if (drawH > imgBoxH) {
          drawH = imgBoxH;
          drawW = drawH * aspect;
        }
        const drawX = frameX + (imgBoxW - drawW) / 2;
        const drawY = frameY + (imgBoxH - drawH) / 2;

        ops.push('q');
        ops.push(`${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm`);
        ops.push(`${xObjName} Do`);
        ops.push('Q');
      } else {
        ops.push('q 0.90 0.93 0.90 rg');
        ops.push(`${frameX} ${frameY} ${imgBoxW} ${imgBoxH} re f Q`);
        ops.push(
          `BT /F1 8.5 Tf 0.38 0.42 0.40 rg ${frameX + 24} ${frameY + 68} Td (${escapePdfLiteral(
            card.fallbackLabel
          )}) Tj ET`
        );
      }
    });

    this.y = cardBottomY - 12;

    if (captionLines.length > 0) {
      for (const line of captionLines.slice(0, 3)) {
        this.ensureSpace(14);
        this.currentOps().push(
          `BT /F1 8.5 Tf 0.25 0.30 0.27 rg 36 ${this.y} Td (${escapePdfLiteral(line)}) Tj ET`
        );
        this.y -= 12;
      }
      this.y -= 6;
    } else {
      this.y -= 4;
    }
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
    const pageCount = this.pages.length;
    for (let idx = 0; idx < pageCount; idx++) {
      this.pages[idx].push(
        `BT /F1 8 Tf 0.42 0.48 0.44 rg 36 28 Td (Generated by Agrivision AI+ Mobile Pathology Engine) Tj ET`
      );
      this.pages[idx].push(
        `BT /F1 8 Tf 0.42 0.48 0.44 rg 500 28 Td (Page ${idx + 1} of ${pageCount}) Tj ET`
      );
    }

    // Object ID layout:
    // 1: Catalog
    // 2: Pages
    // 3: Font /F1 Helvetica
    // 4: Font /F2 Helvetica-Bold
    // 5..4+images.length: Embedded Image XObjects
    // Remaining pairs: Page object + Content stream object
    const imageObjIdMap = new Map<string, number>();
    const firstImageObjId = 5;
    this.images.forEach((entry, idx) => {
      imageObjIdMap.set(entry.xObjectName, firstImageObjId + idx);
    });

    const firstPageObjId = firstImageObjId + this.images.length;
    const pageObjIds: number[] = [];
    for (let i = 0; i < pageCount; i++) {
      pageObjIds.push(firstPageObjId + i * 2);
    }

    const chunks: Uint8Array[] = [];
    const offsets: number[] = [0];
    let totalBytes = 0;

    const pushAscii = (txt: string) => {
      const b = asciiBytes(txt);
      chunks.push(b);
      totalBytes += b.byteLength;
    };

    const beginObj = () => {
      offsets.push(totalBytes);
    };

    pushAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    beginObj();
    pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    beginObj();
    pushAscii(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
        .map((id) => `${id} 0 R`)
        .join(' ')}] /Count ${pageCount} >>\nendobj\n`
    );

    beginObj();
    pushAscii(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
    );

    beginObj();
    pushAscii(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    );

    for (const entry of this.images) {
      const objId = imageObjIdMap.get(entry.xObjectName)!;
      const colorSpace =
        entry.image.components === 1 ? '/DeviceGray' : '/DeviceRGB';
      beginObj();
      pushAscii(
        `${objId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${entry.image.width} /Height ${entry.image.height} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${entry.image.bytes.byteLength} >>\nstream\n`
      );
      chunks.push(entry.image.bytes);
      totalBytes += entry.image.bytes.byteLength;
      pushAscii('\nendstream\nendobj\n');
    }

    for (let i = 0; i < pageCount; i++) {
      const pageId = firstPageObjId + i * 2;
      const contentId = pageId + 1;
      const xObjEntries = Array.from(this.pageXObjects[i])
        .map((name) => `${name} ${imageObjIdMap.get(name)} 0 R`)
        .join(' ');
      const xObjDict = xObjEntries ? ` /XObject << ${xObjEntries} >>` : '';

      beginObj();
      pushAscii(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjDict} >> /Contents ${contentId} 0 R >>\nendobj\n`
      );

      const streamBody = this.pages[i].join('\n');
      beginObj();
      pushAscii(
        `${contentId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\nendobj\n`
      );
    }

    const xrefStart = totalBytes;
    const totalObjects = offsets.length;
    pushAscii(`xref\n0 ${totalObjects}\n`);
    pushAscii('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushAscii(
      `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
    );

    return concatChunks(chunks, totalBytes);
  }
}

/**
 * Assemble standards-compliant PDF 1.4 bytes including embedded Original Photo + Grad-CAM Heatmap.
 */
export function buildDiagnosisPdfBytes({
  report,
  diagnosis,
  user,
  originalImage,
  heatmapImage,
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

  if (originalImage || heatmapImage || diagnosis?.imageUri) {
    canvas.addSectionHeading('1. Crop Photo & Grad-CAM Lesion Visualization');
    canvas.addPhotoComparisonPanel(
      originalImage,
      heatmapImage,
      diagnosis?.explainability?.focusDescription
    );
  }

  canvas.addSectionHeading('2. ML Diagnostic Assessment');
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
    canvas.addSectionHeading('3. Observed Symptoms & Leaf Findings');
    canvas.addBulletList('Visual Symptoms', diagnosis.symptoms);
  }

  canvas.addSectionHeading('4. Integrated Treatment & Management Plan');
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
   * Check whether an up-to-date local v2 PDF URI exists on disk.
   */
  hasLocalPdf(pdfUri?: string | null): boolean {
    if (!pdfUri || !pdfUri.includes(PDF_FILE_PREFIX)) return false;
    try {
      return new File(pdfUri).exists;
    } catch {
      return false;
    }
  },

  /**
   * Create a real binary `.pdf` (including Original & Grad-CAM images) if missing, or reuse existing one.
   */
  async ensurePdfFile({
    report,
    diagnosis,
    user,
  }: PdfGenerationInput): Promise<EnsuredPdfResult> {
    if (report.pdfUri && this.hasLocalPdf(report.pdfUri)) {
      return { pdfUri: report.pdfUri };
    }

    let resolvedDiag = diagnosis || null;
    let generatedHeatmapUri: string | undefined;
    let generatedFocusDescription: string | undefined;

    const originalUri = resolveMediaUri(
      resolvedDiag?.explainability?.originalImageUri || resolvedDiag?.imageUri
    );
    let heatmapUri = resolveMediaUri(resolvedDiag?.explainability?.heatmapUri);

    // If scan lacks a distinct Grad-CAM image, attempt quick on-demand generation for the PDF
    if (resolvedDiag && originalUri && !hasDistinctGradCam(resolvedDiag)) {
      try {
        const gen = await Promise.race([
          diagnosisService.generateGradCamFromUri(originalUri),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Grad-CAM PDF fetch timeout')), 15000)
          ),
        ]);
        heatmapUri = gen.heatmapUri;
        generatedHeatmapUri = gen.heatmapUri;
        generatedFocusDescription = gen.focusDescription;
        resolvedDiag = {
          ...resolvedDiag,
          explainability: {
            ...resolvedDiag.explainability,
            heatmapUri: gen.heatmapUri,
            originalImageUri: originalUri,
            focusDescription: gen.focusDescription,
          },
        };
      } catch (err) {
        console.warn('On-demand Grad-CAM for PDF skipped:', err);
      }
    }

    const distinctHeatmap =
      heatmapUri && heatmapUri !== originalUri ? heatmapUri : undefined;

    const [originalImage, heatmapImage] = await Promise.all([
      fetchPdfEmbeddableJpeg(originalUri),
      distinctHeatmap ? fetchPdfEmbeddableJpeg(distinctHeatmap) : Promise.resolve(null),
    ]);

    const reportsDir = new Directory(Paths.document, REPORTS_SUBDIR);
    if (!reportsDir.exists) {
      reportsDir.create({ intermediates: true, idempotent: true });
    }

    const safeId = sanitizeFileName(report.id || `REP_${Date.now()}`);
    const fileName = `${PDF_FILE_PREFIX}${safeId}.pdf`;
    const pdfFile = new File(reportsDir, fileName);
    if (!pdfFile.exists) {
      pdfFile.create({ overwrite: true, intermediates: true });
    }

    const pdfBytes = buildDiagnosisPdfBytes({
      report,
      diagnosis: resolvedDiag,
      user,
      originalImage,
      heatmapImage,
    });
    await pdfFile.write(pdfBytes);

    return {
      pdfUri: pdfFile.uri,
      generatedHeatmapUri,
      generatedFocusDescription,
    };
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

    await Sharing.shareAsync(pdfUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: `Save ${baseName}.pdf to Files`,
    });
    return { saved: true, uri: pdfUri };
  },
};
