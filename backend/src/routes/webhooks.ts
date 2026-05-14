import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { calculatePriority } from '../services/priorityCalculator';

const router = Router();
const prisma = new PrismaClient();

// POST /webhook/:projectId
// Receives GitHub push payload, calculates priority, queues pipeline
router.post('/:projectId', async (req: Request, res: Response) => {
  const { projectId } = req.params;
  const body = req.body;

  try {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Parse GitHub push payload (or simulated payload)
    const branch = (body.ref || 'refs/heads/main').replace('refs/heads/', '');
    const commit = body.after || body.commit || 'unknown';
    const commitMessage =
      body.head_commit?.message ||
      body.commits?.[0]?.message ||
      body.commitMessage ||
      'No message';

    // Calculate priority
    const priorityResult = calculatePriority({
      branch,
      commitMessage,
      language: project.language,
      projectName: project.name,
    });

    // Check for [skip ci]
    if (priorityResult.score === -1) {
      console.log(`[Webhook] [skip ci] detected for project ${project.name}`);
      return res.json({ message: 'Skipped by [skip ci] directive' });
    }

    // Create pipeline record
    const pipeline = await prisma.pipeline.create({
      data: {
        projectId: project.id,
        branch,
        commit: commit.slice(0, 8),
        commitMessage,
        priority: priorityResult.score,
        status: 'pending',
      },
    });

    // Create job records for each stage
    const stages = ['Init', 'Build', 'Test', 'Deploy'];
    await prisma.job.createMany({
      data: stages.map(stageName => ({
        pipelineId: pipeline.id,
        stageName,
        status: 'pending',
      })),
    });

    console.log(
      `[Webhook] ✅ New pipeline queued — Project: ${project.name} | ` +
      `Branch: ${branch} | Priority: ${priorityResult.score} (${priorityResult.label}) | ` +
      `Reasons: ${priorityResult.reasons.join(', ')}`
    );

    return res.status(201).json({
      message: 'Pipeline queued',
      pipelineId: pipeline.id,
      priority: priorityResult.score,
      priorityLabel: priorityResult.label,
      reasons: priorityResult.reasons,
    });

  } catch (err) {
    console.error('[Webhook] Error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
