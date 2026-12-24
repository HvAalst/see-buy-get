/**
 * An address as an envelope has it: the street and the number first, the town and the country under them (2026-12-23). A map that
 * writes the house number apart ("12, Moi Avenue, Nairobi") keeps it with its street.
 */
export function addressLines(where: string): { first: string; rest: string } {
  const parts = where.split(',').map((p) => p.trim()).filter(Boolean);
  const head = parts.length > 1 && /^\d+\s?[a-z]?$/i.test(parts[0]) ? 2 : 1;
  return { first: parts.slice(0, head).join(', '), rest: parts.slice(head).join(', ') };
}
