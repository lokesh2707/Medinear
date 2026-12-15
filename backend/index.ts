import 'dotenv/config';
import express from 'express';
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

async function bootstrap() {
  await connectMongo();
  await initializeIndexes();

  setInterval(() => {
    sweepExpiredReservations().catch((err) => {
      console.error('StockProof auto-release sweep error:', err);
    });
  }, 30000);

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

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

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, '../frontend/dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediNear backend listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start MediNear backend:', err);
  process.exit(1);
});