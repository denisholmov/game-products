import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Пароль должен быть не короче 8 символов')
  .max(72, 'Пароль слишком длинный')
  .regex(/[a-zA-Zа-яА-Я]/, 'Пароль должен содержать букву')
  .regex(/\d/, 'Пароль должен содержать цифру');

const gameIdSchema = z.coerce.number().int().positive();

export const schemas = {
  register: z.object({
    email: z.email('Некорректный email').max(255),
    username: z.string().trim().min(3, 'Минимум 3 символа').max(30),
    password: passwordSchema,
  }),

  login: z.object({
    email: z.email('Некорректный email'),
    password: z.string().min(1, 'Введите пароль'),
  }),

  updateProfile: z
    .object({
      username: z.string().trim().min(3).max(30).optional(),
      avatarUrl: z.url('Некорректный URL').max(500).nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, { message: 'Нечего обновлять' }),

  changePassword: z.object({
    currentPassword: z.string().min(1, 'Введите текущий пароль'),
    newPassword: passwordSchema,
  }),

  gameIdBody: z.object({ gameId: gameIdSchema }),

  createOrder: z.object({
    paymentMethod: z.enum(['card', 'sbp', 'paypal']).default('card'),
  }),

  createReview: z.object({
    rating: z.coerce.number().int().min(1).max(5),
    text: z.string().trim().min(1, 'Напишите текст отзыва').max(2000),
  }),

  updateReview: z
    .object({
      rating: z.coerce.number().int().min(1).max(5).optional(),
      text: z.string().trim().min(1).max(2000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, { message: 'Нечего обновлять' }),

  gamesQuery: z.object({
    search: z.string().trim().max(100).optional(),
    genre: z.string().trim().max(200).optional(),
    platform: z.string().trim().max(200).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating', 'popular']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(48).default(24),
  }),

  featuredQuery: z.object({
    type: z.enum(['new', 'top', 'discount']).default('new'),
    limit: z.coerce.number().int().min(1).max(24).default(8),
  }),

  adminGame: z.object({
    title: z.string().trim().min(1).max(255),
    slug: z.string().trim().min(1).max(255).regex(/^[a-z0-9-]+$/, 'Только латиница, цифры и дефис').optional(),
    description: z.string().max(10000).default(''),
    price: z.coerce.number().min(0).max(99999999),
    discountPercent: z.coerce.number().int().min(0).max(100).default(0),
    coverUrl: z.string().max(500).default(''),
    screenshots: z.array(z.string().max(500)).max(20).default([]),
    releaseDate: z.iso.date().nullable().optional(),
    developer: z.string().max(255).default(''),
    publisher: z.string().max(255).default(''),
    genreIds: z.array(z.number().int().positive()).default([]),
    platformIds: z.array(z.number().int().positive()).default([]),
  }),

  adminGameUpdate: z.object({
    title: z.string().trim().min(1).max(255).optional(),
    slug: z.string().trim().min(1).max(255).regex(/^[a-z0-9-]+$/).optional(),
    description: z.string().max(10000).optional(),
    price: z.coerce.number().min(0).max(99999999).optional(),
    discountPercent: z.coerce.number().int().min(0).max(100).optional(),
    coverUrl: z.string().max(500).optional(),
    screenshots: z.array(z.string().max(500)).max(20).optional(),
    releaseDate: z.iso.date().nullable().optional(),
    developer: z.string().max(255).optional(),
    publisher: z.string().max(255).optional(),
    genreIds: z.array(z.number().int().positive()).optional(),
    platformIds: z.array(z.number().int().positive()).optional(),
  }),

  orderStatus: z.object({
    status: z.enum(['paid', 'cancelled']),
  }),

  idParam: z.object({ id: z.coerce.number().int().positive() }),
  gameIdParam: z.object({ gameId: z.coerce.number().int().positive() }),
};
