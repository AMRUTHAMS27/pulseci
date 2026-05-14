import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding PulseCI database...\n');

  // ── Admin User ──────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('admin123', 10);
  const user = await prisma.user.upsert({
    where: { email: 'admin@pulseci.dev' },
    update: {},
    create: { email: 'admin@pulseci.dev', password: passwordHash },
  });
  console.log(`✅ User created: ${user.email} / admin123`);

  // ── 3 Projects (3 GitHub repos) ─────────────────────────────
  // Each represents a real GitHub repo with multiple branches
  const projects = [
    {
      name: 'webapp',
      repoUrl: 'https://github.com/yourname/pulseci-webapp',
      language: 'node',
    },
    {
      name: 'api-service',
      repoUrl: 'https://github.com/yourname/pulseci-api-service',
      language: 'python',
    },
    {
      name: 'ml-pipeline',
      repoUrl: 'https://github.com/yourname/pulseci-ml-pipeline',
      language: 'java',
    },
  ];

  const createdProjects: any[] = [];
  for (const p of projects) {
    const existing = await prisma.project.findFirst({ where: { name: p.name } });
    if (existing) {
      createdProjects.push(existing);
      console.log(`⏭️  Project already exists: ${p.name}`);
    } else {
      const project = await prisma.project.create({ data: p });
      createdProjects.push(project);
      console.log(`✅ Project created: ${project.name} [${project.language}] → ID: ${project.id}`);
    }
  }

  // ── 4 Workers (language-specific + 1 general) ───────────────
  // Workers are assigned to pipelines based on language match
  const workers = [
    { name: 'Worker-Node-1',   language: 'node'   },
    { name: 'Worker-Python-1', language: 'python' },
    { name: 'Worker-Java-1',   language: 'java'   },
    { name: 'Worker-General',  language: 'any'    },
  ];

  for (const w of workers) {
    const existing = await prisma.worker.findFirst({ where: { name: w.name } });
    if (!existing) {
      await prisma.worker.create({ data: w });
      console.log(`✅ Worker created: ${w.name} [${w.language}]`);
    } else {
      // Reset worker to idle on restart
      await prisma.worker.update({
        where: { id: existing.id },
        data: { status: 'idle', currentPipelineId: null },
      });
      console.log(`🔄 Worker reset to idle: ${w.name}`);
    }
  }

  // Reset any orphaned running pipelines from previous session
  const orphaned = await prisma.pipeline.updateMany({
    where: { status: 'running' },
    data: { status: 'failed' },
  });
  if (orphaned.count > 0) {
    console.log(`⚠️  Reset ${orphaned.count} orphaned running pipelines to failed`);
  }

  console.log('\n📋 Project IDs for webhook URLs:');
  for (const p of createdProjects) {
    console.log(`   ${p.name}: POST http://localhost:5000/webhook/${p.id}`);
  }

  console.log('\n🚀 Seed complete! Start the server with: npm run dev');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
