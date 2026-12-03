// SPDX-License-Identifier: AGPL-3.0-or-later
// The catalogue search index. The cards carry no search text — that used to be 15 KB of
// data-search attributes on the home page — so the words are fetched in two steps: the small
// /tool-index.json answers the first keystroke, then /tool-keywords.json brings the blurbs so
// queries like "powerpoint" can find tools whose names never mention it. The service worker
// caches both, so search still works with the network off after the first visit.

/** [id, name, category, group, short] — an array rather than an object to keep the payload small. */
type IndexRow = [string, string, string, string, string];

let index: Map<string, string> | null = null;

/** What to match a query against for one card: the fetched index, or the card's own text. */
export function haystack(item: HTMLElement): string {
  return index?.get(item.dataset.tool ?? '') ?? (item.textContent ?? '').toLowerCase();
}

async function loadJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, { credentials: 'same-origin' });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    // Offline before the worker has cached this file: the caller keeps its fallback.
    return null;
  }
}

/**
 * Fetches the visible-text index and calls `onReady`, then fetches the blurbs and calls it again.
 * Search works after the first call; the second only widens what it can match.
 */
export async function primeSearchIndex(onReady: () => void): Promise<void> {
  const rows = await loadJson<IndexRow[]>('/tool-index.json');
  if (rows) {
    const next = new Map<string, string>();
    for (const row of rows) {
      const [id, name, category, group, short] = row;
      next.set(id, `${name} ${category} ${group} ${short}`.toLowerCase());
    }
    index = next;
    onReady();
  }

  const blurbs = await loadJson<Record<string, string>>('/tool-keywords.json');
  if (!blurbs) return;
  const next = index ?? new Map<string, string>();
  for (const [id, blurb] of Object.entries(blurbs)) {
    next.set(id, `${next.get(id) ?? ''} ${blurb}`.trim().toLowerCase());
  }
  index = next;
  onReady();
}
