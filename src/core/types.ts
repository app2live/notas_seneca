export type GradeScaleConfig =
  | {
      mode: 'numeric';
      min: number;
      max: number;
      maxDecimals: number;
      decimalSeparator?: '.' | ',';
    }
  | {
      mode: 'code';
      allowedCodes: string[];
    };

export type MatchStatus = 'green' | 'amber' | 'red';

export type MatchReason =
  | 'EXACT_MATCH'
  | 'AMBIGUOUS_MATCH'
  | 'FUZZY_MATCH'
  | 'STUDENT_NOT_FOUND'
  | 'INVALID_GRADE'
  | 'EMPTY_GRADE'
  | 'DUPLICATE_STUDENT';

export interface ParsedSheet {
  sheetName: string;
  headers: string[];
  rows: Array<{
    rowIndex: number; // 1-based spreadsheet row index (header = 1, first data row = 2)
    cells: Record<string, string>;
  }>;
}

export interface ColumnMapping {
  studentColumn: string;
  gradeColumns: Array<{
    sourceColumn: string;
    targetField: string;
    scale: GradeScaleConfig;
  }>;
}

export interface ImportedRow {
  rowIndex: number;
  rawName: string;
  normalizedName: string;
  tokenKey: string;
  rawGrades: Record<string, string>;
  parsedGrades: Record<string, number | string | null>;
  formattedGrades: Record<string, string>;
  issues: MatchReason[];
}

export interface DomFieldInfo {
  controlType: 'input' | 'select';
  currentValue: string;
  options?: string[];
}

export interface DomStudentSlot {
  slotId: string;
  domRowIndex: number;
  displayName: string;
  normalizedName: string;
  tokenKey: string;
  fields: Record<string, DomFieldInfo>;
}

export interface MatchEntry {
  status: MatchStatus;
  reason: MatchReason;
  sourceRow: ImportedRow;
  targetSlot: DomStudentSlot | null;
  candidates: DomStudentSlot[];
  proposedValues: Record<string, string>;
  approved: boolean;
}

export interface DryRunSummary {
  green: number;
  amber: number;
  red: number;
  total: number;
}

export interface DryRunPlan {
  schemaVersion: '1.0';
  columnMapping: ColumnMapping;
  summary: DryRunSummary;
  entries: MatchEntry[];
}
