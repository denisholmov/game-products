# GameStore — интернет-магазин игр

Fullstack-приложение: **React 19 + Vite** (фронтенд) · **Node.js + Express 5 + Sequelize + PostgreSQL** (бэкенд) · JWT-аутентификация.

## Общая схема

```
┌──────────────────────────── БРАУЗЕР ────────────────────────────┐
│                                                                 │
│  ФРОНТЕНД — React + Vite (localhost:5173)                        │
│                                                                 │
│  Страницы:            Состояние:              Связь с API:      │
│  · Главная (витрина)  · Zustand — токен и     · api.js (axios): │
│  · Каталог+фильтры      юзер в памяти           Bearer-заголовок│
│  · Страница игры      · TanStack Query —      · при 401 →       │
│  · Корзина+оплата       кэш ответов API         авто-refresh и  │
│  · Личный кабинет                               повтор запроса │
│    (заказы, библиотека, избранное, отзывы)                      │
└──────────────────────────────────┬──────────────────────────────┘
                                   │ HTTP /api/v1 (JSON)
                                   │ access token — в заголовке
                                   │ refresh token — в httpOnly-cookie
                                   ▼
┌──────────────────────────── БЭКЕНД ─────────────────────────────┐
│  Node.js + Express (localhost:4000)                             │
│                                                                 │
│  Защита на входе: helmet → CORS → rate-limit → Zod-валидация    │
│                                                                 │
│  Конвейер: routes → controllers → services → Sequelize          │
│                                                                 │
│  Модули: Auth · Каталог · Корзина · Заказы · Библиотека ·       │
│          Избранное · Отзывы · Профиль · Админ                   │
└──────────────────────────────────┬──────────────────────────────┘
                                   │ SQL (параметризованные запросы)
                                   ▼
┌────────────────────────────── БАЗА ─────────────────────────────┐
│  PostgreSQL 17 (Docker, порт 5434)                              │
│  Users · RefreshTokens · Games · Genres · Platforms ·           │
│  CartItems · Orders · OrderItems · WishlistItems · Reviews      │
└─────────────────────────────────────────────────────────────────┘
```

## Как устроена защита (JWT)

```
 Вход / регистрация → сервер выдаёт ДВА токена:

 ┌────────────────────────────┐   ┌──────────────────────────────┐
 │ ACCESS (15 минут)           │   │ REFRESH (30 дней)             │
 │ · хранится в ПАМЯТИ вкладки │   │ · хранится в httpOnly-cookie  │
 │   (не localStorage!)        │   │   (JS не может её прочитать)  │
 │ · шлётся заголовком         │   │ · в БД — только sha256-хеш    │
 │   Authorization: Bearer     │   │ · действует только на         │
 │                             │   │   /api/v1/auth/*              │
 └─────────────┬──────────────┘   └──────────────┬───────────────┘
               │                                 │
   API-запрос → access истёк (401) → POST /auth/refresh
               │                                 │
               │      сервер: проверяет хеш в БД, ГАСИТ старый
               │      refresh и выдаёт НОВУЮ ПАРУ (ротация)
               │                                 │
               │      старый refresh применён повторно?
               │      = он украден → отзыв ВСЕХ сессий юзера
               ▼
        запрос повторяется с новым access — пользователь ничего не замечает

 Что закрыто:
 · XSS — красть нечего: в localStorage пусто, cookie httpOnly
 · CSRF — SameSite=Lax + cookie живёт только на путях /api/v1/auth
 · кража access — он бессилен через 15 минут
 · logout и смена пароля — мгновенный отзыв сессий в БД

 Вокруг этого: bcrypt (cost 12) для паролей · Zod-валидация всех входов ·
 rate-limit на логин (30 попыток / 15 мин с IP) · security-заголовки helmet ·
 CORS только с origin фронта · проверка «владелец ли ресурса» ·
 цены и скидки считает только сервер
```

## Структура репозитория

```
proj-fullstack/
├── server/                 # бэкенд
│   ├── src/
│   │   ├── config.js       # env, секреты, TTL токенов
│   │   ├── db.js           # Sequelize + 11 моделей и связи
│   │   ├── validators.js   # Zod-схемы запросов
│   │   ├── middlewares.js  # auth, роли, rate-limit, ошибки
│   │   ├── services.js     # бизнес-логика (токены, заказы, цены)
│   │   ├── controllers.js  # HTTP-обработчики
│   │   ├── routes.js       # маршруты /api/v1
│   │   ├── app.js          # сборка Express
│   │   ├── server.js       # запуск
│   │   └── seed.js         # тестовые данные
│   ├── test-api.sh         # 44 E2E-проверки API
│   └── README.md           # документация API
│
└── client/                 # фронтенд
    └── src/
        ├── api.js          # axios + interceptors (refresh)
        ├── store.js        # Zustand: accessToken, user
        ├── App.jsx         # роутер + восстановление сессии
        ├── index.css       # тёмная тема, дизайн-система
        ├── components/     # Header, GameCard, ui-примитивы
        └── pages/          # Home, Catalog, Game, Cart,
                            # Profile, Login, Register
```

## Запуск

```bash
# 1. PostgreSQL
docker start gamestore-postgres   # или создать: см. server/README.md

# 2. Бэкенд (http://localhost:4000)
cd server && npm install && npm run seed && npm run dev

# 3. Фронтенд (http://localhost:5173)
cd client && npm install && npm run dev
```

Открыть: http://localhost:5173

Тестовые аккаунты: `admin@gamestore.local / Admin1234` (админ), `user@gamestore.local / User1234`.

Проверка бэкенда целиком: `cd server && bash test-api.sh`.
Документация API: [server/README.md](server/README.md).
