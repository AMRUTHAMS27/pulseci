import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET /api/pipelines — All pipelines with jobs, newest first
router.get('/', async (_req: Request, res: Response) => {
  const pipelines = await prisma.pipeline.findMany({
    include: { jobs: { orderBy: { createdAt: 'asc' } }, project: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(pipelines);
});

// GET /api/pipelines/:id — Single pipeline detail
router.get('/:id', async (req: Request, res: Response) => {
  const pipeline = await prisma.pipeline.findUnique({
    where: { id: req.params.id },
    include: { jobs: { orderBy: { createdAt: 'asc' } }, project: true },
  });
  if (!pipeline) return res.status(404).json({ error: 'Not found' });
  res.json(pipeline);
});

// GET /api/pipelines/stats/summary — Dashboard stats
router.get('/stats/summary', async (_req: Request, res: Response) => {
  const [total, pending, running, success, failed] = await Promise.all([
    prisma.pipeline.count(),
    prisma.pipeline.count({ where: { status: 'pending' } }),
    prisma.pipeline.count({ where: { status: 'running' } }),
    prisma.pipeline.count({ where: { status: 'success' } }),
    prisma.pipeline.count({ where: { status: 'failed' } }),
  ]);
  res.json({ total, pending, running, success, failed });
});

export default router;
