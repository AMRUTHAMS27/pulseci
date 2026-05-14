import { PrismaClient } from '@prisma/client';
import { runPipeline } from './jobRunner';
import { getStarvationBoost } from './priorityCalculator';

const prisma = new PrismaClient();
let schedulerRunning = false;

export function startScheduler(intervalMs: number = 2000) {
  if (schedulerRunning) return;
  schedulerRunning = true;
  console.log(`[Scheduler] Started — polling every ${intervalMs}ms`);

  setInterval(async () => {
    try {
      await tick();
    } catch (err) {
      console.error('[Scheduler] Error during tick:', err);
    }
  }, intervalMs);
}

async function tick() {
  // Find all idle workers
  const idleWorkers = await prisma.worker.findMany({
    where: { status: 'idle' },
  });

  if (idleWorkers.length === 0) return;

  // Get all pending pipelines with project info
  const pendingPipelines = await prisma.pipeline.findMany({
    where: { status: 'pending' },
    include: { project: true },
    orderBy: { createdAt: 'asc' },
  });

  if (pendingPipelines.length === 0) return;

  // Apply anti-starvation boost to effective priority
  const scoredPipelines = pendingPipelines.map(p => ({
    ...p,
    effectiveScore: p.priority + getStarvationBoost(p.createdAt),
  }));

  // Sort by effective score descending
  scoredPipelines.sort((a, b) => b.effectiveScore - a.effectiveScore);

  // Match each idle worker to a pipeline based on language preference
  for (const worker of idleWorkers) {
    // Try to find a pipeline matching this worker's language first
    let match = scoredPipelines.find(
      p => !p.workerId &&
           p.status === 'pending' &&
           (worker.language === 'any' || worker.language === p.project.language)
    );

    // Fallback: assign any pending pipeline if no language match
    if (!match) {
      match = scoredPipelines.find(p => !p.workerId && p.status === 'pending');
    }

    if (!match) continue;

    // Mark as taken to avoid double-assign in same tick
    match.workerId = worker.id;

    console.log(
      `[Scheduler] Assigning Pipeline ${match.id.slice(0,8)} ` +
      `(score=${match.effectiveScore}, branch=${match.branch}) ` +
      `→ Worker ${worker.name} [${worker.language}]`
    );

    // Atomically assign worker
    await prisma.worker.update({
      where: { id: worker.id },
      data: { status: 'busy', currentPipelineId: match.id },
    });

    // Run pipeline in background (non-blocking)
    runPipeline(match.id, worker.id).catch(err =>
      console.error(`[Scheduler] Pipeline ${match!.id} failed:`, err)
    );
  }
}
