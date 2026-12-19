import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFound } from './middleware/errorHandler';
import { healthRouter } from './routes/health';
import { createGamesRouter } from './routes/games';
import {
  createRecommendationRouter,
  type RecommendationParser,
} from './routes/recommend';
import { createRulesRouter } from './routes/rules';
import { createAssistantRouter } from './routes/assistant';
import { createAccountRouter } from './routes/accounts';
import { answerRules, type RulesAnswerer } from './services/rules';
import {
  answerDatabaseQuestion,
  type DatabaseAssistantAnswerer,
} from './services/databaseAssistant';
import {
  accountRepository,
  type AccountRepository,
} from './db/accountRepository';
import {
  gameCatalogRepository,
  type GameCatalogRepository,
} from './db/gameCatalogRepository';

export function createApp(
  answerer: RulesAnswerer = answerRules,
  databaseAnswerer: DatabaseAssistantAnswerer = answerDatabaseQuestion,
  accounts: AccountRepository = accountRepository,
  catalog: GameCatalogRepository = gameCatalogRepository,
  recommendationParser?: RecommendationParser,
) {
  const app = express();

  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/games', createGamesRouter(catalog));
  app.use('/api/recommend', createRecommendationRouter(catalog, recommendationParser));
  app.use('/api/rules', createRulesRouter(answerer));
  app.use('/api/assistant', createAssistantRouter(databaseAnswerer));
  app.use('/api', createAccountRouter(accounts));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
