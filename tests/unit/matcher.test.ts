import { describe, expect, it } from 'vitest';
import { buildDryRunPlan } from '../../src/core/matcher';
import { buildNameTokenKey, normalizeStudentName } from '../../src/core/normalizer';
import type { ColumnMapping, DomStudentSlot, ParsedSheet } from '../../src/core/types';
import { validateSheetRows } from '../../src/core/validator';

function makeSlot(id: string, domRowIndex: number, displayName: string): DomStudentSlot {
  return {
    slotId: id,
    domRowIndex,
    displayName,
    normalizedName: normalizeStudentName(displayName),
    tokenKey: buildNameTokenKey(displayName),
    fields: {
      eval1: { controlType: 'input', currentValue: '' },
      codigo: {
        controlType: 'select',
        currentValue: '',
        options: ['', 'IN', 'SU', 'BI', 'NT', 'SB'],
      },
    },
  };
}

const mapping: ColumnMapping = {
  studentColumn: 'Alumno',
  gradeColumns: [
    {
      sourceColumn: 'Nota 1Ev',
      targetField: 'eval1',
      scale: { mode: 'numeric', min: 0, max: 10, maxDecimals: 2, decimalSeparator: ',' },
    },
    {
      sourceColumn: 'Codigo',
      targetField: 'codigo',
      scale: { mode: 'code', allowedCodes: ['IN', 'SU', 'BI', 'NT', 'SB'] },
    },
  ],
};

describe('matcher / buildDryRunPlan', () => {
  const domSlots: DomStudentSlot[] = [
    makeSlot('stu-1', 0, 'García Núñez, María José'),
    makeSlot('stu-2', 1, 'Morales Vega, Juan Carlos'),
    makeSlot('stu-3', 2, 'Pérez López, Ana'),
    makeSlot('stu-4', 3, 'Ruiz Sánchez, Alejandro'),
    makeSlot('stu-5', 4, 'Ruiz Sánchez, Alejandro'),
    makeSlot('stu-6', 5, 'Fernández Gómez, Pablo Antonio'),
    makeSlot('stu-7', 6, 'Torres Blanco, Sofía'),
    makeSlot('stu-8', 7, 'Navarro Gil, Hugo'),
    makeSlot('stu-9', 8, 'Delgado Ortiz, Carmen'),
  ];

  it('classifies exact 1-to-1 matches as green and approved by default', () => {
    const sheet: ParsedSheet = {
      sheetName: 'Sheet1',
      headers: ['Alumno', 'Nota 1Ev', 'Codigo'],
      rows: [
        {
          rowIndex: 2,
          cells: { Alumno: 'Juan Carlos Morales Vega', 'Nota 1Ev': '7.5', Codigo: 'NT' },
        },
        {
          rowIndex: 3,
          cells: { Alumno: '  PÉREZ   LÓPEZ,   ANA  ', 'Nota 1Ev': '9,5', Codigo: 'SB' },
        },
      ],
    };

    const validated = validateSheetRows(sheet, mapping);
    const plan = buildDryRunPlan(validated, domSlots, mapping);

    expect(plan.summary).toEqual({ green: 2, amber: 0, red: 0, total: 2 });
    expect(plan.entries[0]?.status).toBe('green');
    expect(plan.entries[0]?.approved).toBe(true);
    expect(plan.entries[0]?.targetSlot?.slotId).toBe('stu-2');
    expect(plan.entries[0]?.proposedValues).toEqual({ eval1: '7,5', codigo: 'NT' });
    expect(plan.entries[1]?.targetSlot?.slotId).toBe('stu-3');
  });

  it('classifies homonyms in DOM as amber (AMBIGUOUS_MATCH) with candidates and approved=false', () => {
    const sheet: ParsedSheet = {
      sheetName: 'Sheet1',
      headers: ['Alumno', 'Nota 1Ev', 'Codigo'],
      rows: [
        {
          rowIndex: 2,
          cells: { Alumno: 'Ruiz Sánchez, Alejandro', 'Nota 1Ev': '6', Codigo: 'BI' },
        },
      ],
    };

    const plan = buildDryRunPlan(validateSheetRows(sheet, mapping), domSlots, mapping);
    const entry = plan.entries[0];

    expect(entry?.status).toBe('amber');
    expect(entry?.reason).toBe('AMBIGUOUS_MATCH');
    expect(entry?.approved).toBe(false);
    expect(entry?.targetSlot).toBeNull();
    expect(entry?.candidates.map((c) => c.slotId)).toEqual(['stu-4', 'stu-5']);
  });

  it('classifies close partial/fuzzy matches as amber (FUZZY_MATCH) requiring manual confirmation', () => {
    const sheet: ParsedSheet = {
      sheetName: 'Sheet1',
      headers: ['Alumno', 'Nota 1Ev', 'Codigo'],
      rows: [
        {
          rowIndex: 2,
          cells: { Alumno: 'Fernandez Gomez, Pablo', 'Nota 1Ev': '5,25', Codigo: 'SU' },
        },
      ],
    };

    const plan = buildDryRunPlan(validateSheetRows(sheet, mapping), domSlots, mapping);
    const entry = plan.entries[0];

    expect(entry?.status).toBe('amber');
    expect(entry?.reason).toBe('FUZZY_MATCH');
    expect(entry?.approved).toBe(false);
    expect(entry?.candidates.map((c) => c.slotId)).toContain('stu-6');
  });

  it('classifies invalid grades, empty grades, missing students, and duplicates as red (approved=false)', () => {
    const sheet: ParsedSheet = {
      sheetName: 'Sheet1',
      headers: ['Alumno', 'Nota 1Ev', 'Codigo'],
      rows: [
        {
          rowIndex: 2,
          cells: { Alumno: 'Torres Blanco, Sofía', 'Nota 1Ev': '11,5', Codigo: 'SB' },
        },
        {
          rowIndex: 3,
          cells: { Alumno: 'Navarro Gil, Hugo', 'Nota 1Ev': '', Codigo: '' },
        },
        {
          rowIndex: 4,
          cells: { Alumno: 'Inventado Ficticio, Nora', 'Nota 1Ev': '8,0', Codigo: 'NT' },
        },
        {
          rowIndex: 5,
          cells: { Alumno: 'García Núñez, María José', 'Nota 1Ev': '8,75', Codigo: 'NT' },
        },
        {
          rowIndex: 6,
          cells: { Alumno: 'García Núñez, María José', 'Nota 1Ev': '9,0', Codigo: 'SB' },
        },
      ],
    };

    const plan = buildDryRunPlan(validateSheetRows(sheet, mapping), domSlots, mapping);
    expect(plan.summary).toEqual({ green: 0, amber: 0, red: 5, total: 5 });
    expect(plan.entries.map((e) => e.reason)).toEqual([
      'INVALID_GRADE',
      'EMPTY_GRADE',
      'STUDENT_NOT_FOUND',
      'DUPLICATE_STUDENT',
      'DUPLICATE_STUDENT',
    ]);
    expect(plan.entries.every((e) => !e.approved)).toBe(true);
  });
});
