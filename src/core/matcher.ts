import { scoreTokenMatch, tokenizeName } from './normalizer';
import type {
  ColumnMapping,
  DomStudentSlot,
  DryRunPlan,
  ImportedRow,
  MatchEntry,
} from './types';

const FUZZY_THRESHOLD = 0.6;

export function buildDryRunPlan(
  rows: ImportedRow[],
  domSlots: DomStudentSlot[],
  mapping: ColumnMapping,
): DryRunPlan {
  const slotsByTokenKey = new Map<string, DomStudentSlot[]>();
  const slotTokens = new Map<string, string[]>();

  for (const slot of domSlots) {
    const existing = slotsByTokenKey.get(slot.tokenKey) ?? [];
    existing.push(slot);
    slotsByTokenKey.set(slot.tokenKey, existing);
    slotTokens.set(slot.slotId, tokenizeName(slot.displayName));
  }

  const entries: MatchEntry[] = rows.map((row) => {
    const exactMatches = row.tokenKey ? (slotsByTokenKey.get(row.tokenKey) ?? []) : [];

    if (row.issues.includes('DUPLICATE_STUDENT')) {
      return {
        status: 'red',
        reason: 'DUPLICATE_STUDENT',
        sourceRow: row,
        targetSlot: null,
        candidates: exactMatches,
        proposedValues: {},
        approved: false,
      };
    }

    if (row.issues.includes('INVALID_GRADE')) {
      return {
        status: 'red',
        reason: 'INVALID_GRADE',
        sourceRow: row,
        targetSlot: null,
        candidates: exactMatches,
        proposedValues: {},
        approved: false,
      };
    }

    if (row.issues.includes('EMPTY_GRADE')) {
      return {
        status: 'red',
        reason: 'EMPTY_GRADE',
        sourceRow: row,
        targetSlot: null,
        candidates: exactMatches,
        proposedValues: {},
        approved: false,
      };
    }

    if (exactMatches.length === 1) {
      return {
        status: 'green',
        reason: 'EXACT_MATCH',
        sourceRow: row,
        targetSlot: exactMatches[0]!,
        candidates: exactMatches,
        proposedValues: { ...row.formattedGrades },
        approved: true,
      };
    }

    if (exactMatches.length > 1) {
      return {
        status: 'amber',
        reason: 'AMBIGUOUS_MATCH',
        sourceRow: row,
        targetSlot: null,
        candidates: exactMatches,
        proposedValues: { ...row.formattedGrades },
        approved: false,
      };
    }

    const rowTokens = tokenizeName(row.rawName);
    const fuzzyCandidates = domSlots
      .map((slot) => ({
        slot,
        score: scoreTokenMatch(rowTokens, slotTokens.get(slot.slotId) ?? []),
      }))
      .filter((item) => item.score >= FUZZY_THRESHOLD)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.slot);

    if (fuzzyCandidates.length > 0) {
      return {
        status: 'amber',
        reason: 'FUZZY_MATCH',
        sourceRow: row,
        targetSlot: null,
        candidates: fuzzyCandidates,
        proposedValues: { ...row.formattedGrades },
        approved: false,
      };
    }

    return {
      status: 'red',
      reason: 'STUDENT_NOT_FOUND',
      sourceRow: row,
      targetSlot: null,
      candidates: [],
      proposedValues: {},
      approved: false,
    };
  });

  const summary = {
    green: entries.filter((e) => e.status === 'green').length,
    amber: entries.filter((e) => e.status === 'amber').length,
    red: entries.filter((e) => e.status === 'red').length,
    total: entries.length,
  };

  return {
    schemaVersion: '1.0',
    columnMapping: mapping,
    summary,
    entries,
  };
}
