import { Router } from 'express';
import { schemas as s } from './validators.js';
import { authRequired, adminRequired, validate, authLimiter } from './middlewares.js';
import { auth, catalog, cart, orders, wishlist, profile, reviews, admin } from './controllers.js';

export const router = Router();

// ---------- Auth ----------
router.post('/auth/register', authLimiter, validate({ body: s.register }), auth.register);
router.post('/auth/login', authLimiter, validate({ body: s.login }), auth.login);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', authRequired, auth.me);

// ---------- Каталог (публично) ----------
// /games/featured — до /games/:slug, иначе "featured" попадёт в slug
router.get('/games', validate({ query: s.gamesQuery }), catalog.listGames);
router.get('/games/featured', validate({ query: s.featuredQuery }), catalog.featured);
router.get('/games/:slug', catalog.gameBySlug);
router.get('/games/:id/reviews', validate({ params: s.idParam }), reviews.listForGame);
router.get('/genres', catalog.genres);
router.get('/platforms', catalog.platforms);

// ---------- Корзина ----------
router.get('/cart', authRequired, cart.get);
router.post('/cart/items', authRequired, validate({ body: s.gameIdBody }), cart.add);
router.delete('/cart/items/:gameId', authRequired, validate({ params: s.gameIdParam }), cart.remove);

// ---------- Заказы и библиотека ----------
router.post('/orders', authRequired, validate({ body: s.createOrder }), orders.create);
router.get('/orders', authRequired, orders.list);
router.get('/orders/:id', authRequired, validate({ params: s.idParam }), orders.getOne);
router.get('/library', authRequired, orders.library);

// ---------- Избранное ----------
router.get('/wishlist', authRequired, wishlist.get);
router.post('/wishlist', authRequired, validate({ body: s.gameIdBody }), wishlist.add);
router.delete('/wishlist/:gameId', authRequired, validate({ params: s.gameIdParam }), wishlist.remove);

// ---------- Профиль ----------
router.get('/users/me', authRequired, profile.get);
router.patch('/users/me', authRequired, validate({ body: s.updateProfile }), profile.update);
router.patch('/users/me/password', authRequired, validate({ body: s.changePassword }), profile.changePassword);
router.get('/users/me/reviews', authRequired, profile.myReviews);

// ---------- Отзывы ----------
router.post('/games/:id/reviews', authRequired, validate({ params: s.idParam, body: s.createReview }), reviews.create);
router.patch('/reviews/:id', authRequired, validate({ params: s.idParam, body: s.updateReview }), reviews.update);
router.delete('/reviews/:id', authRequired, validate({ params: s.idParam }), reviews.remove);

// ---------- Админ ----------
router.post('/admin/games', authRequired, adminRequired, validate({ body: s.adminGame }), admin.createGame);
router.patch('/admin/games/:id', authRequired, adminRequired, validate({ params: s.idParam, body: s.adminGameUpdate }), admin.updateGame);
router.delete('/admin/games/:id', authRequired, adminRequired, validate({ params: s.idParam }), admin.deleteGame);
router.get('/admin/orders', authRequired, adminRequired, admin.listOrders);
router.patch('/admin/orders/:id/status', authRequired, adminRequired, validate({ params: s.idParam, body: s.orderStatus }), admin.updateOrderStatus);
