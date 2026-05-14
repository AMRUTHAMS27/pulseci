import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const STATUS_COLORS: Record<string, string> = {
  pending: '#e3b341',
  running: '#1f6feb',
  success: '#238636',
  failed:  '#da3633',
  skipped: '#6e7681',
};

const PRIORITY_COLORS: Record<string, string> = {
  CRITICAL: '#ff7b72',
  HIGH:     '#ffa657',
  MEDIUM:   '#e3b341',
  LOW:      '#8b949e',
};

const STAGES = ['Init', 'Build', 'Test', 'Deploy'];

function PriorityBadge({ score }: { score: number }) {
  const label = score >= 60 ? 'CRITICAL' : score >= 40 ? 'HIGH' : score >= 20 ? 'MEDIUM' : 'LOW';
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4,
      background: PRIORITY_COLORS[label] + '22',
      color: PRIORITY_COLORS[label], border: `1px solid ${PRIORITY_COLORS[label]}44`,
    }}>
      {label} {score}
    </span>
  );
}

function StatusDot({ status }: { status: string }) {
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: STATUS_COLORS[status] || '#8b949e',
      boxShadow: status === 'running' ? `0 0 6px ${STATUS_COLORS.running}` : 'none',
      marginRight: 6,
    }} />
  );
}

function MiniPipeline({ jobs }: { jobs: any[] }) {
  return (
    <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
      {STAGES.map(stage => {
        const job = jobs.find(j => j.stageName === stage);
        const status = job?.status || 'pending';
        const icon = status === 'success' ? '✓' : status === 'failed' ? '✗' : status === 'running' ? '⟳' : status === 'skipped' ? '–' : '○';
        return (
          <div key={stage} style={{
            flex: 1, padding: '4px 6px', borderRadius: 5, fontSize: 11, textAlign: 'center',
            background: STATUS_COLORS[status] + '22',
            border: `1px solid ${STATUS_COLORS[status]}44`,
            color: STATUS_COLORS[status],
          }}>
            {icon} {stage}
          </div>
        );
      })}
    </div>
  );
}

