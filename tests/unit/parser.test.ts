import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectDefaultColumns,
  parseSpreadsheetBuffer,
} from '../../src/core/parser';

const fixturesDir = resolve(import.meta.dirname, '..', '..', 'fixtures');

describe('parser', () => {
  it('parses the fictional CSV fixture preserving headers and row indices', () => {
    const csvBuffer = readFileSync(resolve(fixturesDir, 'alumnos_ficticios.csv'));
    const sheet = parseSpreadsheetBuffer(csvBuffer, 'alumnos_ficticios.csv');

    expect(sheet.headers).toEqual(['Alumno', 'Nota 1Ev', 'Codigo']);
    expect(sheet.rows).toHaveLength(10);
    expect(sheet.rows[0]?.rowIndex).toBe(2);
    expect(sheet.rows[0]?.cells['Alumno']).toBe('García Núñez, María José');
    expect(sheet.rows[0]?.cells['Nota 1Ev']).toBe('8,75');
    expect(sheet.rows[0]?.cells['Codigo']).toBe('NT');
  });

  it('parses the fictional XLSX fixture with identical student and grade values', () => {
    const xlsxBuffer = readFileSync(resolve(fixturesDir, 'alumnos_ficticios.xlsx'));
    const sheet = parseSpreadsheetBuffer(xlsxBuffer, 'alumnos_ficticios.xlsx');

    expect(sheet.headers).toEqual(['Alumno', 'Nota 1Ev', 'Codigo']);
    expect(sheet.rows).toHaveLength(10);
    expect(sheet.rows[1]?.cells['Alumno']).toBe('Juan Carlos Morales Vega');
    expect(sheet.rows[1]?.cells['Nota 1Ev']).toBe('7.5');
    expect(sheet.rows[6]?.cells['Nota 1Ev']).toBe('');
  });

  it('auto-detects student and grade columns from common Spanish headers', () => {
    const detected = detectDefaultColumns(['Alumno/a', 'Nota 1Ev', 'Código', 'Observaciones']);
    expect(detected.studentColumn).toBe('Alumno/a');
    expect(detected.gradeColumns).toEqual(['Nota 1Ev', 'Código']);
  });

  it('returns null studentColumn when headers do not match known patterns', () => {
    const detected = detectDefaultColumns(['ColA', 'ColB']);
    expect(detected.studentColumn).toBeNull();
    expect(detected.gradeColumns).toEqual([]);
  });
});
