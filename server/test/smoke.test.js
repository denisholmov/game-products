// Smoke-тесты сервера без БД.
// Поднимаем настоящее Express-приложение на случайном порту и проверяем
// эндпоинты и функции, которые не ходят в PostgreSQL.
// Запуск: npm test (в каталоге server/).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// config.js бросает ошибку при импорте, если секретов нет или они короче
// 32 символов, — поэтому задаём тестовые значения ДО импорта модулей сервера.
// Оператор ||= не перезапишет переменные, если они уже заданы снаружи
// (например, в CI или из локального .env).
process.env.JWT_ACCESS_SECRET ||= 'test-access-secret-0123456789abcdefgh';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret-0123456789abcdefgh';

// Динамический import, а не статический: статические импорты в ESM
// выполняются до любого кода модуля, и config.js упал бы раньше,
// чем мы успели задать переменные окружения.
const { createApp } = await import('../src/app.js');
const { sequelize, finalPrice } = await import('../src/db.js');
const { schemas } = await import('../src/validators.js');

let server;
let baseUrl;

before(async () => {
  // listen(0) — ОС сама выберет свободный порт, поэтому тесты не
  // конфликтуют с уже запущенным dev-сервером на порту 4000
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  // fetch (undici) держит keep-alive соединения открытыми, и без
  // closeAllConnections() server.close() ждал бы их закрытия вечно
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  // Закрываем пул Sequelize, чтобы процесс node --test гарантированно
  // завершился (соединений с БД не было, close() на пустом пуле безопасен)
  await sequelize.close();
});

// ---------- HTTP-эндпоинты ----------

test('GET /api/health возвращает 200 и status ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { data: { status: 'ok' } });
});

test('неизвестный маршрут возвращает 404 NOT_FOUND', async () => {
  const res = await fetch(`${baseUrl}/api/v1/no-such-route`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('GET /api/v1/auth/me без токена возвращает 401 UNAUTHORIZED', async () => {
  // middleware authRequired отклоняет запрос до обращения к БД
  const res = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.code, 'UNAUTHORIZED');
});

test('POST /api/v1/auth/register с невалидным телом возвращает 400', async () => {
  // middleware validate отклоняет тело до обращения к БД:
  // плохой email, username короче 3 символов, пароль без буквы и цифры
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bad', username: 'ab', password: '123' }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'VALIDATION_ERROR');
});

// ---------- Чистые функции и схемы валидации ----------

test('finalPrice считает цену со скидкой и округляет до копеек', () => {
  assert.equal(finalPrice({ price: '3499.00', discountPercent: 30 }), 2449.3);
  assert.equal(finalPrice({ price: '999.99', discountPercent: 0 }), 999.99);
  // 199.99 * 0.85 = 169.9915 — проверяем округление до 169.99
  assert.equal(finalPrice({ price: '199.99', discountPercent: 15 }), 169.99);
});

test('схема register принимает валидные данные', () => {
  const result = schemas.register.safeParse({
    email: 'test@example.com',
    username: 'tester',
    password: 'Passw0rd1',
  });
  assert.equal(result.success, true);
});

test('схема register отклоняет пароль без цифры', () => {
  const result = schemas.register.safeParse({
    email: 'test@example.com',
    username: 'tester',
    password: 'PasswordX',
  });
  assert.equal(result.success, false);
});

test('схема gamesQuery подставляет значения по умолчанию', () => {
  const parsed = schemas.gamesQuery.parse({});
  assert.equal(parsed.sort, 'newest');
  assert.equal(parsed.page, 1);
  assert.equal(parsed.limit, 24);
});
