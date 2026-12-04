import { createApp } from './app.js';
import { config } from './config.js';
import { sequelize } from './db.js';

async function start() {
  await sequelize.authenticate();
  // для разработки таблицы создаются автоматически; в проде — миграции
  await sequelize.sync();
  console.log('PostgreSQL подключён');

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`API запущен: http://localhost:${config.port}/api/v1`);
  });
}

start().catch((err) => {
  console.error('Не удалось запустить сервер:', err);
  process.exit(1);
});
