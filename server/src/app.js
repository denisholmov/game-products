import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { config } from './config.js';
import { router } from './routes.js';
import { apiLimiter, notFound, errorHandler } from './middlewares.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  if (!config.isProd) app.use(morgan('dev'));

  app.get('/api/health', (req, res) => res.json({ data: { status: 'ok' } }));

  app.use('/api/v1', apiLimiter, router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
