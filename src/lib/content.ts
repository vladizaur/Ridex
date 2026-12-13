// Reads the old site's content from content/ (stage 2). Read only.
import { parse } from 'yaml';
import site from '../../content/data/site.json';
import courses from '../../content/data/courses.json';
import home from '../../content/data/home.json';
import team from '../../content/data/team.json';
import partners from '../../content/data/partners.json';
import categories from '../../content/data/categories.json';
import videos from '../../content/data/videos.json';
import forms from '../../content/data/forms.json';

export { site, courses, home, team, partners, categories, videos, forms };

export type Doc = { data: Record<string, any>; body: string; file: string };

const pageFiles = import.meta.glob('../../content/pages/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const postFiles = import.meta.glob('../../content/posts/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function split(raw: string, file: string): Doc {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: raw, file };
  return { data: parse(m[1]) ?? {}, body: m[2], file };
}
const byName = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, raw]) => {
    const name = path.split('/').pop()!.replace(/\.md$/, '');
    return [name, split(raw, name)];
  }));

const pages: Record<string, Doc> = byName(pageFiles);
const postsByName: Record<string, Doc> = byName(postFiles);

export function page(name: string): Doc {
  const d = pages[name];
  if (!d) throw new Error(`content/pages/${name}.md is missing`);
  return d;
}

/** The 5 articles, newest first. */
export const posts: Doc[] = Object.values(postsByName).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
export const post = (slug: string) => posts.find((p) => p.data.slug === slug || p.file === slug);
export const course = (slug: string) => (courses as any[]).find((c) => c.slug === slug);
export const form = (id: string) => (forms as any).wpforms.find((f: any) => f.id === id);
