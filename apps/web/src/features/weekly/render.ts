import { formatShortDate } from '@planner/scheduler';
import type { StatusFacts, StatusSections } from '@planner/schema';

const day = (iso: string | null) => (iso ? formatShortDate(iso) : 'no date');
const wd = (n: number | null) =>
  n === null ? null : n === 0 ? 'on baseline' : `${n > 0 ? '+' : '−'}${Math.abs(n)} wd`;

function launchLine(f: StatusFacts): string {
  const forecast =
    f.launch.kind === 'none'
      ? 'no forecast'
      : `${f.launch.kind === 'earliestPossible' ? 'earliest possible ' : ''}${day(f.launch.forecast)}`;
  const parts = [`Launch: ${forecast}`];
  if (f.launch.target) parts.push(`target ${day(f.launch.target)}`);
  const v = wd(f.launch.varianceWd);
  if (v) parts.push(v);
  return parts.join(', ');
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const SECTIONS: [keyof StatusSections, string][] = [
  ['highlights', 'Highlights'],
  ['lowlights', 'Lowlights'],
  ['asks', 'Asks'],
];

/** The status as markdown, for pasting into chat tools and documents. */
export function statusMarkdown(project: string, f: StatusFacts, s: StatusSections): string {
  const out = [`## ${project}: week of ${day(f.weekOf)}`, ''];
  out.push(`**Health:** ${f.health ?? 'unknown'}${f.healthReason ? ` (${f.healthReason})` : ''}`);
  out.push(launchLine(f));
  if (f.percentComplete !== null) out.push(`Progress: ${Math.round(f.percentComplete)}% complete`);
  if (f.milestones.length > 0) {
    out.push('', '**Milestones**');
    for (const m of f.milestones)
      out.push(
        `- ${m.code} ${m.name}: ${m.kind === 'none' ? 'no forecast' : day(m.forecast)}${wd(m.variance) ? `, ${wd(m.variance)}` : ''}`,
      );
  }
  for (const [key, title] of SECTIONS) {
    const text = lines(s[key]);
    if (text.length > 0) out.push('', `**${title}**`, ...text.map((l) => `- ${l}`));
  }
  return out.join('\n');
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The same status as simple HTML that email clients keep when pasted. */
export function statusHtml(project: string, f: StatusFacts, s: StatusSections): string {
  const ul = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const parts = [
    `<h2>${esc(project)}: week of ${esc(day(f.weekOf))}</h2>`,
    `<p><strong>Health:</strong> ${esc(f.health ?? 'unknown')}${f.healthReason ? ` (${esc(f.healthReason)})` : ''}<br>${esc(launchLine(f))}</p>`,
  ];
  if (f.milestones.length > 0)
    parts.push(
      '<p><strong>Milestones</strong></p>',
      ul(
        f.milestones.map(
          (m) =>
            `${m.code} ${m.name}: ${m.kind === 'none' ? 'no forecast' : day(m.forecast)}${wd(m.variance) ? `, ${wd(m.variance)}` : ''}`,
        ),
      ),
    );
  for (const [key, title] of SECTIONS) {
    const text = lines(s[key]);
    if (text.length > 0) parts.push(`<p><strong>${title}</strong></p>`, ul(text));
  }
  return parts.join('\n');
}
