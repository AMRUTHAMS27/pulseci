import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET /api/workers — All workers with current pipeline info
router.get('/', async (_req: Request, res: Response) => {
  const workers = await prisma.worker.findMany({
    orderBy: { name: 'asc' },
  });

  // Attach current pipeline info for busy workers
  const enriched = await Promise.all(
    workers.map(async (w) => {
      if (w.currentPipelineId) {
        const pipeline = await prisma.pipeline.findUnique({
          where: { id: w.currentPipelineId },
          include: { project: true },
        });
        return { ...w, currentPipeline: pipeline };
      }
      return { ...w, currentPipeline: null };
    })
  );

  res.json(enriched);
});

export default router;
