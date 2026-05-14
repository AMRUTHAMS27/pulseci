import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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

const STATUS_ICONS: Record<string, string> = {
  pending: '○',
  running: '⟳',
  success: '✓',
  failed:  '✗',
  skipped: '–',
};

function duration(start: string, end: string): string {
  if (!start) return '—';
  const ms = new Date(end || Date.now()).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function PipelineDetail() {
  const { id }           = useParams<{ id: string }>();
  const [pipeline, setPipeline] = useState<any>(null);
  const [loading, setLoading]   = useState(true);
  const { token }        = useAuth();
  const navigate         = useNavigate();

  const headers = { Authorization: `Bearer ${token}` };

  async function fetchPipeline() {
    try {
      const res = await axios.get(`${API}/api/pipelines/${id}`, { headers });
      setPipeline(res.data);
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPipeline();
    const interval = setInterval(fetchPipeline, 2000);
    return () => clearInterval(interval);
  }, [id]);

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0d1117', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b949e' }}>
      Loading pipeline...
    </div>
  );

  if (!pipeline) return (
    <div style={{ minHeight: '100vh', background: '#0d1117', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f85149' }}>
      Pipeline not found.
    </div>
  );

  const statusColor = STATUS_COLORS[pipeline.status] || '#8b949e';

  return (
    <div style={{ minHeight: '100vh', background: '#0d1117' }}>
      {/* Header */}
      <div style={{ background: '#161b22', borderBottom: '1px solid #30363d', padding: '14px 28px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <button onClick={() => navigate('/')} style={{ background: 'none', border: '1px solid #30363d', color: '#8b949e', borderRadius: 6, padding: '5px 12px', cursor: 'pointer', fontSize: 13 }}>
          ← Back
        </button>
        <span style={{ fontSize: 20 }}>⚡</span>
        <span style={{ fontWeight: 700, fontSize: 17 }}>PulseCI</span>
        <span style={{ color: '#8b949e' }}>/</span>
        <span style={{ color: '#79c0ff' }}>{pipeline.project?.name}</span>
        <span style={{ color: '#8b949e' }}>/</span>
        <span style={{ color: '#e6edf3' }}>{pipeline.branch}</span>
      </div>

      <div style={{ padding: '28px', maxWidth: 1000, margin: '0 auto' }}>
        {/* Pipeline Summary */}
        <div style={{ background: '#161b22', border: `1px solid ${statusColor}44`, borderRadius: 10, padding: '20px 24px', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{
                  fontSize: 13, fontWeight: 700, padding: '3px 10px', borderRadius: 6,
                  background: statusColor + '22', color: statusColor,
                  border: `1px solid ${statusColor}55`,
                }}>
                  {STATUS_ICONS[pipeline.status]} {pipeline.status.toUpperCase()}
                </span>
                <span style={{ color: '#8b949e', fontSize: 13 }}>Priority Score:</span>
                <span style={{ color: '#e3b341', fontWeight: 700 }}>{pipeline.priority}</span>
              </div>
              <div style={{ fontSize: 15, color: '#e6edf3', fontWeight: 600, marginBottom: 4 }}>
                {pipeline.commitMessage}
              </div>
              <div style={{ color: '#8b949e', fontSize: 13 }}>
                Commit <code style={{ color: '#79c0ff' }}>{pipeline.commit}</code>
                {' · '}Branch <code style={{ color: '#79c0ff' }}>{pipeline.branch}</code>
                {' · '}Repo <code style={{ color: '#79c0ff' }}>{pipeline.project?.repoUrl?.replace('https://github.com/', '')}</code>
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: 12, color: '#8b949e' }}>
              <div>Triggered: {new Date(pipeline.createdAt).toLocaleString()}</div>
              {pipeline.startedAt && <div>Started: {new Date(pipeline.startedAt).toLocaleString()}</div>}
              {pipeline.finishedAt && (
                <div>Duration: <strong style={{ color: '#e6edf3' }}>{duration(pipeline.startedAt, pipeline.finishedAt)}</strong></div>
              )}
              {pipeline.workerId && <div style={{ marginTop: 4, color: '#58a6ff' }}>Worker assigned ✓</div>}
            </div>
          </div>
        </div>

        {/* Stage Pipeline Visual */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 28 }}>
          {(pipeline.jobs || []).map((job: any, i: number) => {
            const color = STATUS_COLORS[job.status] || '#8b949e';
            return (
              <div key={job.id} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                <div style={{
                  flex: 1, padding: '10px 14px', borderRadius: 8,
                  background: color + '18', border: `1px solid ${color}55`,
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: 18, color }}>{STATUS_ICONS[job.status]}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color, marginTop: 2 }}>{job.stageName}</div>
                  <div style={{ fontSize: 10, color: '#8b949e', marginTop: 2 }}>
                    {duration(job.startedAt, job.finishedAt)}
                  </div>
                </div>
                {i < (pipeline.jobs.length - 1) && (
                  <div style={{ width: 28, height: 2, background: '#30363d', flexShrink: 0 }} />
                )}
              </div>
            );
          })}
        </div>

        {/* Stage Logs */}
        <h3 style={{ fontSize: 15, fontWeight: 600, color: '#8b949e', marginBottom: 14, textTransform: 'uppercase', letterSpacing: 1 }}>
          Stage Logs
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(pipeline.jobs || []).map((job: any) => {
            const color = STATUS_COLORS[job.status] || '#8b949e';
            return (
              <div key={job.id} style={{ background: '#161b22', border: `1px solid ${color}33`, borderRadius: 8, overflow: 'hidden' }}>
                {/* Stage Header */}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 16px', background: color + '11', borderBottom: `1px solid ${color}33`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color, fontSize: 15 }}>{STATUS_ICONS[job.status]}</span>
                    <span style={{ fontWeight: 600, color: '#e6edf3' }}>{job.stageName}</span>
                    <span style={{
                      fontSize: 11, padding: '1px 7px', borderRadius: 4,
                      background: color + '22', color,
                    }}>
                      {job.status}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, color: '#8b949e' }}>
                    {job.startedAt ? duration(job.startedAt, job.finishedAt) : 'Not started'}
                  </span>
                </div>

                {/* Log Output */}
                <pre style={{
                  padding: '14px 16px', fontSize: 12,
                  color: job.status === 'failed' ? '#f85149' : job.status === 'skipped' ? '#6e7681' : '#7ee787',
                  fontFamily: "'Fira Code', 'Cascadia Code', monospace",
                  margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6,
                  background: 'transparent',
                  minHeight: 40,
                }}>
                  {job.logs || (job.status === 'pending' ? '⏳ Waiting to execute...' : '...')}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
