import { createHash } from 'node:crypto';

export type MarkdownChunk = {
  chunkKey: string;
  chunkIndex: number;
  section: string;
  sectionTitle: string;
  content: string;
};

type Section = {
  section: string;
  sectionTitle: string;
  content: string;
};

const maxChunkCharacters = 900;
const overlapCharacters = 120;

function splitLongParagraph(paragraph: string): string[] {
  const pieces: string[] = [];
  let remaining = paragraph.trim();

  while (remaining.length > maxChunkCharacters) {
    let splitAt = remaining.lastIndexOf(' ', maxChunkCharacters);
    if (splitAt < maxChunkCharacters * 0.5) splitAt = maxChunkCharacters;
    pieces.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) pieces.push(remaining);
  return pieces;
}

function splitSectionContent(section: Section): string[] {
  const paragraphs = section.content
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap(splitLongParagraph);

  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length <= maxChunkCharacters) {
      current = candidate;
      continue;
    }

    if (current) chunks.push(current);
    const overlap = current.slice(-overlapCharacters);
    current = overlap ? `${overlap}\n\n${paragraph}` : paragraph;
  }

  if (current) chunks.push(current);
  return chunks;
}

export function chunkMarkdown(markdown: string): MarkdownChunk[] {
  const sections: Section[] = [];
  let current: Section | undefined;

  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const heading = /^(#{2,})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      if (heading[1].length > 3) {
        throw new Error('Rule Markdown supports numbered section headings up to level 3.');
      }
      if (current) sections.push(current);
      const title = heading[2].trim();
      const anchor = /^(\d+(?:\.\d+)*)(?:\.)?(?:\s|$)/.exec(title)?.[1];
      if (!anchor) {
        throw new Error(`Rule Markdown heading "${title}" must start with a numbered section anchor.`);
      }
      current = {
        section: anchor,
        sectionTitle: title,
        content: '',
      };
    } else if (current) {
      current.content += `${line}\n`;
    }
  }

  if (current) sections.push(current);

  let chunkIndex = 0;
  return sections.flatMap((section) =>
    splitSectionContent(section).map((content) => {
      const chunkKey = createHash('sha256')
        .update(`${section.section}\n${section.sectionTitle}\n${chunkIndex}\n${content}`)
        .digest('hex');
      const chunk = {
        chunkKey,
        chunkIndex,
        section: section.section,
        sectionTitle: section.sectionTitle,
        content,
      };
      chunkIndex += 1;
      return chunk;
    }),
  );
}
