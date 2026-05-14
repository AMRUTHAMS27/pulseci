// ============================================================
// Traffic Simulator — Simulates real-world GitHub push events
// across 3 repos × 2 branches each = 6+ branch scenarios
// ============================================================
import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5000';

// 3 repos, each with 2+ branches = 6 push scenarios minimum
const PUSH_SCENARIOS = [
  // ── Repo 1: webapp (Node.js) ─────────────────────────────────
  {
    projectName: 'webapp',
    branch: 'main',
    commitMessage: 'feat: add responsive navbar component',
    ref: 'refs/heads/main',
  },
  {
    projectName: 'webapp',
    branch: 'feature/dark-mode',
    commitMessage: 'feat: implement dark mode toggle',
    ref: 'refs/heads/feature/dark-mode',
  },
  {
    projectName: 'webapp',
    branch: 'hotfix/login-crash',
    commitMessage: 'hotfix: critical fix for login crash on mobile',
    ref: 'refs/heads/hotfix/login-crash',
  },

  // ── Repo 2: api-service (Python) ─────────────────────────────
  {
    projectName: 'api-service',
    branch: 'develop',
    commitMessage: 'fix: patch null pointer in auth middleware',
    ref: 'refs/heads/develop',
  },
  {
    projectName: 'api-service',
    branch: 'release/v2.1.0',
    commitMessage: 'release: bump version to v2.1.0',
    ref: 'refs/heads/release/v2.1.0',
  },
  {
    projectName: 'api-service',
    branch: 'feature/rate-limiting',
    commitMessage: 'feat: add Redis-based rate limiting',
    ref: 'refs/heads/feature/rate-limiting',
  },

  // ── Repo 3: ml-pipeline (Java) ───────────────────────────────
  {
    projectName: 'ml-pipeline',
    branch: 'main',
    commitMessage: 'security: patch CVE-2024-1234 in dependency',
    ref: 'refs/heads/main',
  },
  {
    projectName: 'ml-pipeline',
    branch: 'develop',
    commitMessage: 'docs: update README [skip ci]',
    ref: 'refs/heads/develop',
  },
  {
    projectName: 'ml-pipeline',
    branch: 'feature/transformer-v2',
    commitMessage: 'feat: integrate transformer model v2',
    ref: 'refs/heads/feature/transformer-v2',
  },
];

function randomCommitHash(): string {
  return Math.random().toString(16).slice(2, 10);
}

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms));
}

async function getProjectId(name: string): Promise<string | null> {
  const project = await prisma.project.findFirst({ where: { name } });
  return project?.id || null;
}

async function fireWebhook(scenario: typeof PUSH_SCENARIOS[0], projectId: string) {
  const payload = {
    ref: scenario.ref,
    after: randomCommitHash(),
    head_commit: {
      message: scenario.commitMessage,
      id: randomCommitHash(),
    },
  };

  try {
    const res = await axios.post(`${BASE_URL}/webhook/${projectId}`, payload);
    const data = res.data;
    console.log(
      `📨 PUSH  | ${scenario.projectName}:${scenario.branch.padEnd(28)} | ` +
      `Priority: ${String(data.priority || 'skip').padStart(3)} (${data.priorityLabel || 'SKIP'}) | ` +
      `"${scenario.commitMessage.slice(0, 45)}"`
    );
  } catch (err: any) {
    console.error(`❌ Failed to fire webhook for ${scenario.projectName}:${scenario.branch} — ${err.message}`);
  }
}

async function runSimulation() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  PulseCI Traffic Simulator — 3 Repos × 3 Branches = 9 Pushes');
  console.log('═══════════════════════════════════════════════════════════════\n');

  // Resolve project IDs
  const projectIds: Record<string, string> = {};
  for (const name of ['webapp', 'api-service', 'ml-pipeline']) {
    const id = await getProjectId(name);
    if (!id) {
      console.error(`❌ Project "${name}" not found. Run: npm run seed`);
      process.exit(1);
    }
    projectIds[name] = id;
    console.log(`✅ Found project: ${name} → ${id}`);
  }

  console.log('\n🚀 Starting push simulation with random delays (realism)...\n');

  // Fire all pushes with random jitter between them (simulates real async commits)
  for (const scenario of PUSH_SCENARIOS) {
    const projectId = projectIds[scenario.projectName];
    await fireWebhook(scenario, projectId);

    // Random delay 200ms–1200ms between pushes (realistic commit storm)
    const delay = 200 + Math.random() * 1000;
    await sleep(delay);
  }

  console.log('\n✅ All pushes fired!');
  console.log('📊 Check the dashboard at http://localhost:5173 to see pipelines executing.');
  console.log('🔍 Watch priority scheduling in action — hotfix and security pushes should jump the queue!\n');

  await prisma.$disconnect();
}

runSimulation().catch(console.error);
