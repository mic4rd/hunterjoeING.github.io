const KEY = 'eroadtrip_scotland_scores_v1';
const MAX_ENTRIES = 10;

export interface ScotlandScoreEntry {
  score: number;
  vehicle: string;
  caravan: string;
  visits: number;
}

type LocalScores = Pick<Storage, 'getItem' | 'setItem'>;

export function readScotlandScores(storage: LocalScores): ScotlandScoreEntry[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((entry): entry is ScotlandScoreEntry => !!entry && Number.isInteger(entry.score)
      && entry.score >= 100 && entry.score <= 1000 && typeof entry.vehicle === 'string'
      && typeof entry.caravan === 'string' && Number.isInteger(entry.visits) && entry.visits >= 0)
      .sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function recordScotlandScore(entry: ScotlandScoreEntry, storage: LocalScores): ScotlandScoreEntry[] {
  const entries = [...readScotlandScores(storage), entry].sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
  try {
    storage.setItem(KEY, JSON.stringify(entries));
  } catch { /* The result is still available for the current page if storage is disabled. */ }
  return entries;
}