function WorkerCard({ worker }: { worker: any }) {
  return (
    <div style={{
      background: '#161b22', border: `1px solid ${worker.status === 'busy' ? '#1f6feb55' : '#30363d'}`,
      borderRadius: 8, padding: '12px 14px',
      boxShadow: worker.status === 'busy' ? '0 0 12px #1f6feb22' : 'none',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 600, fontSize: 13 }}>⚙ {worker.name}</span>
        <span style={{
          fontSize: 11, padding: '2px 8px', borderRadius: 4,
          background: STATUS_COLORS[worker.status] + '22',
          color: STATUS_COLORS[worker.status] || '#8b949e',
        }}>
          {worker.status.toUpperCase()}
        </span>
      </div>
      <div style={{ color: '#8b949e', fontSize: 12, marginTop: 4 }}>
        Lang: <strong style={{ color: '#e6edf3' }}>{worker.language}</strong>
        {' · '}Jobs done: <strong style={{ color: '#e6edf3' }}>{worker.totalJobsDone}</strong>
      </div>
      {worker.currentPipeline && (
        <div style={{ marginTop: 6, fontSize: 11, color: '#79c0ff' }}>
          ▶ {worker.currentPipeline.project?.name}: {worker.currentPipeline.branch}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [pipelines, setPipelines]   = useState<any[]>([]);
  const [workers, setWorkers]       = useState<any[]>([]);
  const [stats, setStats]           = useState<any>({});
  const [filter, setFilter]         = useState('all');
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const { token, logout }           = useAuth();
  const navigate                    = useNavigate();

  const headers = { Authorization: `Bearer ${token}` };

  async function fetchAll() {
    try {
      const [pRes, wRes, sRes] = await Promise.all([
        axios.get(`${API}/api/pipelines`, { headers }),
        axios.get(`${API}/api/workers`,   { headers }),
        axios.get(`${API}/api/pipelines/stats/summary`, { headers }),
      ]);
      setPipelines(pRes.data);
      setWorkers(wRes.data);
      setStats(sRes.data);
      setLastUpdate(new Date());
    } catch { /* silent */ }
  }

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 3000);
    return () => clearInterval(interval);
  }, []);

  const filtered = filter === 'all' ? pipelines : pipelines.filter(p => p.status === filter);

  return (
    <div style={{ minHeight: '100vh', background: '#0d1117' }}>

      {/* Header */}
      <div style={{ background: '#161b22', borderBottom: '1px solid #30363d', padding: '14px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 22 }}>⚡</span>
          <span style={{ fontWeight: 700, fontSize: 18 }}>PulseCI</span>
          <span style={{ color: '#8b949e', fontSize: 13 }}>Distributed CI/CD Engine</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ color: '#8b949e', fontSize: 12 }}>
            🔄 {lastUpdate.toLocaleTimeString()}
          </span>
          <button onClick={logout} style={{ background: 'none', border: '1px solid #30363d', color: '#8b949e', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 }}>
            Sign out
          </button>
        </div>
      </div>

      <div style={{ padding: '24px 28px', maxWidth: 1300, margin: '0 auto' }}>

        {/* Stats Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: 'Total',   value: stats.total   || 0, color: '#8b949e' },
            { label: 'Pending', value: stats.pending  || 0, color: '#e3b341' },
            { label: 'Running', value: stats.running  || 0, color: '#1f6feb' },
            { label: 'Success', value: stats.success  || 0, color: '#238636' },
            { label: 'Failed',  value: stats.failed   || 0, color: '#da3633' },
          ].map(s => (
            <div key={s.label} style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: '14px 18px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ color: '#8b949e', fontSize: 12, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 20 }}>

          {/* Pipeline List */}
          <div>
            {/* Filter Tabs */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {['all','pending','running','success','failed'].map(f => (
                <button key={f} onClick={() => setFilter(f)} style={{
                  padding: '5px 14px', borderRadius: 6, fontSize: 13, cursor: 'pointer',
                  border: `1px solid ${filter === f ? STATUS_COLORS[f] || '#8957e5' : '#30363d'}`,
                  background: filter === f ? (STATUS_COLORS[f] || '#8957e5') + '22' : 'transparent',
                  color: filter === f ? STATUS_COLORS[f] || '#e6edf3' : '#8b949e',
                }}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 60, color: '#8b949e' }}>
                <div style={{ fontSize: 40 }}>⚡</div>
                <div style={{ marginTop: 12 }}>No pipelines yet. Run the traffic simulator!</div>
                <code style={{ display: 'block', marginTop: 8, fontSize: 12, color: '#58a6ff' }}>
                  cd backend && npm run simulate:traffic
                </code>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filtered.map(p => (
                  <div
                    key={p.id}
                    onClick={() => navigate(`/pipeline/${p.id}`)}
                    style={{
                      background: '#161b22',
                      border: `1px solid ${p.status === 'running' ? '#1f6feb55' : '#30363d'}`,
                      borderRadius: 8, padding: '14px 16px', cursor: 'pointer',
                      transition: 'border-color 0.2s',
                      boxShadow: p.status === 'running' ? '0 0 10px #1f6feb22' : 'none',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <StatusDot status={p.status} />
                          <span style={{ fontWeight: 600, color: '#e6edf3' }}>
                            {p.project?.name}
                          </span>
                          <span style={{ color: '#79c0ff', fontSize: 13 }}>:{p.branch}</span>
                          <PriorityBadge score={p.priority} />
                        </div>
                        <div style={{ fontSize: 12, color: '#8b949e', paddingLeft: 14 }}>
                          {p.commitMessage?.slice(0, 70)}{p.commitMessage?.length > 70 ? '…' : ''}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontSize: 11, color: '#8b949e' }}>
                        <div style={{ color: STATUS_COLORS[p.status], fontWeight: 600, marginBottom: 2 }}>
                          {p.status.toUpperCase()}
                        </div>
                        {p.workerId && (
                          <div>Worker assigned</div>
                        )}
                        <div>{new Date(p.createdAt).toLocaleTimeString()}</div>
                      </div>
                    </div>
                    <MiniPipeline jobs={p.jobs || []} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Workers Sidebar */}
          <div>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: '#8b949e', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
              Workers
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {workers.map(w => <WorkerCard key={w.id} worker={w} />)}
            </div>

            <h3 style={{ fontSize: 14, fontWeight: 600, color: '#8b949e', margin: '20px 0 10px', textTransform: 'uppercase', letterSpacing: 1 }}>
              Priority Guide
            </h3>
            <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: 14 }}>
              {[
                { label: 'CRITICAL', desc: 'hotfix/* branch + critical keyword', score: '60+' },
                { label: 'HIGH',     desc: 'main/master branch',                  score: '40+' },
                { label: 'MEDIUM',   desc: 'release/* or bugfix commit',          score: '20+' },
                { label: 'LOW',      desc: 'feature/* branch',                    score: '<20' },
              ].map(r => (
                <div key={r.label} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: PRIORITY_COLORS[r.label], fontSize: 12, fontWeight: 600 }}>{r.label}</span>
                    <span style={{ color: '#8b949e', fontSize: 11 }}>Score {r.score}</span>
                  </div>
                  <div style={{ color: '#6e7681', fontSize: 11 }}>{r.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
