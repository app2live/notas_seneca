import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';

const fixturesDir = resolve(import.meta.dirname, '..', 'fixtures');
const csvPath = resolve(fixturesDir, 'alumnos_ficticios.csv');
const xlsxPath = resolve(fixturesDir, 'alumnos_ficticios.xlsx');

const csvContent = readFileSync(csvPath, 'utf-8');
const workbook = XLSX.read(csvContent, { type: 'string', raw: true });
const firstSheetName = workbook.SheetNames[0];

if (!firstSheetName) {
  throw new Error('CSV fixture produced no worksheets');
}

const outBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
writeFileSync(xlsxPath, outBuffer);

console.log(`Generated ${xlsxPath} from ${csvPath}`);
