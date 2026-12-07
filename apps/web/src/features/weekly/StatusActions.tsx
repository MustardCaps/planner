import type { StatusFacts, StatusSections } from '@planner/schema';
import { useState } from 'react';
import { ConfirmButton } from '@/components/ConfirmButton';
import { statusHtml, statusMarkdown } from './render';

interface Props {
  projectName: string;
  facts: StatusFacts;
  sections: StatusSections;
  published: boolean;
  canEdit: boolean;
  /** Publishing is checked against the saved copy, so wait until edits have saved. */
  saved: boolean;
  publishing: boolean;
  onPublish: () => void;
  onDelete: () => void;
}

/** Copy as markdown or as email-ready HTML; for a draft, Publish and Delete. */
export function StatusActions(p: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (label: string, text: string, html?: string) => {
    if (html && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(html ?? text);
    }
    setCopied(label);
  };
  const md = () => statusMarkdown(p.projectName, p.facts, p.sections);
  const html = () => statusHtml(p.projectName, p.facts, p.sections);
  const button = 'rounded border border-slate-300 bg-white px-3 py-1 text-sm';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={() => void copy('markdown', md())}>
        Copy as markdown
      </button>
      <button type="button" className={button} onClick={() => void copy('email', md(), html())}>
        Copy for email
      </button>
      {p.canEdit && !p.published && (
        <>
          <button
            type="button"
            disabled={!p.saved || p.publishing}
            title={p.saved ? undefined : 'Wait for your changes to save'}
            onClick={p.onPublish}
            className="rounded bg-accent px-3 py-1 text-sm text-white disabled:opacity-50"
          >
            Publish
          </button>
          <ConfirmButton
            label="Delete draft"
            title="Delete this draft?"
            description="Its text is lost. Nothing has been published."
            confirmLabel="Delete"
            onConfirm={p.onDelete}
          />
        </>
      )}
      <span role="status" className="text-sm text-slate-600">
        {copied ? `Copied as ${copied}` : ''}
      </span>
    </div>
  );
}
