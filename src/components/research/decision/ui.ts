import type { KeyboardEvent } from 'react';
import type { Status } from '@/lib/decision/questionSets';
// Shared classes so every decision view keeps the same shapes: 16px cards, 12px tiles, one solid #2563EB action.
export const CARD = 'rounded-2xl border border-border bg-card p-4 md:p-6';
export const TILE = 'rounded-xl border border-border bg-secondary/30 p-3';
export const PRIMARY = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta/90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const OUTLINE = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-transparent px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
/** Selected toggles, chips and cards: subtle fill + 2px blue border, never solid primary. */
export const SELECTED = 'border-2 border-cta bg-cta/10 text-foreground';
export const UNSELECTED = 'border-2 border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50';
export const DOT: Record<Status, string> = { good: 'bg-success', mixed: 'bg-warning', bad: 'bg-destructive', unknown: 'bg-muted-foreground' };
/** Labelled status chip tone; the text carries the meaning, colour only reinforces it. */
export const CHIP: Record<Status, string> = {
  good: 'border-success/50 bg-success/10 text-success',
  mixed: 'border-warning/60 bg-warning/10 text-warning',
  bad: 'border-destructive/50 bg-destructive/10 text-destructive',
  unknown: 'border-border bg-secondary/40 text-muted-foreground',
};

/** Arrow keys move and select within a role="radiogroup" (WAI-ARIA radio pattern). */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
  if (!keys.includes(e.key)) return;
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])'));
  const i = radios.indexOf(document.activeElement as HTMLElement);
  if (i < 0 || !radios.length) return;
  e.preventDefault();
  const next = radios[(i + (keys.indexOf(e.key) < 2 ? 1 : radios.length - 1)) % radios.length];
  next.focus(); next.click();
}
/** Roving tabindex: the checked radio (or the first when none) is the tab stop. */
export const rove = (checked: boolean, index: number, anyChecked: boolean) => (checked || (!anyChecked && index === 0) ? 0 : -1);
