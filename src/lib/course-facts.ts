// The facts every course and tour shows the same way: on the home panels, the finder results, the swipe
// cards and each course page's head. Text comes from content/data/courses.json as it is.
type Course = {
  duration: string; prices: string[]; places: string[]; availability: string | null;
  calendar: string[]; location: string | null;
};

const soon = (s: string) => /^(in curind|în curând)$/i.test(s.trim());

export const placesText = (c: Course) => c.places.map((p) => p.replace(/^MAX\b/i, 'max')).join(' · ');

/** The calendar as groups: [{ level: 'Level 1', dates: [...] }] or one group without a level. */
export function calendarGroups(c: Course) {
  const out: { level?: string; dates: string[] }[] = [];
  for (const item of c.calendar) {
    if (/^level\b/i.test(item)) out.push({ level: item, dates: [] });
    else {
      if (!out.length) out.push({ dates: [] });
      out[out.length - 1].dates.push(soon(item) ? 'în curând' : item);
    }
  }
  return out;
}

export const calendarText = (c: Course) => {
  const g = calendarGroups(c);
  if (g.length === 1 && !g[0].level && g[0].dates.every((d) => d === 'în curând')) return 'Date în curând';
  return g.map((x) => (x.level ? `${x.level}: ` : '') + x.dates.join(' · ')).join(' · ');
};

/** Rows for a dl.facts: [label, value]. */
export const facts = (c: Course): [string, string][] => [
  ['Durată', c.duration],
  ['Preț', c.prices.join(' · ')],
  ['Locuri', placesText(c)],
  ...(c.availability ? [['Disponibil', c.availability] as [string, string]] : []),
  ['Calendar', calendarText(c)],
  ...(c.location ? [['Locație', c.location] as [string, string]] : []),
];
