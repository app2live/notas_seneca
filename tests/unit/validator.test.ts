import { describe, expect, it } from 'vitest';
import type { ColumnMapping, ParsedSheet } from '../../src/core/types';
import { validateGradeValue, validateSheetRows } from '../../src/core/validator';

const numericScale = {
  mode: 'numeric' as const,
  min: 0,
  max: 10,
  maxDecimals: 2,
  decimalSeparator: ',' as const,
};

const codeScale = {
  mode: 'code' as const,
  allowedCodes: ['IN', 'SU', 'BI', 'NT', 'SB'],
};

describe('validator', () => {
  it('accepts numeric grades with decimal comma or dot and formats consistently', () => {
    expect(validateGradeValue('8,75', numericScale)).toEqual({
      ok: true,
      parsed: 8.75,
      formatted: '8,75',
    });
    expect(validateGradeValue('7.5', numericScale)).toEqual({
      ok: true,
      parsed: 7.5,
      formatted: '7,5',
    });
    expect(validateGradeValue('10', numericScale)).toEqual({
      ok: true,
      parsed: 10,
      formatted: '10',
    });
  });

  it('rejects out-of-range, non-numeric, and excessive-decimal grades', () => {
    expect(validateGradeValue('11,5', numericScale).issue).toBe('INVALID_GRADE');
    expect(validateGradeValue('-1', numericScale).issue).toBe('INVALID_GRADE');
    expect(validateGradeValue('8,125', numericScale).issue).toBe('INVALID_GRADE');
    expect(validateGradeValue('abc', numericScale).issue).toBe('INVALID_GRADE');
  });

  it('marks empty grade cells as EMPTY_GRADE', () => {
    expect(validateGradeValue('   ', numericScale).issue).toBe('EMPTY_GRADE');
  });

  it('validates code scales case-insensitively', () => {
    expect(validateGradeValue(' nt ', codeScale)).toEqual({
      ok: true,
      parsed: 'NT',
      formatted: 'NT',
    });
    expect(validateGradeValue('XX', codeScale).issue).toBe('INVALID_GRADE');
  });

  it('flags duplicate students across rows in the same sheet', () => {
    const sheet: ParsedSheet = {
      sheetName: 'Sheet1',
      headers: ['Alumno', 'Nota 1Ev', 'Codigo'],
      rows: [
        {
          rowIndex: 2,
          cells: { Alumno: 'García Núñez, María José', 'Nota 1Ev': '8,75', Codigo: 'NT' },
        },
        {
          rowIndex: 3,
          cells: { Alumno: 'María José García Núñez', 'Nota 1Ev': '9,0', Codigo: 'SB' },
        },
      ],
    };

    const mapping: ColumnMapping = {
      studentColumn: 'Alumno',
      gradeColumns: [
        { sourceColumn: 'Nota 1Ev', targetField: 'eval1', scale: numericScale },
        { sourceColumn: 'Codigo', targetField: 'codigo', scale: codeScale },
      ],
    };

    const rows = validateSheetRows(sheet, mapping);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.issues).toContain('DUPLICATE_STUDENT');
    expect(rows[1]?.issues).toContain('DUPLICATE_STUDENT');
  });
});
