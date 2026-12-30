import { buildNameTokenKey, normalizeStudentName } from './normalizer';
import type {
  ColumnMapping,
  GradeScaleConfig,
  ImportedRow,
  MatchReason,
  ParsedSheet,
} from './types';

export interface GradeValidationResult {
  ok: boolean;
  parsed: number | string | null;
  formatted: string;
  issue?: MatchReason;
}

const NUMERIC_PATTERN = /^-?\d+(?:[.,]\d+)?$/;

export function validateGradeValue(
  raw: string,
  scale: GradeScaleConfig,
): GradeValidationResult {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: false, parsed: null, formatted: '', issue: 'EMPTY_GRADE' };
  }

  if (scale.mode === 'numeric') {
    if (!NUMERIC_PATTERN.test(trimmed)) {
      return { ok: false, parsed: null, formatted: '', issue: 'INVALID_GRADE' };
    }

    const normalizedNum = trimmed.replace(',', '.');
    const decimalPart = normalizedNum.split('.')[1];
    if (decimalPart && decimalPart.length > scale.maxDecimals) {
      return { ok: false, parsed: null, formatted: '', issue: 'INVALID_GRADE' };
    }

    const value = Number(normalizedNum);
    if (!Number.isFinite(value) || value < scale.min || value > scale.max) {
      return { ok: false, parsed: null, formatted: '', issue: 'INVALID_GRADE' };
    }

    const sep = scale.decimalSeparator ?? ',';
    const formatted = String(value).replace('.', sep);
    return { ok: true, parsed: value, formatted };
  }

  const upper = trimmed.toUpperCase();
  const allowed = new Set(scale.allowedCodes.map((code) => code.trim().toUpperCase()));
  if (!allowed.has(upper)) {
    return { ok: false, parsed: null, formatted: '', issue: 'INVALID_GRADE' };
  }

  return { ok: true, parsed: upper, formatted: upper };
}

export function validateSheetRows(
  sheet: ParsedSheet,
  mapping: ColumnMapping,
): ImportedRow[] {
  const rows: ImportedRow[] = sheet.rows.map((row) => {
    const rawName = row.cells[mapping.studentColumn] ?? '';
    const normalizedName = normalizeStudentName(rawName);
    const tokenKey = buildNameTokenKey(rawName);

    const rawGrades: Record<string, string> = {};
    const parsedGrades: Record<string, number | string | null> = {};
    const formattedGrades: Record<string, string> = {};
    const issues = new Set<MatchReason>();

    for (const col of mapping.gradeColumns) {
      const rawVal = row.cells[col.sourceColumn] ?? '';
      rawGrades[col.targetField] = rawVal;

      const result = validateGradeValue(rawVal, col.scale);
      parsedGrades[col.targetField] = result.parsed;
      if (result.ok) {
        formattedGrades[col.targetField] = result.formatted;
      } else if (result.issue) {
        issues.add(result.issue);
      }
    }

    return {
      rowIndex: row.rowIndex,
      rawName,
      normalizedName,
      tokenKey,
      rawGrades,
      parsedGrades,
      formattedGrades,
      issues: [...issues],
    };
  });

  const tokenCounts = new Map<string, number>();
  for (const row of rows) {
    if (!row.tokenKey) continue;
    tokenCounts.set(row.tokenKey, (tokenCounts.get(row.tokenKey) ?? 0) + 1);
  }

  for (const row of rows) {
    if (row.tokenKey && (tokenCounts.get(row.tokenKey) ?? 0) > 1) {
      if (!row.issues.includes('DUPLICATE_STUDENT')) {
        row.issues.push('DUPLICATE_STUDENT');
      }
    }
  }

  return rows;
}
