import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const gameSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  players_min: z.coerce.number().int().min(1),
  players_max: z.coerce.number().int().min(1),
  play_time_min: z.coerce.number().int().min(1),
  play_time_max: z.coerce.number().int().min(1),
  weight: z.coerce.number().min(1).max(5),
  genres: z.string(),
  description: z.string(),
  source_url: z.string().url().refine((value) => /^https?:\/\//i.test(value), {
    message: 'source_url must use HTTP or HTTPS',
  }),
}).refine((game) => game.players_min <= game.players_max, {
  message: 'players_min must not exceed players_max',
}).refine((game) => game.play_time_min <= game.play_time_max, {
  message: 'play_time_min must not exceed play_time_max',
});

export type Game = {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  minPlayTime: number;
  maxPlayTime: number;
  weight: number;
  genres: string[];
  description: string;
  sourceUrl: string;
};

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (quoted) {
        quoted = false;
        closedQuote = true;
      } else if (cell.length === 0) {
        quoted = true;
      } else {
        throw new Error('Unexpected quote in game catalog CSV');
      }
    } else if (character === ',' && !quoted) {
      cells.push(cell);
      cell = '';
      closedQuote = false;
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && csv[index + 1] === '\n') index += 1;
      cells.push(cell);
      rows.push(cells);
      cells = [];
      cell = '';
      closedQuote = false;
    } else {
      if (closedQuote) {
        throw new Error('Unexpected character after quoted field in game catalog CSV');
      }
      cell += character;
    }
  }

  if (quoted) {
    throw new Error('Unclosed quoted field in game catalog CSV');
  }
  if (cell.length > 0 || cells.length > 0) {
    cells.push(cell);
    rows.push(cells);
  }
  return rows;
}

export function parseGamesCsv(csv: string): Game[] {
  const [header, ...dataRows] = parseCsv(csv.replace(/^\uFEFF/, '').trimEnd());
  if (!header) return [];
  const headers = header;
  if (new Set(headers).size !== headers.length) {
    throw new Error('Game catalog CSV contains duplicate column names');
  }
  const requiredHeaders = gameSchema.keyof().options;
  for (const header of requiredHeaders) {
    if (!headers.includes(header)) {
      throw new Error(`Game catalog CSV is missing the "${header}" column`);
    }
  }

  const ids = new Set<string>();
  return dataRows
    .filter((cells) => cells.some((cell) => cell.trim().length > 0))
    .map((cells, index) => {
      if (cells.length !== headers.length) {
        throw new Error(`Invalid game catalog row ${index + 2}: expected ${headers.length} columns, received ${cells.length}`);
      }
      const record = Object.fromEntries(headers.map((header, cell) => [header, cells[cell] ?? '']));
      const parsed = gameSchema.safeParse(record);
      if (!parsed.success) {
        const detail = parsed.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join('; ');
        throw new Error(`Invalid game catalog row ${index + 2}: ${detail}`);
      }
      if (ids.has(parsed.data.id)) {
        throw new Error(`Invalid game catalog row ${index + 2}: duplicate game ID "${parsed.data.id}"`);
      }
      ids.add(parsed.data.id);

      return {
        id: parsed.data.id,
        name: parsed.data.name,
        minPlayers: parsed.data.players_min,
        maxPlayers: parsed.data.players_max,
        minPlayTime: parsed.data.play_time_min,
        maxPlayTime: parsed.data.play_time_max,
        weight: parsed.data.weight,
        genres: parsed.data.genres.split(/[;|]/).map((genre) => genre.trim()).filter(Boolean),
        description: parsed.data.description,
        sourceUrl: parsed.data.source_url,
      };
    });
}

export function loadGames(): Game[] {
  const path = join(process.cwd(), '..', 'data', 'games.csv');
  return parseGamesCsv(readFileSync(path, 'utf8'));
}
