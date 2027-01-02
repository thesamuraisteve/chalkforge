export interface CommandItem {
  id: string;
  title: string;
  category: 'Tool' | 'Theme' | 'Canvas' | 'Template' | 'Add-On' | 'View' | 'Export';
  keywords?: string;
  shortcut?: string;
  run: () => void;
}

export interface CommandMatch {
  item: CommandItem;
  score: number;
}

/**
 * Lightweight fuzzy scorer: exact/prefix matches score highest, then word-boundary hits,
 * then ordered character subsequence matches.
 */
export function fuzzyScore(haystack: string, needle: string): number {
  const q = needle.trim().toLowerCase();
  if (!q) return 1;
  const target = haystack.toLowerCase();

  if (target === q) return 1000;
  if (target.startsWith(q)) return 800 - target.length * 0.2;

  const idx = target.indexOf(q);
  if (idx >= 0) {
    const prevChar = idx > 0 ? target[idx - 1] : ' ';
    const atBoundary = prevChar === ' ' || prevChar === '-' || prevChar === '/' || prevChar === ':';
    return (atBoundary ? 620 : 480) - idx * 2;
  }

  // Ordered subsequence match
  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let i = 0; i < target.length && qi < q.length; i++) {
    if (target[i] === q[qi]) {
      streak++;
      const prevChar = i > 0 ? target[i - 1] : ' ';
      const boundary = prevChar === ' ' || prevChar === '-' || prevChar === '/';
      score += 18 + streak * 8 + (boundary ? 14 : 0);
      qi++;
    } else {
      streak = 0;
    }
  }
  if (qi < q.length) return 0;
  return Math.max(1, score - (target.length - q.length) * 0.35);
}

export function filterCommands(commands: CommandItem[], query: string): CommandItem[] {
  const q = query.trim();
  if (!q) return commands.slice();

  const matches: CommandMatch[] = [];
  for (const item of commands) {
    const titleScore = fuzzyScore(item.title, q);
    const metaScore = fuzzyScore(`${item.category} ${item.keywords ?? ''} ${item.shortcut ?? ''}`, q) * 0.65;
    const best = Math.max(titleScore, metaScore);
    if (best > 0) {
      matches.push({ item, score: best });
    }
  }
  matches.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return matches.map((m) => m.item);
}
