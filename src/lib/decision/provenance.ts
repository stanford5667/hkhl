export type SourceKind = 'provider' | 'calculated' | 'user';
export interface AuditInput { label: string; value: string; kind: SourceKind; source: string; asOf?: string }
export interface AuditStep extends AuditInput { formula?: string }
export interface Audit {
  result: string; rule: string; method: string; verify: string; methodVersion: string; computedAt: string;
  steps: AuditStep[]; rows?: Record<string, string | number>[];
}
export const SOURCE_LABEL: Record<SourceKind, string> = { provider: 'Data provider', calculated: 'Calculated', user: 'You' };
export const UNAVAILABLE = '—';
export function auditCsv(audit: Audit): string {
  const rows = audit.rows?.length ? audit.rows : audit.steps.map(s => ({ ...s }));
  const headers = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const quote = (v: unknown) => {
    const text = String(v ?? '');
    // Avoid spreadsheet formula execution in downloaded user/provider text.
    const safe = /^[=+@\t\r]/.test(text) || /^-\D/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + [headers.map(quote).join(','), ...rows.map(r => headers.map(h => quote(r[h as keyof typeof r])).join(','))].join('\r\n');
}
export function auditSources(audits: Audit[]): AuditInput[] {
  const seen = new Set<string>();
  return audits.flatMap(a => a.steps).filter(s => {
    const key = JSON.stringify([s.label, s.value, s.kind, s.source, s.asOf]);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}