import { describe, expect, it } from 'vitest';
import type { DomScanResult } from '../../src/adapters/senecaDomAdapter';
import { buildBackupCsv, buildBackupFilename } from '../../src/core/backup';

describe('buildBackupCsv', () => {
  it('exports visible student names and current field values with UTF-8 BOM and RFC 4180 escaping', () => {
    const scan: DomScanResult = {
      mode: 'seneca-table',
      isMockPage: false,
      activeModalStudentId: null,
      availableFields: ['eval1', 'codigo'],
      slots: [
        {
          slotId: 'stu-1',
          domRowIndex: 0,
          displayName: 'García Núñez, María José',
          normalizedName: 'garcia nunez maria jose',
          tokenKey: 'garcia jose maria nunez',
          fields: {
            eval1: { controlType: 'input', currentValue: '8,75' },
            codigo: { controlType: 'select', currentValue: 'NT' },
          },
        },
        {
          slotId: 'stu-2',
          domRowIndex: 1,
          displayName: 'Pérez "Ana" López',
          normalizedName: 'perez ana lopez',
          tokenKey: 'ana lopez perez',
          fields: {
            eval1: { controlType: 'input', currentValue: '' },
            codigo: { controlType: 'select', currentValue: '' },
          },
        },
      ],
    };

    const csv = buildBackupCsv(scan);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\r\n');
    expect(lines).toEqual([
      'Alumno,eval1,codigo',
      '"García Núñez, María José","8,75",NT',
      '"Pérez ""Ana"" López",,',
    ]);
  });

  it('handles empty scan slots gracefully', () => {
    const scan: DomScanResult = {
      mode: 'unsupported',
      isMockPage: false,
      activeModalStudentId: null,
      availableFields: [],
      slots: [],
    };
    expect(buildBackupCsv(scan)).toBe('\uFEFFAlumno');
  });
});

describe('buildBackupFilename', () => {
  it('formats a timestamped local backup filename', () => {
    const fixed = new Date(2026, 11, 31, 18, 5, 9);
    expect(buildBackupFilename(fixed)).toBe('seneca-backup-20261231-180509.csv');
  });
});
