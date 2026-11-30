import type { Status } from '@/lib/decision/questionSets';
// Shared classes so every decision view keeps the same shapes: 16px cards, 12px tiles, one solid #2563EB action.
export const CARD = 'rounded-2xl border border-border bg-card p-4 md:p-6';
export const TILE = 'rounded-xl border border-border bg-secondary/30 p-3';
export const PRIMARY = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta/90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const OUTLINE = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-transparent px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const DOT: Record<Status, string> = { good: 'bg-success', mixed: 'bg-warning', bad: 'bg-destructive', unknown: 'bg-muted-foreground/50' };
