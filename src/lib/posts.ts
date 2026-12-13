import type { Doc } from './content';

/** "2025-03-31T10:52:45" -> "31/03/2025", the way the old site printed dates. */
export function ddmmyyyy(iso: unknown): string {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export const cardImage = (p: Doc): string | undefined => p.data.featuredImage?.src ?? p.data.seo?.ogImage;
