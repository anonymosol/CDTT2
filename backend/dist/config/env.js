"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = exports.environmentSchema = void 0;
require("dotenv/config");
const zod_1 = require("zod");
exports.environmentSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'test', 'production']).default('development'),
    PORT: zod_1.z.coerce.number().int().min(1).max(65535).default(3000),
    FRONTEND_ORIGIN: zod_1.z.string().url().default('http://localhost:5173'),
    OPENAI_API_KEY: zod_1.z.string().optional(),
    OPENAI_MODEL: zod_1.z.string().min(1).default('gpt-4o-mini'),
    DATABASE_HOST: zod_1.z.string().min(1).default('127.0.0.1'),
    DATABASE_PORT: zod_1.z.coerce.number().int().min(1).max(65535).default(5433),
    DATABASE_NAME: zod_1.z.string().min(1).default('boardgame_advisor'),
    DATABASE_USER: zod_1.z.string().min(1).default('boardgame_app'),
    DATABASE_PASSWORD: zod_1.z.string().optional(),
});
const parsed = exports.environmentSchema.safeParse(process.env);
if (!parsed.success) {
    const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
    throw new Error(`Biến môi trường không hợp lệ:\n${details}`);
}
exports.env = parsed.data;
//# sourceMappingURL=env.js.map