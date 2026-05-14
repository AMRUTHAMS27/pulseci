import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

import webhookRoutes  from './routes/webhooks';
import pipelineRoutes from './routes/pipelines';
import workerRoutes   from './routes/workers';
import projectRoutes  from './routes/projects';
import authRoutes     from './routes/auth';
import { startScheduler } from './services/scheduler';

const app  = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// ── Routes ──────────────────────────────────────────────────────
app.use('/webhook',        webhookRoutes);
app.use('/api/pipelines',  pipelineRoutes);
app.use('/api/workers',    workerRoutes);
app.use('/api/projects',   projectRoutes);
app.use('/api/auth',       authRoutes);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'PulseCI Master' }));

app.listen(PORT, () => {
  console.log(`\n🚀 PulseCI Master running on http://localhost:${PORT}`);
  console.log(`📡 Webhook endpoint: POST http://localhost:${PORT}/webhook/:projectId`);
  console.log(`📊 API:              GET  http://localhost:${PORT}/api/pipelines\n`);

  // Start the priority scheduler
  const interval = parseInt(process.env.SCHEDULER_INTERVAL_MS || '2000');
  startScheduler(interval);
});
