import { config } from './config.js';
import { DbService } from './services/dbService.js';
import { createApp } from './app.js';

async function main() {
  const db = new DbService();
  await db.init();
  const app = createApp(db);

  app.listen(config.port, () => {
    console.log(
      `🎅 Secret Santa 2026 backend running on http://localhost:${config.port} (${config.nodeEnv})`
    );
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
