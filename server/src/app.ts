import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { BookingStore, DomainError } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CreateAppOptions {
  store?: BookingStore;
  staticDir?: string;
}

export function createApp(options?: CreateAppOptions): Express {
  const app = express();
  const store = options?.store ?? new BookingStore();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/event-types', (_req, res) => {
    res.json(store.listEventTypes());
  });

  app.post('/api/event-types', (req, res, next) => {
    try {
      const created = store.createEventType(req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/event-types/:eventTypeId/slots', (req, res, next) => {
    try {
      const slots = store.listSlots(req.params.eventTypeId);
      res.json(slots);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/bookings', (_req, res) => {
    res.json(store.listBookings());
  });

  app.post('/api/bookings', (req, res, next) => {
    try {
      const booking = store.createBooking(req.body ?? {});
      res.status(201).json(booking);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/bookings/:bookingId', (req, res, next) => {
    try {
      store.cancelBooking(req.params.bookingId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  const candidates = [
    options?.staticDir,
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ].filter((p): p is string => Boolean(p));

  const resolvedStaticDir = candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

  if (resolvedStaticDir) {
    app.use(express.static(resolvedStaticDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(resolvedStaticDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res
        .status(200)
        .type('html')
        .send(
          '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Календарь звонков</title></head><body><h1>Календарь звонков</h1><a href="/book">Записаться на звонок</a></body></html>',
        );
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.statusCode).json({ code: err.code, message: err.message });
      return;
    }
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера.' });
  });

  return app;
}
