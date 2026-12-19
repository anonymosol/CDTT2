import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { z } from 'zod';
import { ApiError } from '../../../errors';
import { llmClient } from '../../llm/client';
import { dbPool } from '../../../db/pool';
import { gameCatalogRepository } from '../../../db/gameCatalogRepository';
import {
  activateRuleDocument,
  createOrReuseStagingDocument,
  markRuleDocumentFailed,
} from '../../../db/ruleRepository';
import { env } from '../../../config/env';
import { chunkMarkdown } from '../chunkMarkdown';

const ingestOptionsSchema = z.object({
  gameId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  sourceCheckedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  replace: z.boolean().default(false),
});

export type IngestOptions = z.input<typeof ingestOptionsSchema>;

function isValidDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export async function loadRegisteredSourceLicense(
  gameId: string,
  sourceUrl: string,
): Promise<string> {
  const licensePath = resolve(process.cwd(), '..', 'data', 'LICENSES.md');
  const registry = await readFile(licensePath, 'utf8');
  if (/^(<<<<<<<|=======|>>>>>>>)/m.test(registry)) {
    throw new Error('Resolve merge-conflict markers in data/LICENSES.md before ingesting rules.');
  }

  const expectedFile = `rules/${gameId}.md`;
  const row = registry.split(/\r?\n/).find((line) =>
    line.startsWith('|') && line.includes(expectedFile),
  );
  if (!row) {
    throw new Error(`No reviewed license registry row exists for ${expectedFile}.`);
  }

  const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
  if (cells.length < 5 || !cells[1].includes(expectedFile) || !cells[2].includes(sourceUrl)) {
    throw new Error(`The license registry source does not match ${expectedFile} and its catalog URL.`);
  }

  return `${cells[3]}; Restrictions: ${cells[4]}`;
}

export async function ingestMarkdownRules(rawOptions: IngestOptions) {
  const parsedOptions = ingestOptionsSchema.safeParse(rawOptions);
  if (!parsedOptions.success) {
    throw new Error('Provide a valid game ID, source license and YYYY-MM-DD source check date.');
  }
  const options = parsedOptions.data;
  if (!isValidDate(options.sourceCheckedOn)) {
    throw new Error('The source check date is not a valid calendar date.');
  }
  if (!env.LLM_API_KEY) {
    throw new ApiError(503, 'AI_NOT_CONFIGURED', 'Rules ingestion requires a configured AI provider API key.');
  }

  const game = await gameCatalogRepository.findById(options.gameId);
  if (!game) throw new Error(`Published game "${options.gameId}" does not exist in PostgreSQL.`);
  const sourceLicense = await loadRegisteredSourceLicense(game.id, game.sourceUrl);

  const sourcePath = resolve(process.cwd(), '..', 'data', 'rules', `${options.gameId}.md`);
  const file = await readFile(sourcePath);
  if (file.length === 0 || file.length > 1_000_000) {
    throw new Error('Rules Markdown file must be between 1 byte and 1 MB.');
  }

  let markdown: string;
  try {
    markdown = new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    throw new Error('Rules Markdown must be valid UTF-8.');
  }

  const chunks = chunkMarkdown(markdown);
  if (chunks.length === 0) {
    throw new Error('Rules Markdown contains no numbered or titled sections to ingest.');
  }

  const contentHash = createHash('sha256').update(file).digest('hex');
  const staged = await createOrReuseStagingDocument(
    dbPool,
    game,
    basename(sourcePath),
    contentHash,
    sourceLicense,
    options.sourceCheckedOn,
    options.replace,
  );
  if (staged.alreadyIngested) return staged;

  try {
    const embeddingInputs = chunks.map((chunk) =>
      `${game.name}\n${chunk.sectionTitle}\n${chunk.content}`,
    );
    const embeddings: number[][] = [];
    for (let offset = 0; offset < embeddingInputs.length; offset += 64) {
      embeddings.push(...await llmClient.embedTexts(embeddingInputs.slice(offset, offset + 64)));
    }

    const chunksWithEmbeddings = chunks.map((chunk, index) => ({
      ...chunk,
      id: randomUUID(),
      contentHash: createHash('sha256').update(chunk.content).digest('hex'),
      embedding: embeddings[index],
    }));
    await activateRuleDocument(dbPool, game.id, staged.id, chunksWithEmbeddings);
    return {
      ...staged,
      alreadyIngested: false,
      isActive: true,
      chunkCount: chunks.length,
    };
  } catch (error) {
    await markRuleDocumentFailed(dbPool, staged.id);
    throw error;
  }
}
