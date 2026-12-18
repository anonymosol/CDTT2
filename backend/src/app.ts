import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFound } from './middleware/errorHandler';
import { loadGames } from './services/gameCatalog';
import { healthRouter } from './routes/health';
import { createGamesRouter } from './routes/games';
import { createRecommendationRouter } from './routes/recommend';
import { createRulesRouter } from './routes/rules';
import { createAssistantRouter } from './routes/assistant';
import { answerRules, type RulesAnswerer } from './services/rules';
import {
  answerDatabaseQuestion,
  type DatabaseAssistantAnswerer,
} from './services/databaseAssistant';

export function createApp(
  games = loadGames(),
  answerer: RulesAnswerer = answerRules,
  databaseAnswerer: DatabaseAssistantAnswerer = answerDatabaseQuestion,
) {
  const app = express();

  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_ORIGIN }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/games', createGamesRouter(games));
  app.use('/api/recommend', createRecommendationRouter(games));
  app.use('/api/rules', createRulesRouter(answerer));
  app.use('/api/assistant', createAssistantRouter(databaseAnswerer));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
