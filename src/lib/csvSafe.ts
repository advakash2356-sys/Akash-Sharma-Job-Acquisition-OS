/** Neutralizes CSV / spreadsheet formula injection (OWASP CSV Injection / CWE-1236).
 *  Prefixes any cell whose first non-whitespace character is =, +, -, @, tab (\t), or carriage return (\r) with a leading single quote ('). */
const FORMULA_START = /^[\s]*[=+\-@\t\r]/;

export function sanitizeFormulaCell(value: unknown): string {
  const s = String(value ?? '');
  return FORMULA_START.test(s) ? `'${s}` : s;
}

export function sanitizeCsvCell(value: unknown): string {
  const safe = sanitizeFormulaCell(value);
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsvCell(value: unknown): string {
  const safe = sanitizeFormulaCell(value).replace(/"/g, '""');
  return `"${safe}"`;
}
