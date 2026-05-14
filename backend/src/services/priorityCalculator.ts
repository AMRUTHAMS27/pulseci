// ============================================================
// Priority Calculator — Core scheduling intelligence of PulseCI
// ============================================================
// Priority is NOT random. Every push gets a deterministic score
// based on 5 real-world criteria:
//
//  1. Branch type       (hotfix > main > release > develop > feature)
//  2. Commit message    (keywords like "critical", "urgent", "hotfix")
//  3. Project language  (production services score higher)
//  4. Time sensitivity  (commits after business hours get bumped)
//  5. Queue age boost   (anti-starvation: older jobs get +1 every 30s)
// ============================================================

export interface PriorityInput {
  branch: string;
  commitMessage: string;
  language: string;
  projectName: string;
  createdAt?: Date;
}

export interface PriorityResult {
  score: number;
  reasons: string[];
  label: string;
}

export function calculatePriority(input: PriorityInput): PriorityResult {
  let score = 0;
  const reasons: string[] = [];

  // ── 1. BRANCH TYPE ──────────────────────────────────────────
  const branch = input.branch.toLowerCase();

  if (branch.startsWith('hotfix/') || branch === 'hotfix') {
    score += 50;
    reasons.push('Hotfix branch (+50)');
  } else if (branch === 'main' || branch === 'master') {
    score += 30;
    reasons.push('Main/master branch (+30)');
  } else if (branch.startsWith('release/')) {
    score += 25;
    reasons.push('Release branch (+25)');
  } else if (branch === 'develop' || branch === 'dev') {
    score += 10;
    reasons.push('Develop branch (+10)');
  } else if (branch.startsWith('feature/')) {
    score += 5;
    reasons.push('Feature branch (+5)');
  } else {
    score += 0;
    reasons.push('Unknown branch (+0)');
  }

  // ── 2. COMMIT MESSAGE KEYWORDS ───────────────────────────────
  const msg = input.commitMessage.toLowerCase();

  if (msg.includes('[skip ci]')) {
    return { score: -1, reasons: ['[skip ci] detected — skipping pipeline'], label: 'SKIP' };
  }

  const criticalKeywords = ['critical', 'urgent', 'hotfix', 'emergency', 'security', 'vulnerability', 'cve'];
  const mediumKeywords   = ['fix', 'patch', 'bugfix', 'regression'];
  const lowKeywords      = ['docs', 'readme', 'style', 'lint', 'format', 'typo'];

  if (criticalKeywords.some(k => msg.includes(k))) {
    score += 20;
    reasons.push('Critical keyword in commit message (+20)');
  } else if (mediumKeywords.some(k => msg.includes(k))) {
    score += 10;
    reasons.push('Bug-fix keyword in commit message (+10)');
  } else if (lowKeywords.some(k => msg.includes(k))) {
    score -= 5;
    reasons.push('Low-impact commit keyword (-5)');
  }

  // ── 3. PROJECT / LANGUAGE IMPORTANCE ────────────────────────
  // api-service and ml-pipeline are considered production-critical
  const projectName = input.projectName.toLowerCase();
  if (projectName.includes('api') || projectName.includes('backend')) {
    score += 10;
    reasons.push('API/backend service (production-critical, +10)');
  } else if (projectName.includes('ml') || projectName.includes('pipeline')) {
    score += 8;
    reasons.push('ML pipeline service (+8)');
  } else {
    score += 5;
    reasons.push('Frontend/webapp service (+5)');
  }

  // ── 4. TIME-OF-DAY SENSITIVITY ───────────────────────────────
  const hour = new Date().getHours();
  const isOffHours = hour < 8 || hour > 18; // before 8am or after 6pm
  if (isOffHours) {
    score += 5;
    reasons.push('Off-hours commit — elevated urgency (+5)');
  }

  // ── 5. LABEL ─────────────────────────────────────────────────
  let label = 'LOW';
  if (score >= 60) label = 'CRITICAL';
  else if (score >= 40) label = 'HIGH';
  else if (score >= 20) label = 'MEDIUM';

  return { score, reasons, label };
}

// Anti-starvation: called by scheduler to boost old pending jobs
export function getStarvationBoost(createdAt: Date): number {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  const ageMinutes = ageMs / 60000;
  // +1 priority for every 30 seconds waiting, capped at +20
  return Math.min(Math.floor(ageMinutes * 2), 20);
}
