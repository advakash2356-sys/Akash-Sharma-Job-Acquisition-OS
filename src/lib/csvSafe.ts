/** Neutralizes CSV / spreadsheet formula injection (OWASP CSV Injection).
 *  Prefixes any cell starting with =, +, -, @, tab (\t), or carriage return (\r) with a leading single quote ('). */
const FORMULA_START = /^[=+\-@\t\r]/;

export function sanitizeFormulaCell(value: unknown): string {
  const s = String(value ?? '');
  return FORMULA_START.test(s) ? `'${s}` : s;
}

export function toCsvCell(value: unknown): string {
  const safe = sanitizeFormulaCell(value).replace(/"/g, '""');
  return `"${safe}"`;
}
