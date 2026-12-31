export type TargetMode = 'real' | 'dummy';

/**
 * Non-PII user preferences persisted in extension-scoped localStorage.
 * NEVER store student names, grades, spreadsheets, or DOM snapshots here.
 */
export interface ExtensionPreferences {
  targetMode: TargetMode;
  scaleMode: 'numeric' | 'code';
  minGrade: number;
  maxGrade: number;
  maxDecimals: number;
  decimalSeparator: ',' | '.';
  allowedCodes: string[];
  lastStudentColumn: string;
  lastGradeColumn: string;
  donationPromptDismissed: boolean;
}

export const PREFERENCES_STORAGE_KEY = 'notas_seneca_preferences_v1';

export const DEFAULT_PREFERENCES: ExtensionPreferences = {
  targetMode: 'dummy',
  scaleMode: 'numeric',
  minGrade: 1,
  maxGrade: 10,
  maxDecimals: 2,
  decimalSeparator: ',',
  allowedCodes: ['IN', 'SU', 'BI', 'NT', 'SB'],
  lastStudentColumn: '',
  lastGradeColumn: '',
  donationPromptDismissed: false,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadPreferences(storage: StorageLike = window.localStorage): ExtensionPreferences {
  try {
    const raw = storage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ExtensionPreferences>;

    return {
      targetMode: parsed.targetMode === 'real' ? 'real' : 'dummy',
      scaleMode: parsed.scaleMode === 'code' ? 'code' : 'numeric',
      minGrade:
        typeof parsed.minGrade === 'number' && Number.isFinite(parsed.minGrade) && parsed.minGrade >= 1
          ? parsed.minGrade
          : DEFAULT_PREFERENCES.minGrade,
      maxGrade: typeof parsed.maxGrade === 'number' && Number.isFinite(parsed.maxGrade) ? parsed.maxGrade : DEFAULT_PREFERENCES.maxGrade,
      maxDecimals: typeof parsed.maxDecimals === 'number' && Number.isInteger(parsed.maxDecimals) && parsed.maxDecimals >= 0 ? parsed.maxDecimals : DEFAULT_PREFERENCES.maxDecimals,
      decimalSeparator: parsed.decimalSeparator === '.' ? '.' : ',',
      allowedCodes: Array.isArray(parsed.allowedCodes)
        ? parsed.allowedCodes.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : [...DEFAULT_PREFERENCES.allowedCodes],
      lastStudentColumn: typeof parsed.lastStudentColumn === 'string' ? parsed.lastStudentColumn.slice(0, 60) : '',
      lastGradeColumn: typeof parsed.lastGradeColumn === 'string' ? parsed.lastGradeColumn.slice(0, 60) : '',
      donationPromptDismissed: parsed.donationPromptDismissed === true,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(
  prefs: ExtensionPreferences,
  storage: StorageLike = window.localStorage,
): void {
  const sanitized: ExtensionPreferences = {
    targetMode: prefs.targetMode === 'real' ? 'real' : 'dummy',
    scaleMode: prefs.scaleMode === 'code' ? 'code' : 'numeric',
    minGrade: Math.max(1, prefs.minGrade),
    maxGrade: prefs.maxGrade,
    maxDecimals: prefs.maxDecimals,
    decimalSeparator: prefs.decimalSeparator === '.' ? '.' : ',',
    allowedCodes: prefs.allowedCodes.slice(0, 20),
    lastStudentColumn: prefs.lastStudentColumn.slice(0, 60),
    lastGradeColumn: prefs.lastGradeColumn.slice(0, 60),
    donationPromptDismissed: prefs.donationPromptDismissed === true,
  };
  storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(sanitized));
}
