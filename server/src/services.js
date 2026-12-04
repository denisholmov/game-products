import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Op, literal } from 'sequelize';
import { config } from './config.js';
import {
  sequelize, User, RefreshToken, Genre, Platform, Game,
  CartItem, WishlistItem, Order, OrderItem, Review, finalPrice, FINAL_PRICE_SQL,
} from './db.js';
import { ApiError } from './middlewares.js';

// ---------- Хелперы ----------

export function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
}

function decorateGame(game) {
  const json = game.toJSON ? game.toJSON() : game;
  const { Genres, Platforms, ...rest } = json;
  return {
    ...rest,
    price: Number(json.price),
    rating: Number(json.rating),
    finalPrice: finalPrice(json),
    genres: Genres ?? [],
    platforms: Platforms ?? [],
  };
}

function decorateReview(review) {
  const json = review.toJSON ? review.toJSON() : review;
  const { User, ...rest } = json;
  return { ...rest, rating: Number(rest.rating), user: User };
}

function decorateOrder(order) {
  const json = order.toJSON ? order.toJSON() : order;
  const { OrderItems, User, ...rest } = json;
  return {
    ...rest,
    total: Number(json.total),
    items: (OrderItems ?? []).map((i) => ({
      id: i.id,
      priceAtPurchase: Number(i.priceAtPurchase),
      game: i.Game,
    })),
    ...(User && { user: User }),
  };
}

const GAME_INCLUDES = [
  { model: Genre, attributes: ['id', 'name', 'slug'], through: { attributes: [] } },
  { model: Platform, attributes: ['id', 'name', 'slug'], through: { attributes: [] } },
];

function slugify(text) {
  const ru = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
    й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
    у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
    э: 'e', ю: 'yu', я: 'ya',
  };
  return text
    .toLowerCase()
    .split('')
    .map((ch) => ru[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);
}

// ---------- Пароли и токены ----------

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, type: 'access' },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl },
  );
}

function signRefreshToken(user, tokenId) {
  return jwt.sign(
    { sub: String(user.id), jti: tokenId, type: 'refresh' },
    config.jwt.refreshSecret,
    { expiresIn: `${config.jwt.refreshTtlDays}d` },
  );
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// создаёт сессию: запись в БД + httpOnly cookie, возвращает access token
export async function createSession(user, res, userAgent) {
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken(user, tokenId);
  const expiresAt = new Date(Date.now() + config.jwt.refreshTtlDays * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    tokenId,
    tokenHash: hashToken(refreshToken),
    userId: user.id,
    userAgent: (userAgent || '').slice(0, 255),
    expiresAt,
  });

  res.cookie(config.refreshCookie.name, refreshToken, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: config.refreshCookie.path,
    maxAge: config.jwt.refreshTtlDays * 24 * 60 * 60 * 1000,
  });

  return signAccessToken(user);
}

export function clearRefreshCookie(res) {
  res.clearCookie(config.refreshCookie.name, { path: config.refreshCookie.path });
}

// ротация: старый refresh гасится, выдаётся новая пара
export async function rotateSession(refreshToken, res, userAgent) {
  if (!refreshToken) throw ApiError.unauthorized('Нет refresh-токена');

  let payload;
  try {
    payload = jwt.verify(refreshToken, config.jwt.refreshSecret);
    if (payload.type !== 'refresh') throw new Error('wrong type');
  } catch {
    clearRefreshCookie(res);
    throw ApiError.unauthorized('Refresh-токен недействителен');
  }

  const record = await RefreshToken.findOne({ where: { tokenId: payload.jti } });

  // повторное использование отозванного/неизвестного токена — признак кражи:
  // гасим все сессии пользователя
  if (!record || record.tokenHash !== hashToken(refreshToken) || record.revokedAt) {
    if (record) {
      await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: record.userId, revokedAt: null } });
    }
    clearRefreshCookie(res);
    throw ApiError.unauthorized('Сессия недействительна, войдите заново');
  }

  if (record.expiresAt < new Date()) {
    clearRefreshCookie(res);
    throw ApiError.unauthorized('Сессия истекла, войдите заново');
  }

  const user = await User.findByPk(record.userId);
  if (!user) {
    clearRefreshCookie(res);
    throw ApiError.unauthorized('Пользователь не найден');
  }

  await record.update({ revokedAt: new Date() });
  const accessToken = await createSession(user, res, userAgent);
  return { user, accessToken };
}

export async function revokeSession(refreshToken) {
  if (!refreshToken) return;
  try {
    const payload = jwt.verify(refreshToken, config.jwt.refreshSecret);
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { tokenId: payload.jti, revokedAt: null } },
    );
  } catch {
    // токен уже невалиден — просто игнорируем
  }
}

export async function revokeAllSessions(userId) {
  await RefreshToken.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });
}

// ---------- Auth ----------

