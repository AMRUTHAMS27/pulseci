import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Simulated stage durations per language (ms) — adds realism
const STAGE_DURATIONS: Record<string, Record<string, number>> = {
  node:   { Init: 1500, Build: 3000, Test: 4000, Deploy: 2000 },
  python: { Init: 1000, Build: 2000, Test: 5000, Deploy: 2500 },
  java:   { Init: 2000, Build: 6000, Test: 7000, Deploy: 3000 },
  any:    { Init: 1000, Build: 2000, Test: 3000, Deploy: 1500 },
};

// Simulated failure rate per stage (adds randomness like real CI)
const FAILURE_RATES: Record<string, number> = {
  Init:   0.03,  // 3% chance
  Build:  0.10,  // 10% chance
  Test:   0.15,  // 15% chance — tests fail most often
  Deploy: 0.05,  // 5% chance
};

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function jitter(base: number): number {
  // ±30% randomness to simulate real-world variance
  return base + (Math.random() - 0.5) * base * 0.6;
}

function simulateLogs(stage: string, language: string, success: boolean): string {
  const logLines: Record<string, Record<string, string[]>> = {
    node: {
      Init:   ['> npm install', 'added 847 packages in 1.4s', 'Dependencies resolved.'],
      Build:  ['> npm run build', '✓ Compiled successfully.', 'Bundle size: 284 kB'],
      Test:   ['> npm test -- --ci', 'PASS src/app.test.ts', 'PASS src/auth.test.ts', 'Tests: 24 passed'],
      Deploy: ['> npm run deploy', 'Deploying to production...', '✓ Deployment complete. URL: https://app.pulseci.dev'],
    },
    python: {
      Init:   ['pip install -r requirements.txt', 'Collecting flask==3.0.0', 'Successfully installed 12 packages'],
      Build:  ['python -m py_compile app.py', 'Syntax check passed.', 'Building wheel...'],
      Test:   ['pytest tests/ -v', 'test_auth.py::test_login PASSED', 'test_api.py::test_predict PASSED', '18 passed in 3.2s'],
      Deploy: ['gunicorn app:app --bind 0.0.0.0:8000', 'Server started.', '✓ Health check: 200 OK'],
    },
    java: {
      Init:   ['mvn dependency:resolve', '[INFO] BUILD SUCCESS', 'Dependencies resolved in 2.1s'],
      Build:  ['mvn clean install -DskipTests', '[INFO] Compiling 42 source files', '[INFO] BUILD SUCCESS'],
      Test:   ['mvn test', 'Tests run: 56, Failures: 0, Errors: 0', 'BUILD SUCCESS'],
      Deploy: ['java -jar target/service.jar', 'Started Application in 3.2s', '✓ Listening on port 8080'],
    },
  };

  const lines = logLines[language]?.[stage] || [`Running ${stage}...`, `${stage} completed.`];
  if (!success) {
    lines.push(`ERROR: ${stage} failed — exit code 1`);
    lines.push(`Pipeline marked as FAILED. Subsequent stages skipped.`);
  }
  return lines.join('\n');
}

export async function runPipeline(pipelineId: string, workerId: string) {
  const pipeline = await prisma.pipeline.findUnique({
    where: { id: pipelineId },
    include: { project: true, jobs: true },
  });

  if (!pipeline) return;

  const language = pipeline.project.language;
  const durations = STAGE_DURATIONS[language] || STAGE_DURATIONS['any'];

  // Mark pipeline as running
  await prisma.pipeline.update({
    where: { id: pipelineId },
    data: { status: 'running', startedAt: new Date(), workerId },
  });

  const stages = ['Init', 'Build', 'Test', 'Deploy'];
  let pipelineFailed = false;

  // Check if deploy should be skipped (non-main branches)
  const deployBranches = ['main', 'master'];
  const shouldDeploy = deployBranches.includes(pipeline.branch.toLowerCase()) ||
                       pipeline.branch.startsWith('release/');

  for (const stageName of stages) {
    // Skip deploy for non-main branches
    if (stageName === 'Deploy' && !shouldDeploy) {
      const job = pipeline.jobs.find(j => j.stageName === stageName);
      if (job) {
        await prisma.job.update({
          where: { id: job.id },
          data: { status: 'skipped', logs: 'Deploy skipped — not a main/release branch', finishedAt: new Date() },
        });
      }
      continue;
    }

    if (pipelineFailed) {
      // Fail-fast: skip remaining stages
      const job = pipeline.jobs.find(j => j.stageName === stageName);
      if (job) {
        await prisma.job.update({
          where: { id: job.id },
          data: { status: 'skipped', logs: 'Skipped due to previous stage failure', finishedAt: new Date() },
        });
      }
      continue;
    }

    const job = pipeline.jobs.find(j => j.stageName === stageName);
    if (!job) continue;

    // Mark stage as running
    await prisma.job.update({
      where: { id: job.id },
      data: { status: 'running', startedAt: new Date() },
    });

    // Simulate execution time
    const duration = jitter(durations[stageName] || 2000);
    await sleep(duration);

    // Determine success/failure with randomness
    const failRate = FAILURE_RATES[stageName] || 0.05;
    const success = Math.random() > failRate;
    const logs = simulateLogs(stageName, language, success);

    await prisma.job.update({
      where: { id: job.id },
      data: {
        status: success ? 'success' : 'failed',
        logs,
        finishedAt: new Date(),
      },
    });

    if (!success) {
      pipelineFailed = true;
    }
  }

  // Finalize pipeline
  await prisma.pipeline.update({
    where: { id: pipelineId },
    data: {
      status: pipelineFailed ? 'failed' : 'success',
      finishedAt: new Date(),
    },
  });

  // Free the worker
  await prisma.worker.update({
    where: { id: workerId },
    data: {
      status: 'idle',
      currentPipelineId: null,
      totalJobsDone: { increment: 1 },
    },
  });

  console.log(`[Worker ${workerId.slice(0,8)}] Pipeline ${pipelineId.slice(0,8)} → ${pipelineFailed ? 'FAILED' : 'SUCCESS'}`);
}
