import * as svc from './services.js';
import { clearRefreshCookie } from './services.js';
import { config } from './config.js';

const ok = (res, data, status = 200) => res.status(status).json({ data });

// ---------- Auth ----------

export const auth = {
  async register(req, res) {
    const result = await svc.register(req.validated.body, res, req.headers['user-agent']);
    ok(res, result, 201);
  },

  async login(req, res) {
    const result = await svc.login(req.validated.body, res, req.headers['user-agent']);
    ok(res, result);
  },

  async refresh(req, res) {
    const token = req.cookies?.[config.refreshCookie.name];
    const { user, accessToken } = await svc.rotateSession(token, res, req.headers['user-agent']);
    ok(res, { user: svc.publicUser(user), accessToken });
  },

  async logout(req, res) {
    await svc.revokeSession(req.cookies?.[config.refreshCookie.name]);
    clearRefreshCookie(res);
    ok(res, { message: 'Вы вышли из аккаунта' });
  },

  async me(req, res) {
    ok(res, await svc.getProfile(req.user.id));
  },
};

// ---------- Каталог ----------

export const catalog = {
  async listGames(req, res) {
    ok(res, await svc.listGames(req.validated.query));
  },

  async featured(req, res) {
    ok(res, await svc.getFeaturedGames(req.validated.query));
  },

  async gameBySlug(req, res) {
    ok(res, await svc.getGameBySlug(req.params.slug));
  },

  async genres(req, res) {
    ok(res, await svc.listGenres());
  },

  async platforms(req, res) {
    ok(res, await svc.listPlatforms());
  },
};

// ---------- Корзина ----------

export const cart = {
  async get(req, res) {
    ok(res, await svc.getCart(req.user.id));
  },

  async add(req, res) {
    ok(res, await svc.addToCart(req.user.id, req.validated.body.gameId), 201);
  },

  async remove(req, res) {
    ok(res, await svc.removeFromCart(req.user.id, req.validated.params.gameId));
  },
};

// ---------- Заказы и библиотека ----------

export const orders = {
  async create(req, res) {
    ok(res, await svc.createOrder(req.user.id, req.validated.body.paymentMethod), 201);
  },

  async list(req, res) {
    ok(res, await svc.listOrders(req.user.id));
  },

  async getOne(req, res) {
    ok(res, await svc.getOrderById(req.user.id, req.validated.params.id));
  },

  async library(req, res) {
    ok(res, await svc.getLibrary(req.user.id));
  },
};

// ---------- Избранное ----------

export const wishlist = {
  async get(req, res) {
    ok(res, await svc.getWishlist(req.user.id));
  },

  async add(req, res) {
    ok(res, await svc.addToWishlist(req.user.id, req.validated.body.gameId), 201);
  },

  async remove(req, res) {
    ok(res, await svc.removeFromWishlist(req.user.id, req.validated.params.gameId));
  },
};

// ---------- Профиль ----------

export const profile = {
  async get(req, res) {
    ok(res, await svc.getProfile(req.user.id));
  },

  async update(req, res) {
    ok(res, await svc.updateProfile(req.user.id, req.validated.body));
  },

  async changePassword(req, res) {
    await svc.changePassword(req.user.id, req.validated.body);
    clearRefreshCookie(res);
    ok(res, { message: 'Пароль изменён, войдите заново' });
  },

  async myReviews(req, res) {
    ok(res, await svc.getUserReviews(req.user.id));
  },
};

// ---------- Отзывы ----------

export const reviews = {
  async listForGame(req, res) {
    const page = Math.max(1, Number(req.query.page) || 1);
    ok(res, await svc.listGameReviews(req.validated.params.id, page));
  },

  async create(req, res) {
    ok(res, await svc.createReview(req.user.id, req.validated.params.id, req.validated.body), 201);
  },

  async update(req, res) {
    const isAdmin = req.user.role === 'admin';
    ok(res, await svc.updateReview(req.user.id, req.validated.params.id, req.validated.body, isAdmin));
  },

  async remove(req, res) {
    const isAdmin = req.user.role === 'admin';
    await svc.deleteReview(req.user.id, req.validated.params.id, isAdmin);
    ok(res, { message: 'Отзыв удалён' });
  },
};

// ---------- Админ ----------

export const admin = {
  async createGame(req, res) {
    ok(res, await svc.createGame(req.validated.body), 201);
  },

  async updateGame(req, res) {
    ok(res, await svc.updateGame(req.validated.params.id, req.validated.body));
  },

  async deleteGame(req, res) {
    await svc.deleteGame(req.validated.params.id);
    ok(res, { message: 'Игра удалена' });
  },

  async listOrders(req, res) {
    ok(res, await svc.listAllOrders());
  },

  async updateOrderStatus(req, res) {
    ok(res, await svc.updateOrderStatus(req.validated.params.id, req.validated.body.status));
  },
};
