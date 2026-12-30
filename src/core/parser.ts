import * as XLSX from 'xlsx';
import { normalizeStudentName } from './normalizer';
import type { ParsedSheet } from './types';

export interface DetectedColumns {
  studentColumn: string | null;
  gradeColumns: string[];
}

const STUDENT_HEADER_PATTERN = /\b(alumn|estudiant|nombre|apellid)\w*/;
const GRADE_HEADER_PATTERN = /\b(nota|calif|eval|codig|media|final|ev\d|1ev|2ev|3ev)\w*/;

export function parseSpreadsheetBuffer(
  data: ArrayBuffer | Uint8Array,
  filename: string,
): ParsedSheet {
  const isCsv = filename.toLowerCase().endsWith('.csv');
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);

  const workbook = isCsv
    ? XLSX.read(new TextDecoder('utf-8').decode(bytes), { type: 'string', raw: true })
    : XLSX.read(bytes, { type: 'array', raw: true });

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { sheetName: '', headers: [], rows: [] };
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    return { sheetName, headers: [], rows: [] };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });

  const rawHeaders = matrix[0];
  if (!rawHeaders || rawHeaders.length === 0) {
    return { sheetName, headers: [], rows: [] };
  }

  const headers = rawHeaders.map((cell, index) => {
    const label = cell == null ? '' : String(cell).trim();
    return label || `Column_${index + 1}`;
  });

  const rows: ParsedSheet['rows'] = [];
  for (let i = 1; i < matrix.length; i += 1) {
    const rawRow = matrix[i] ?? [];
    const cells: Record<string, string> = {};
    let hasAnyValue = false;

    for (let col = 0; col < headers.length; col += 1) {
      const header = headers[col]!;
      const value = rawRow[col] == null ? '' : String(rawRow[col]);
      if (value.trim() !== '') {
        hasAnyValue = true;
      }
      cells[header] = value;
    }

    if (hasAnyValue) {
      rows.push({
        rowIndex: i + 1,
        cells,
      });
    }
  }

  return { sheetName, headers, rows };
}

export function detectDefaultColumns(headers: string[]): DetectedColumns {
  let studentColumn: string | null = null;
  const gradeColumns: string[] = [];

  for (const header of headers) {
    const normalized = normalizeStudentName(header);
    if (!studentColumn && STUDENT_HEADER_PATTERN.test(normalized)) {
      studentColumn = header;
      continue;
    }
    if (GRADE_HEADER_PATTERN.test(normalized)) {
      gradeColumns.push(header);
    }
  }

  return { studentColumn, gradeColumns };
}
