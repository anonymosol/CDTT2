export type RuleGame = {
  id: string;
  name: string;
};

export type RuleChunk = {
  id: string;
  gameId: string;
  content: string;
  section: string;
  sectionTitle: string;
  page: number | null;
  source: string;
  sourceUrl: string;
  documentVersion: number;
};

export type RuleCitation = {
  chunkId: string;
  gameId: string;
  source: string;
  sourceUrl: string;
  section: string;
  sectionTitle: string;
  page: number | null;
  snippet: string;
  documentVersion: number;
};

export type RulesAnswer = {
  found: boolean;
  answer: string;
  citations: RuleCitation[];
  reasonCode: 'no_active_rules' | 'evidence_insufficient' | null;
};
