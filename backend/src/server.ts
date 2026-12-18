import { createApp } from './app';
import { env } from './config/env';
import { dbPool } from './db/pool';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Backend đang chạy tại http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: string) {
  console.log(`Nhận ${signal}, đang tắt server...`);
  server.close(() => {
    void dbPool.end()
      .then(() => process.exit(0))
      .catch(() => {
        console.error('Không thể đóng kết nối PostgreSQL sạch sẽ.');
        process.exit(1);
      });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
