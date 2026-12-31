import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  PREFERENCES_STORAGE_KEY,
  savePreferences,
  type StorageLike,
} from '../../src/sidepanel/preferences';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('preferences (non-PII localStorage)', () => {
  it('defaults to dummy mode and minGrade=1 when storage is empty, corrupted, or has legacy minGrade < 1', () => {
    const storage = createMemoryStorage();
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
    expect(loadPreferences(storage).targetMode).toBe('dummy');
    expect(loadPreferences(storage).minGrade).toBe(1);

    storage.setItem(PREFERENCES_STORAGE_KEY, '{invalid-json');
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);

    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ minGrade: 0 }));
    expect(loadPreferences(storage).minGrade).toBe(1);
  });

  it('persists and reloads non-PII mode and scale preferences', () => {
    const storage = createMemoryStorage();
    savePreferences(
      {
        ...DEFAULT_PREFERENCES,
        targetMode: 'real',
        minGrade: 1,
        maxGrade: 10,
        lastStudentColumn: 'Alumno',
        lastGradeColumn: 'Nota 1Ev',
        donationPromptDismissed: true,
      },
      storage,
    );

    const loaded = loadPreferences(storage);
    expect(loaded.targetMode).toBe('real');
    expect(loaded.minGrade).toBe(1);
    expect(loaded.lastStudentColumn).toBe('Alumno');
    expect(loaded.lastGradeColumn).toBe('Nota 1Ev');
    expect(loaded.donationPromptDismissed).toBe(true);
  });
});
