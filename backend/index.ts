import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectMongo, initializeIndexes } from './db.ts';
import { attachAuthUser } from './auth.ts';
import { sweepExpiredReservations } from './stockproof.ts';
import { authRouter } from './routes/authRoutes.ts';
import { catalogRouter } from './routes/catalogRoutes.ts';
import { pharmacyRouter } from './routes/pharmacyRoutes.ts';
import { adminRouter } from './routes/adminRoutes.ts';
import { geocodeRouter } from './routes/geocodeRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseAllowedOrigins(): Set<string> {
  const raw = (process.env.CORS_ORIGINS || '').trim();
  if (raw) {
    return new Set(
      raw
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    );
  }
  if (process.env.NODE_ENV !== 'production') {
    return new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
  }
  return new Set();
}

async function bootstrap() {
  await connectMongo();
  await initializeIndexes();

  const sweepTimer = setInterval(() => {
    sweepExpiredReservations().catch((err) => {
      console.error('StockProof auto-release sweep error:', err);
    });
  }, 30000);

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const allowedOrigins = parseAllowedOrigins();

  app.use((req, res, next) => {
    const originHeader = req.headers.origin;
    if (!originHeader) {
      // Non-browser clients (e.g. Android APK, curl, Render health checks) do not send Origin.
      next();
      return;
    }

    const normalizedOrigin = originHeader.trim().replace(/\/+$/, '');
    if (!allowedOrigins.has(normalizedOrigin)) {
      res.status(403).json({ error: 'Origin not allowed by CORS.' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', originHeader);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(attachAuthUser);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'MediNear' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/geocode', geocodeRouter);
  app.use('/api', catalogRouter);
  app.use('/api/pharmacy', pharmacyRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.SERVE_FRONTEND === 'true') {
    const distPath = path.resolve(__dirname, '../frontend/dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediNear backend listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}; shutting down MediNear backend...`);
    clearInterval(sweepTimer);
    server.close(async () => {
      await mongoose.disconnect().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error(
    'Failed to start MediNear backend:',
    err instanceof Error ? err.message : 'Unexpected startup error'
  );
  process.exit(1);
});