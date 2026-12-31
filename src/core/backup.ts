import type { DomScanResult } from '../adapters/senecaDomAdapter';

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Builds a 100% local UTF-8 CSV snapshot of currently visible student grades
 * before executing an automatic batch save.
 */
export function buildBackupCsv(scan: DomScanResult): string {
  const headers = ['Alumno', ...scan.availableFields];
  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const slot of scan.slots) {
    const row = [
      slot.displayName,
      ...scan.availableFields.map((field) => slot.fields[field]?.currentValue ?? ''),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildBackupFilename(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  return `seneca-backup-${stamp}.csv`;
}
