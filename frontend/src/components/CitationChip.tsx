import { useState } from 'react';
import type { Citation } from '../api/types';

interface Props {
  citation: Citation;
  gameName?: string;
}

/** Chip trích dẫn: mở đoạn bằng chứng và nguồn đã lưu cùng rule chunk. */
export default function CitationChip({ citation, gameName }: Props) {
  const [open, setOpen] = useState(false);
  const title = citation.sectionTitle.startsWith(citation.section)
    ? citation.sectionTitle.slice(citation.section.length).replace(/^[.\s]+/, '')
    : citation.sectionTitle;
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="cursor-pointer rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-200"
      >
        {gameName ? `${gameName} · ` : ''}Mục {citation.section} · {title}
      </button>
      {open && (
        <span className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">
          <span className="block">{citation.snippet || '(đoạn trích trống)'}</span>
          <a
            href={citation.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-amber-800 underline"
          >
            Nguồn: {citation.source}
          </a>
        </span>
      )}
    </span>
  );
}
