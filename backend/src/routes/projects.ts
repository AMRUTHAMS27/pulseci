import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET /api/projects
router.get('/', async (_req: Request, res: Response) => {
  const projects = await prisma.project.findMany({
    include: { _count: { select: { pipelines: true } } },
    orderBy: { name: 'asc' },
  });
  res.json(projects);
});

// POST /api/projects
router.post('/', async (req: Request, res: Response) => {
  const { name, repoUrl, language } = req.body;
  if (!name || !repoUrl || !language) {
    return res.status(400).json({ error: 'name, repoUrl, language are required' });
  }
  const project = await prisma.project.create({ data: { name, repoUrl, language } });
  res.status(201).json(project);
});

export default router;
