# GameStore API

Бэкенд интернет-магазина игр: Node.js + Express 5 + Sequelize + PostgreSQL, JWT-аутентификация с ротацией refresh-токенов.

## Запуск

```bash
# 1. PostgreSQL (например, в Docker)
docker run -d --name gamestore-postgres \
  -e POSTGRES_USER=gamestore -e POSTGRES_PASSWORD=gamestore_secret -e POSTGRES_DB=gamestore \
  -p 5434:5432 postgres:17-alpine

# 2. Настройки
cp .env.example .env   # заполнить JWT-секреты (>= 32 символов)

# 3. Зависимости, тестовые данные, старт
npm install
npm run seed           # 12 игр, жанры, платформы, 2 пользователя
npm run dev            # http://localhost:4000/api/v1
```

Тестовые аккаунты после сидера:
- админ: `admin@gamestore.local` / `Admin1234`
- пользователь: `user@gamestore.local` / `User1234`

Проверка API целиком: `bash test-api.sh` (44 сценария).

## Структура

```
src/
├── config.js        # env, секреты, TTL токенов
├── db.js            # Sequelize + все модели и связи
├── validators.js    # Zod-схемы запросов
├── middlewares.js   # auth, роли, валидация, rate-limit, ошибки
├── services.js      # бизнес-логика
├── controllers.js   # HTTP-обработчики
├── routes.js        # маршруты
├── app.js           # сборка Express
├── server.js        # запуск
└── seed.js          # тестовые данные
```

## Форматы

Успех: `{ "data": ... }` · Ошибка: `{ "error": { "code", "message", "details?" } }`

Коды: `400` валидация · `401` не авторизован · `403` нет прав · `404` не найдено · `409` конфликт · `429` rate-limit

## Аутентификация

- **Access token** (JWT, 15 мин) — в теле ответа, фронт хранит в памяти и шлёт заголовком `Authorization: Bearer <token>`.
- **Refresh token** (JWT, 30 дней) — в httpOnly-cookie (`path=/api/v1/auth`, `SameSite=Lax`, `Secure` в проде). В БД хранится только sha256-хеш.
- `POST /auth/refresh` — ротация: старый токен гасится, выдаётся новая пара. Повторное использование старого токена = признак кражи → отзыв всех сессий пользователя.
- После смены пароля все сессии отзываются.

## Эндпоинты (базовый путь `/api/v1`)

### Auth
| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/auth/register` | все | `{ email, username, password }` → `{ user, accessToken }` + cookie |
| POST | `/auth/login` | все | `{ email, password }` → `{ user, accessToken }` + cookie |
| POST | `/auth/refresh` | cookie | Ротация → `{ user, accessToken }` |
| POST | `/auth/logout` | cookie | Отзыв refresh-токена |
| GET | `/auth/me` | user | Текущий пользователь |

Пароль: 8+ символов, буква + цифра. Rate-limit на register/login: 30 запросов / 15 мин с IP.

### Каталог (публично)
| Метод | Путь | Описание |
|---|---|---|
| GET | `/games` | Список. Query: `search, genre, platform, minPrice, maxPrice, sort (newest\|price_asc\|price_desc\|rating\|popular), page, limit` |
| GET | `/games/featured` | Подборки: `?type=new\|top\|discount&limit=8` |
| GET | `/games/:slug` | Карточка игры с жанрами, платформами, скриншотами |
| GET | `/games/:id/reviews` | Отзывы игры (`?page=`) |
| GET | `/genres` | Жанры |
| GET | `/platforms` | Платформы |

Игра в ответе: `price` (базовая), `discountPercent`, `finalPrice` (со скидкой, считает сервер), `rating`, `reviewsCount`, `genres[]`, `platforms[]`.

### Корзина (user)
| Метод | Путь | Описание |
|---|---|---|
| GET | `/cart` | Корзина: `items[]`, `total`, `totalBase`, `discount` |
| POST | `/cart/items` | `{ gameId }` → 409 если уже в корзине или куплена |
| DELETE | `/cart/items/:gameId` | Удалить |

### Заказы и библиотека (user)
| Метод | Путь | Описание |
|---|---|---|
| POST | `/orders` | `{ paymentMethod: card\|sbp\|paypal }` — заказ из корзины (mock-оплата, статус `paid`), корзина очищается |
| GET | `/orders` | Мои заказы |
| GET | `/orders/:id` | Детали заказа (только свой) |
| GET | `/library` | Купленные игры (уникальные из оплаченных заказов) |

Цена фиксируется в `OrderItem.priceAtPurchase` — изменение цены игры не ломает историю.

### Избранное (user)
| Метод | Путь | Описание |
|---|---|---|
| GET | `/wishlist` | Список |
| POST | `/wishlist` | `{ gameId }` |
| DELETE | `/wishlist/:gameId` | Удалить |

### Профиль (user)
| Метод | Путь | Описание |
|---|---|---|
| GET | `/users/me` | Профиль |
| PATCH | `/users/me` | `{ username?, avatarUrl? }` |
| PATCH | `/users/me/password` | `{ currentPassword, newPassword }` → отзыв всех сессий |
| GET | `/users/me/reviews` | Мои отзывы |

### Отзывы
| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/games/:id/reviews` | купивший | `{ rating: 1-5, text }`, один отзыв на игру |
| PATCH | `/reviews/:id` | автор/admin | `{ rating?, text? }` |
| DELETE | `/reviews/:id` | автор/admin | Удаление |

Рейтинг и число отзывов игры пересчитываются автоматически.

### Админ (role=admin)
| Метод | Путь | Описание |
|---|---|---|
| POST | `/admin/games` | Создать игру (`slug` генерируется из title, есть транслит кириллицы) |
| PATCH | `/admin/games/:id` | Обновить игру |
| DELETE | `/admin/games/:id` | Удалить игру |
| GET | `/admin/orders` | Все заказы |
| PATCH | `/admin/orders/:id/status` | `{ status: paid\|cancelled }` |

## Безопасность

- Пароли: bcrypt (cost 12), никогда не возвращаются в API.
- Refresh-токены в БД — только sha256-хеши; ротация с детектом повторного использования.
- Все входные данные валидируются Zod до контроллера.
- SQL-инъекции: только Sequelize (параметризованные запросы).
- helmet (security-заголовки), CORS — только origin фронта с `credentials`.
- Rate-limit: 30/15 мин на auth, 1000/15 мин на остальное API.
- Проверка владения ресурсом: чужой заказ/отзыв недоступны (403/404).
- Цены и скидки считает только сервер.
