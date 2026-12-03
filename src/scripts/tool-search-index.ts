// SPDX-License-Identifier: AGPL-3.0-or-later
// The catalogue search index. The cards carry no search text — that used to be 15 KB of
// data-search attributes on the home page — so the words are fetched once from the same
// /quick-switcher.json the ⌘K palette uses and cached by the service worker.

interface SearchRow {
  id: string;
  name: string;
  category: string;
  group: string;
  short: string;
  blurb: string;
}

let index: Map<string, string> | null = null;

/** What to match a query against for one card: the fetched index, or the card's own text. */
export function haystack(item: HTMLElement): string {
  return index?.get(item.dataset.tool ?? '') ?? (item.textContent ?? '').toLowerCase();
}

/**
 * Fetches the index and calls `onReady` so the current query can be re-applied. A failed fetch
 * leaves the fallback in `haystack` in place, so search degrades rather than breaking.
 */
export async function primeSearchIndex(onReady: () => void): Promise<void> {
  try {
    const response = await fetch('/quick-switcher.json', { credentials: 'same-origin' });
    if (!response.ok) return;
    const rows = (await response.json()) as SearchRow[];
    const next = new Map<string, string>();
    for (const row of rows) {
      next.set(row.id, `${row.name} ${row.category} ${row.group} ${row.short} ${row.blurb}`.toLowerCase());
    }
    index = next;
    onReady();
  } catch {
    // Keyword search still works over the visible text, so there is nothing to report here.
  }
}
