"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const env_1 = require("./config/env");
const errorHandler_1 = require("./middleware/errorHandler");
const gameCatalog_1 = require("./services/gameCatalog");
const health_1 = require("./routes/health");
const games_1 = require("./routes/games");
const recommend_1 = require("./routes/recommend");
const rules_1 = require("./routes/rules");
function createApp(games = (0, gameCatalog_1.loadGames)()) {
    const app = (0, express_1.default)();
    if (env_1.env.NODE_ENV === 'production') {
        app.set('trust proxy', 1);
    }
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)({ origin: env_1.env.FRONTEND_ORIGIN }));
    app.use(express_1.default.json({ limit: '1mb' }));
    app.use('/api/health', health_1.healthRouter);
    app.use('/api/games', (0, games_1.createGamesRouter)(games));
    app.use('/api/recommend', (0, recommend_1.createRecommendationRouter)(games));
    app.use('/api/rules', rules_1.rulesRouter);
    app.use(errorHandler_1.notFound);
    app.use(errorHandler_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map