export async function register({ email, username, password }, res, userAgent) {
  const exists = await User.findOne({ where: { email: email.toLowerCase() } });
  if (exists) throw ApiError.conflict('Пользователь с таким email уже существует');

  const user = await User.create({
    email: email.toLowerCase(),
    username,
    passwordHash: await hashPassword(password),
  });

  const accessToken = await createSession(user, res, userAgent);
  return { user: publicUser(user), accessToken };
}

export async function login({ email, password }, res, userAgent) {
  const user = await User.findOne({ where: { email: email.toLowerCase() } });
  // одинаковый ответ и по времени, и по тексту — не раскрываем, что именно неверно
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw ApiError.unauthorized('Неверный email или пароль');
  }

  const accessToken = await createSession(user, res, userAgent);
  return { user: publicUser(user), accessToken };
}

// ---------- Каталог ----------

export async function listGames(query) {
  const { search, genre, platform, minPrice, maxPrice, sort, page, limit } = query;

  const where = {};
  if (search) where.title = { [Op.iLike]: `%${search}%` };
  if (minPrice !== undefined || maxPrice !== undefined) {
    where[Op.and] = [];
    if (minPrice !== undefined) where[Op.and].push(literal(`${FINAL_PRICE_SQL} >= ${Number(minPrice)}`));
    if (maxPrice !== undefined) where[Op.and].push(literal(`${FINAL_PRICE_SQL} <= ${Number(maxPrice)}`));
  }

  const includes = GAME_INCLUDES.map((inc) => ({ ...inc }));
  if (genre) {
    includes[0] = { ...includes[0], required: true, where: { slug: { [Op.in]: genre.split(',') } } };
  }
  if (platform) {
    includes[1] = { ...includes[1], required: true, where: { slug: { [Op.in]: platform.split(',') } } };
  }

  const orderMap = {
    newest: [['releaseDate', 'DESC NULLS LAST'], ['id', 'DESC']],
    price_asc: [literal(`${FINAL_PRICE_SQL} ASC`)],
    price_desc: [literal(`${FINAL_PRICE_SQL} DESC`)],
    rating: [['rating', 'DESC'], ['reviewsCount', 'DESC']],
    popular: [['reviewsCount', 'DESC'], ['rating', 'DESC']],
  };

  const { rows, count } = await Game.findAndCountAll({
    where,
    include: includes,
    order: orderMap[sort],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    items: rows.map(decorateGame),
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

export async function getGameBySlug(slug) {
  const game = await Game.findOne({ where: { slug }, include: GAME_INCLUDES });
  if (!game) throw ApiError.notFound('Игра не найдена');
  return decorateGame(game);
}

export async function getFeaturedGames({ type, limit }) {
  const options = { limit, include: GAME_INCLUDES };
  if (type === 'new') {
    options.order = [['releaseDate', 'DESC NULLS LAST'], ['id', 'DESC']];
  } else if (type === 'top') {
    options.order = [['rating', 'DESC'], ['reviewsCount', 'DESC']];
    options.where = { reviewsCount: { [Op.gt]: 0 } };
  } else {
    options.order = [['discountPercent', 'DESC'], ['rating', 'DESC']];
    options.where = { discountPercent: { [Op.gt]: 0 } };
  }
  const games = await Game.findAll(options);
  return games.map(decorateGame);
}

export async function listGenres() {
  return Genre.findAll({ order: [['name', 'ASC']] });
}

export async function listPlatforms() {
  return Platform.findAll({ order: [['name', 'ASC']] });
}

// ---------- Админ: CRUD игр ----------

export async function createGame(data) {
  const slug = data.slug || slugify(data.title);
  const exists = await Game.findOne({ where: { slug } });
  if (exists) throw ApiError.conflict('Игра с таким slug уже существует');

  const game = await sequelize.transaction(async (t) => {
    const created = await Game.create({ ...data, slug }, { transaction: t });
    await created.setGenres(data.genreIds, { transaction: t });
    await created.setPlatforms(data.platformIds, { transaction: t });
    return created;
  });
  return getGameBySlug(game.slug);
}

export async function updateGame(id, data) {
  const game = await Game.findByPk(id);
  if (!game) throw ApiError.notFound('Игра не найдена');

  if (data.slug && data.slug !== game.slug) {
    const exists = await Game.findOne({ where: { slug: data.slug } });
    if (exists) throw ApiError.conflict('Игра с таким slug уже существует');
  }

  await sequelize.transaction(async (t) => {
    const { genreIds, platformIds, ...fields } = data;
    await game.update(fields, { transaction: t });
    if (genreIds) await game.setGenres(genreIds, { transaction: t });
    if (platformIds) await game.setPlatforms(platformIds, { transaction: t });
  });
  return getGameBySlug(game.slug);
}

export async function deleteGame(id) {
  const game = await Game.findByPk(id);
  if (!game) throw ApiError.notFound('Игра не найдена');
  await game.destroy();
}

// ---------- Корзина ----------

async function getOwnedGameIds(userId, transaction) {
  const items = await OrderItem.findAll({
    include: [{ model: Order, where: { userId, status: 'paid' }, attributes: [] }],
    attributes: ['gameId'],
    transaction,
  });
  return new Set(items.map((i) => i.gameId));
}

export async function getCart(userId) {
  const items = await CartItem.findAll({
    where: { userId },
    include: [{ model: Game, include: GAME_INCLUDES }],
    order: [['id', 'ASC']],
  });

  const decorated = items.map((item) => {
    const game = decorateGame(item.Game);
    return { id: item.id, game, addedAt: item.createdAt };
  });

  const total = Math.round(decorated.reduce((sum, i) => sum + i.game.finalPrice, 0) * 100) / 100;
  const totalBase = Math.round(decorated.reduce((sum, i) => sum + i.game.price, 0) * 100) / 100;

  return { items: decorated, total, totalBase, discount: Math.round((totalBase - total) * 100) / 100 };
}

export async function addToCart(userId, gameId) {
  const game = await Game.findByPk(gameId);
  if (!game) throw ApiError.notFound('Игра не найдена');

  const owned = await getOwnedGameIds(userId);
  if (owned.has(gameId)) throw ApiError.conflict('Игра уже есть в вашей библиотеке');

  const exists = await CartItem.findOne({ where: { userId, gameId } });
  if (exists) throw ApiError.conflict('Игра уже в корзине');

  await CartItem.create({ userId, gameId });
  return getCart(userId);
}

export async function removeFromCart(userId, gameId) {
  const deleted = await CartItem.destroy({ where: { userId, gameId } });
  if (!deleted) throw ApiError.notFound('Игры нет в корзине');
  return getCart(userId);
}

// ---------- Заказы и библиотека ----------

export async function createOrder(userId, paymentMethod) {
  const cartItems = await CartItem.findAll({ where: { userId }, include: [{ model: Game }] });
  if (cartItems.length === 0) throw ApiError.badRequest('Корзина пуста');

  // цены берём только из БД на момент покупки — клиенту не доверяем
  const total = Math.round(cartItems.reduce((sum, i) => sum + finalPrice(i.Game), 0) * 100) / 100;

  const order = await sequelize.transaction(async (t) => {
    const created = await Order.create({ userId, total, paymentMethod, status: 'paid' }, { transaction: t });
    await OrderItem.bulkCreate(
      cartItems.map((i) => ({
        orderId: created.id,
        gameId: i.gameId,
        priceAtPurchase: finalPrice(i.Game),
      })),
      { transaction: t },
    );
    await CartItem.destroy({ where: { userId }, transaction: t });
    return created;
  });

  return getOrderById(userId, order.id);
}

export async function listOrders(userId) {
  const orders = await Order.findAll({
    where: { userId },
    include: [{ model: OrderItem, include: [{ model: Game, attributes: ['id', 'slug', 'title', 'coverUrl'] }] }],
    order: [['createdAt', 'DESC']],
  });
  return orders.map(decorateOrder);
}

export async function getOrderById(userId, orderId) {
  const order = await Order.findOne({
    where: { id: orderId, userId },
    include: [{ model: OrderItem, include: [{ model: Game, attributes: ['id', 'slug', 'title', 'coverUrl'] }] }],
  });
  if (!order) throw ApiError.notFound('Заказ не найден');
  return decorateOrder(order);
}

export async function listAllOrders() {
  const orders = await Order.findAll({
    include: [
      { model: User, attributes: ['id', 'email', 'username'] },
      { model: OrderItem, include: [{ model: Game, attributes: ['id', 'slug', 'title'] }] },
    ],
    order: [['createdAt', 'DESC']],
  });
  return orders.map(decorateOrder);
}

export async function updateOrderStatus(orderId, status) {
  const order = await Order.findByPk(orderId);
  if (!order) throw ApiError.notFound('Заказ не найден');
  await order.update({ status });
  return order;
}

// библиотека = уникальные игры из оплаченных заказов
export async function getLibrary(userId) {
  const items = await OrderItem.findAll({
    include: [
      { model: Order, where: { userId, status: 'paid' }, attributes: [] },
      { model: Game, include: GAME_INCLUDES },
    ],
    order: [['id', 'DESC']],
  });

  const seen = new Set();
  const games = [];
  for (const item of items) {
    if (seen.has(item.gameId)) continue;
    seen.add(item.gameId);
    games.push({ ...decorateGame(item.Game), purchasedAt: item.createdAt, priceAtPurchase: Number(item.priceAtPurchase) });
  }
  return games;
}

// ---------- Избранное ----------

export async function getWishlist(userId) {
  const items = await WishlistItem.findAll({
    where: { userId },
    include: [{ model: Game, include: GAME_INCLUDES }],
    order: [['id', 'DESC']],
  });
  return items.map((item) => ({ id: item.id, game: decorateGame(item.Game), addedAt: item.createdAt }));
}

export async function addToWishlist(userId, gameId) {
  const game = await Game.findByPk(gameId);
  if (!game) throw ApiError.notFound('Игра не найдена');
  const exists = await WishlistItem.findOne({ where: { userId, gameId } });
  if (exists) throw ApiError.conflict('Игра уже в избранном');
  await WishlistItem.create({ userId, gameId });
  return getWishlist(userId);
}

export async function removeFromWishlist(userId, gameId) {
  const deleted = await WishlistItem.destroy({ where: { userId, gameId } });
  if (!deleted) throw ApiError.notFound('Игры нет в избранном');
  return getWishlist(userId);
}

// ---------- Отзывы ----------

const REVIEW_USER_INCLUDE = [{ model: User, attributes: ['id', 'username', 'avatarUrl'] }];

export async function listGameReviews(gameId, page = 1, limit = 10) {
  const game = await Game.findByPk(gameId);
  if (!game) throw ApiError.notFound('Игра не найдена');

  const { rows, count } = await Review.findAndCountAll({
    where: { gameId },
    include: REVIEW_USER_INCLUDE,
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  return { items: rows.map(decorateReview), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
}

async function recalcGameRating(gameId, transaction) {
  const result = await Review.findOne({
    where: { gameId },
    attributes: [
      [sequelize.fn('AVG', sequelize.col('rating')), 'avg'],
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
    ],
    raw: true,
    transaction,
  });
  await Game.update(
    {
      rating: result.count > 0 ? Math.round(Number(result.avg) * 100) / 100 : 0,
      reviewsCount: Number(result.count),
    },
    { where: { id: gameId }, transaction },
  );
}

export async function createReview(userId, gameId, { rating, text }) {
  const game = await Game.findByPk(gameId);
  if (!game) throw ApiError.notFound('Игра не найдена');

  const owned = await getOwnedGameIds(userId);
  if (!owned.has(gameId)) throw ApiError.forbidden('Оставить отзыв может только купивший игру');

  const exists = await Review.findOne({ where: { userId, gameId } });
  if (exists) throw ApiError.conflict('Вы уже оставляли отзыв на эту игру');

  const review = await sequelize.transaction(async (t) => {
    const created = await Review.create({ userId, gameId, rating, text }, { transaction: t });
    await recalcGameRating(gameId, t);
    return created;
  });

  return decorateReview(await Review.findByPk(review.id, { include: REVIEW_USER_INCLUDE }));
}

export async function updateReview(userId, reviewId, data, isAdmin = false) {
  const review = await Review.findByPk(reviewId);
  if (!review) throw ApiError.notFound('Отзыв не найден');
  if (review.userId !== userId && !isAdmin) throw ApiError.forbidden('Это не ваш отзыв');

  await sequelize.transaction(async (t) => {
    await review.update(data, { transaction: t });
    await recalcGameRating(review.gameId, t);
  });
  return decorateReview(await Review.findByPk(review.id, { include: REVIEW_USER_INCLUDE }));
}

export async function deleteReview(userId, reviewId, isAdmin = false) {
  const review = await Review.findByPk(reviewId);
  if (!review) throw ApiError.notFound('Отзыв не найден');
  if (review.userId !== userId && !isAdmin) throw ApiError.forbidden('Это не ваш отзыв');

  await sequelize.transaction(async (t) => {
    await review.destroy({ transaction: t });
    await recalcGameRating(review.gameId, t);
  });
}

export async function getUserReviews(userId) {
  const reviews = await Review.findAll({
    where: { userId },
    include: [{ model: Game, attributes: ['id', 'slug', 'title', 'coverUrl'] }],
    order: [['createdAt', 'DESC']],
  });
  return reviews.map((r) => {
    const { Game: game, ...rest } = r.toJSON();
    return { ...rest, rating: Number(rest.rating), game };
  });
}

// ---------- Профиль ----------

export async function getProfile(userId) {
  const user = await User.findByPk(userId);
  if (!user) throw ApiError.unauthorized('Пользователь не найден');
  return publicUser(user);
}

export async function updateProfile(userId, data) {
  const user = await User.findByPk(userId);
  if (!user) throw ApiError.unauthorized('Пользователь не найден');
  await user.update(data);
  return publicUser(user);
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findByPk(userId);
  if (!user) throw ApiError.unauthorized('Пользователь не найден');
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Текущий пароль неверен');
  }
  await user.update({ passwordHash: await hashPassword(newPassword) });
  // после смены пароля гасим все сессии — везде нужно войти заново
  await revokeAllSessions(userId);
}
