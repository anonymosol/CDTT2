import { dbPool } from '../../../db/pool';
import { ingestMarkdownRules } from './ingestMarkdown';

function requiredOption(args: string[], name: string): string {
  const index = args.indexOf(name);
  const value = index >= 0 ? args[index + 1] : undefined;
  if (!value || value.startsWith('--')) throw new Error(`Missing value for ${name}.`);
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const gameId = args.find((argument) => !argument.startsWith('--'));
  if (!gameId) {
    throw new Error(
      'Usage: npm run rag:ingest -- <gameId> --checked-on YYYY-MM-DD [--replace]',
    );
  }

  const result = await ingestMarkdownRules({
    gameId,
    sourceCheckedOn: requiredOption(args, '--checked-on'),
    replace: args.includes('--replace'),
  });
  if (result.alreadyIngested) {
    console.info(`Already ingested ${gameId} v${result.documentVersion}; active=${result.isActive}.`);
    return;
  }
  if (!('chunkCount' in result)) {
    throw new Error('The rules ingestion did not activate a document version.');
  }
  console.info(
    `Activated ${gameId} rules v${result.documentVersion} with ${result.chunkCount} chunks.`,
  );
}

async function run(): Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : 'Rules ingestion failed.');
    process.exitCode = 1;
  }

  try {
    await dbPool.end();
  } catch {
    console.error('Could not close the PostgreSQL pool cleanly.');
    process.exitCode = 1;
  }
}

void run();
