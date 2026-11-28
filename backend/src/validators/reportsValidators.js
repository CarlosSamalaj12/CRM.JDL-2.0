import { z } from 'zod';

export const menuItemsQuerySchema = z.object({
  ids: z.string().max(20000, 'Parámetro ids demasiado extenso').optional().default(''),
});

export function parseMenuEventIds(idsParam) {
  const raw = String(idsParam ?? '').trim();
  if (!raw) return [];
  const unique = new Set();
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}
