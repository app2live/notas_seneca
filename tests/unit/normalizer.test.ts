import { describe, expect, it } from 'vitest';
import {
  buildNameTokenKey,
  normalizeStudentName,
  tokenizeName,
} from '../../src/core/normalizer';

describe('normalizer', () => {
  it('strips accents, trims, collapses whitespace, and lowercases', () => {
    expect(normalizeStudentName('  García   Núñez,  María José  ')).toBe(
      'garcia nunez, maria jose',
    );
  });

  it('normalizes uppercase Spanish names with ñ and diaeresis', () => {
    expect(normalizeStudentName('  PÉREZ   AGÜERO,   IÑIGO  ')).toBe(
      'perez aguero, inigo',
    );
  });

  it('builds the same order-insensitive token key for "Apellidos, Nombre" and "Nombre Apellidos"', () => {
    const senecaOrder = buildNameTokenKey('Morales Vega, Juan Carlos');
    const sheetOrder = buildNameTokenKey('Juan Carlos Morales Vega');
    expect(senecaOrder).toBe(sheetOrder);
    expect(senecaOrder).toBe('carlos juan morales vega');
  });

  it('ignores punctuation and extra spaces when tokenizing', () => {
    expect(tokenizeName('  Fernández-Gómez,  Ana María. ')).toEqual([
      'ana',
      'fernandez',
      'gomez',
      'maria',
    ]);
  });

  it('handles empty or whitespace-only names safely', () => {
    expect(normalizeStudentName('   ')).toBe('');
    expect(buildNameTokenKey('   ')).toBe('');
    expect(tokenizeName('')).toEqual([]);
  });
});
