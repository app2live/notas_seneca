export function normalizeStudentName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeName(raw: string): string[] {
  const normalized = normalizeStudentName(raw)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!normalized) {
    return [];
  }

  return normalized.split(' ').filter(Boolean).sort();
}

export function buildNameTokenKey(raw: string): string {
  return tokenizeName(raw).join(' ');
}

export function scoreTokenMatch(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) {
    return 0;
  }

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let shared = 0;

  for (const token of setA) {
    if (setB.has(token)) {
      shared += 1;
    }
  }

  if (shared < 2) {
    return 0;
  }

  const minSize = Math.min(setA.size, setB.size);
  const unionSize = setA.size + setB.size - shared;
  const containment = shared / minSize;
  const jaccard = shared / unionSize;

  return Math.max(jaccard, containment * 0.85);
}
