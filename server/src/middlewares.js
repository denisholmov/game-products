import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import { config } from './config.js';

// ---------- Ошибки API ----------

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Некорректный запрос', details) {
    return new ApiError(400, 'VALIDATION_ERROR', message, details);
  }
  static unauthorized(message = 'Требуется авторизация') {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'Недостаточно прав') {
    return new ApiError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Не найдено') {
    return new ApiError(404, 'NOT_FOUND', message);
  }
  static conflict(message = 'Конфликт') {
    return new ApiError(409, 'CONFLICT', message);
  }
}

// ---------- Аутентификация / авторизация ----------

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized());
  }
  try {
    const payload = jwt.verify(token, config.jwt.accessSecret);
    if (payload.type !== 'access') throw new Error('wrong type');
    req.user = { id: Number(payload.sub), role: payload.role };
    next();
  } catch {
    next(ApiError.unauthorized('Токен недействителен или истёк'));
  }
}

export function adminRequired(req, res, next) {
  if (req.user?.role !== 'admin') {
    return next(ApiError.forbidden('Доступ только для администратора'));
  }
  next();
}

// ---------- Валидация (Zod) ----------
// Express 5: req.query — getter, поэтому распарсенные данные кладём в req.validated

export function validate(schemasMap) {
  return (req, res, next) => {
    try {
      req.validated = {};
      for (const source of ['body', 'query', 'params']) {
        if (schemasMap[source]) {
          req.validated[source] = schemasMap[source].parse(req[source]);
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// ---------- Rate limiting ----------

// жёсткий лимит на auth-эндпоинты: защита от брутфорса
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Слишком много попыток, повторите позже' } },
});

// мягкий общий лимит на API
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Слишком много запросов, повторите позже' } },
});

// ---------- Обработка 404 и ошибок ----------

export function notFound(req, res, next) {
  next(ApiError.notFound('Маршрут не найден'));
}

export function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Ошибка валидации данных',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'Запись с такими данными уже существует' },
    });
  }

  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: err.errors?.[0]?.message || 'Ошибка валидации' },
    });
  }

  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: 'Некорректное тело запроса' },
    });
  }

  console.error('Необработанная ошибка:', err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера' } });
}
