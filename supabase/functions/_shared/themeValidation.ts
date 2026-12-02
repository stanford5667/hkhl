// Validates AI-written themes: every theme needs ≥2 evidence items whose URLs were in the collected sources.
export type Direction = 'tailwind' | 'headwind' | 'mixed';
export interface Evidence { source_type: string; title: string; url: string; date: string; quote: string }
export interface Theme { title: string; direction: Direction; what: string; watch_for: string; keyword: string; evidence: Evidence[] }

const DIRS = new Set(['tailwind', 'headwind', 'mixed']);
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function validateThemes(raw: unknown, allowedUrls: Set<string>, max = 3): { themes: Theme[]; rejected: { title: string; reason: string }[] } {
  const list = Array.isArray(raw) ? raw : [];
  const themes: Theme[] = [], rejected: { title: string; reason: string }[] = [];
  for (const t of list) {
    const title = str((t as any)?.title);
    const direction = str((t as any)?.direction).toLowerCase();
    if (!title || !str((t as any)?.what) || !str((t as any)?.watch_for)) { rejected.push({ title: title || '(untitled)', reason: 'missing text' }); continue; }
    if (!DIRS.has(direction)) { rejected.push({ title, reason: 'bad direction' }); continue; }
    const seen = new Set<string>();
    const evidence = ((t as any)?.evidence ?? []).filter((e: any) => {
      const url = str(e?.url);
      if (!allowedUrls.has(url) || seen.has(url) || !str(e?.date)) return false;
      seen.add(url); return true;
    }).map((e: any) => ({ source_type: str(e.source_type), title: str(e.title), url: str(e.url), date: str(e.date),
      quote: words(str(e.quote)) <= 25 ? str(e.quote) : str(e.quote).split(/\s+/).slice(0, 25).join(' ') + '…' }));
    if (evidence.length < 2) { rejected.push({ title, reason: 'fewer than 2 cited sources from the collected set' }); continue; }
    themes.push({ title, direction: direction as Direction, what: str((t as any).what), watch_for: str((t as any).watch_for), keyword: str((t as any).keyword), evidence });
    if (themes.length >= max) break;
  }
  return { themes, rejected };
}

/** Case-insensitive count of a phrase in text (deterministic evidence line). */
export function mentionCount(text: string, phrase: string): number {
  const p = phrase.trim().toLowerCase();
  if (p.length < 3) return 0;
  let n = 0, i = 0; const t = text.toLowerCase();
  while ((i = t.indexOf(p, i)) !== -1) { n++; i += p.length; }
  return n;
}
