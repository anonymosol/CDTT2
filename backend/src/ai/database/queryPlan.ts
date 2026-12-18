import { z } from 'zod';
import { ApiError } from '../../errors';

const queryTargetSchema = z.enum([
  'games',
  'mechanics',
  'game_mechanics',
  'rule_documents',
  'rule_chunks',
]);

const filtersSchema = z.object({
  gameId: z.string().trim().min(1).max(100).optional(),
  gameName: z.string().trim().min(1).max(200).optional(),
  mechanicName: z.string().trim().min(1).max(120).optional(),
  searchText: z.string().trim().min(1).max(200).optional(),
  genre: z.string().trim().min(1).max(40).optional(),
  players: z.number().int().min(1).max(20).optional(),
  maxDuration: z.number().int().min(1).max(1440).optional(),
}).strict();

const supportedPlanSchema = z.object({
  supported: z.literal(true),
  target: queryTargetSchema,
  filters: filtersSchema.default({}),
  limit: z.number().int().min(1).max(20).default(10),
}).strict().superRefine((plan, context) => {
  if (
    plan.filters.mechanicName !== undefined &&
    plan.target !== 'mechanics' &&
    plan.target !== 'game_mechanics'
  ) {
    context.addIssue({
      code: 'custom',
      path: ['filters', 'mechanicName'],
      message: 'Mechanic filters require a mechanics target.',
    });
  }
});

export const databaseQueryPlanSchema = z.discriminatedUnion('supported', [
  supportedPlanSchema,
  z.object({
    supported: z.literal(false),
    reason: z.string().trim().min(1).max(240),
  }).strict(),
]);

export type SupportedDatabaseQueryPlan = z.infer<typeof supportedPlanSchema>;
export type DatabaseQueryPlan = z.infer<typeof databaseQueryPlanSchema>;

export type BuiltDatabaseQuery = {
  text: string;
  values: unknown[];
};

const queryDefinitions = {
  games: {
    select: `g.id, g.name, g.min_players AS "minPlayers",
      g.max_players AS "maxPlayers", g.min_play_time AS "minPlayTime",
      g.max_play_time AS "maxPlayTime", g.weight, g.genres, g.description,
      g.source_url AS "sourceUrl"`,
    from: 'games g',
    baseConditions: ["g.status = 'published'"],
    search: "(g.name ILIKE {value} OR g.description ILIKE {value} OR array_to_string(g.genres, ' ') ILIKE {value})",
    orderBy: 'g.name, g.id',
  },
  mechanics: {
    select: `m.id, m.name, m.description, g.id AS "gameId",
      g.name AS "gameName", gm.is_primary AS "isPrimary", gm.sort_order AS "sortOrder"`,
    from: `mechanics m
      JOIN game_mechanics gm ON gm.mechanic_id = m.id
      JOIN games g ON g.id = gm.game_id`,
    baseConditions: ["g.status = 'published'"],
    search: '(m.name ILIKE {value} OR m.description ILIKE {value})',
    orderBy: 'm.name, g.name, m.id, g.id',
  },
  game_mechanics: {
    select: `g.id AS "gameId", g.name AS "gameName", m.id AS "mechanicId",
      m.name AS "mechanicName", gm.is_primary AS "isPrimary",
      gm.sort_order AS "sortOrder"`,
    from: `game_mechanics gm
      JOIN games g ON g.id = gm.game_id
      JOIN mechanics m ON m.id = gm.mechanic_id`,
    baseConditions: ["g.status = 'published'"],
    search: '(g.name ILIKE {value} OR m.name ILIKE {value})',
    orderBy: 'g.name, gm.sort_order, m.name, g.id, m.id',
  },
  rule_documents: {
    select: `d.id, d.game_id AS "gameId", g.name AS "gameName",
      d.document_key AS "documentKey", d.document_version AS "documentVersion",
      d.file_name AS "fileName", d.source_format AS "sourceFormat",
      d.source_url AS "sourceUrl", d.source_license AS "sourceLicense",
      d.source_checked_on AS "sourceCheckedOn"`,
    from: `rule_documents d
      JOIN games g ON g.id = d.game_id`,
    baseConditions: ["g.status = 'published'", "d.status = 'ingested'", 'd.is_active = true'],
    search: '(d.file_name ILIKE {value} OR d.source_license ILIKE {value})',
    orderBy: 'g.name, d.document_key, d.document_version DESC',
  },
  rule_chunks: {
    select: `c.id, c.game_id AS "gameId", g.name AS "gameName",
      c.rule_document_id AS "ruleDocumentId", d.file_name AS "fileName",
      d.document_version AS "documentVersion", c.section, c.section_title AS "sectionTitle",
      c.page, left(c.content, 1200) AS content`,
    from: `rule_chunks c
      JOIN rule_documents d
        ON d.id = c.rule_document_id AND d.game_id = c.game_id
      JOIN games g ON g.id = c.game_id`,
    baseConditions: ["g.status = 'published'", "d.status = 'ingested'", 'd.is_active = true'],
    search: '(c.section_title ILIKE {value} OR c.content ILIKE {value})',
    orderBy: 'g.name, c.section, c.chunk_index, c.id',
  },
} satisfies Record<
  z.infer<typeof queryTargetSchema>,
  { select: string; from: string; baseConditions: string[]; search: string; orderBy: string }
>;

export function buildDatabaseQuery(plan: SupportedDatabaseQueryPlan): BuiltDatabaseQuery {
  const definition = queryDefinitions[plan.target];
  const values: unknown[] = [];
  const conditions = [...definition.baseConditions];
  const addValue = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };

  const { filters } = plan;
  if (filters.gameId !== undefined) {
    conditions.push(`lower(g.id) = lower(${addValue(filters.gameId)})`);
  }
  if (filters.gameName !== undefined) {
    conditions.push(`g.name ILIKE ${addValue(`%${filters.gameName}%`)}`);
  }
  if (filters.mechanicName !== undefined) {
    conditions.push(`m.name ILIKE ${addValue(`%${filters.mechanicName}%`)}`);
  }
  if (filters.searchText !== undefined) {
    const placeholder = addValue(`%${filters.searchText}%`);
    conditions.push(definition.search.replaceAll('{value}', placeholder));
  }
  if (filters.genre !== undefined) {
    conditions.push(`array_to_string(g.genres, ' ') ILIKE ${addValue(`%${filters.genre}%`)}`);
  }
  if (filters.players !== undefined) {
    const placeholder = addValue(filters.players);
    conditions.push(`g.min_players <= ${placeholder} AND g.max_players >= ${placeholder}`);
  }
  if (filters.maxDuration !== undefined) {
    conditions.push(`g.max_play_time <= ${addValue(filters.maxDuration)}`);
  }

  const limit = addValue(plan.limit);
  return {
    text: `SELECT ${definition.select}
      FROM ${definition.from}
      WHERE ${conditions.join('\n        AND ')}
      ORDER BY ${definition.orderBy}
      LIMIT ${limit}`,
    values,
  };
}

export function parseDatabaseQueryPlan(content: string): DatabaseQueryPlan {
  let candidate: unknown;
  try {
    candidate = JSON.parse(content);
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid query instructions.');
  }
  const parsed = databaseQueryPlanSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an unsupported query plan.');
  }
  return parsed.data;
}
