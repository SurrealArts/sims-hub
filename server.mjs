import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

export async function readHubVersion() {
  try {
    return (await fs.readFile(path.join(__dirname, 'VERSION'), 'utf8')).trim() || '0.1.0';
  } catch {
    const pkg = JSON.parse(await fs.readFile(path.join(__dirname, 'package.json'), 'utf8'));
    return pkg.version || '0.1.0';
  }
}

export async function loadSimulationsConfig() {
  if (process.env.SIMS_CONFIG) {
    try {
      const parsed = JSON.parse(process.env.SIMS_CONFIG);
      if (Array.isArray(parsed)) return parsed;
    } catch (err) {
      console.error('Invalid SIMS_CONFIG JSON, falling back to sims.json:', err);
    }
  }
  const raw = await fs.readFile(path.join(__dirname, 'sims.json'), 'utf8');
  return JSON.parse(raw);
}

export async function probeSimulation(sim) {
  const urls = Array.isArray(sim.healthUrls) ? sim.healthUrls : [];
  let lastError = 'No health endpoints configured';

  for (const url of urls) {
    const started = performance.now();
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json, text/plain' },
        signal: AbortSignal.timeout(2500)
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }

      const bodyText = await res.text();
      let remoteVersion = sim.version ?? null;
      let remoteStatus = 'ok';
      try {
        const json = JSON.parse(bodyText);
        if (json && typeof json === 'object') {
          if (typeof json.version === 'string' && json.version.trim()) {
            remoteVersion = json.version.trim();
          }
          if (typeof json.status === 'string' && json.status.trim()) {
            remoteStatus = json.status.trim();
          }
        }
      } catch {
        // Plain-text "ok" health response
      }

      return {
        id: sim.id,
        name: sim.name,
        category: sim.category || 'Simulation',
        description: sim.description || '',
        path: sim.path,
        repo: sim.repo || null,
        status: remoteStatus === 'ok' ? 'operational' : 'degraded',
        httpStatus: res.status,
        latencyMs,
        version: remoteVersion,
        checkedAt: new Date().toISOString()
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    id: sim.id,
    name: sim.name,
    category: sim.category || 'Simulation',
    description: sim.description || '',
    path: sim.path,
    repo: sim.repo || null,
    status: 'down',
    httpStatus: null,
    latencyMs: null,
    version: sim.version ?? null,
    error: lastError,
    checkedAt: new Date().toISOString()
  };
}

export function createHubServer({ simsConfigOverride } = {}) {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/healthz') {
      const hubVersion = await readHubVersion();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(
        JSON.stringify({
          status: 'ok',
          name: 'Sims Hub',
          version: hubVersion
        })
      );
      return;
    }

    if (pathname === '/api/simulations') {
      const [hubVersion, sims] = await Promise.all([
        readHubVersion(),
        simsConfigOverride ? Promise.resolve(simsConfigOverride) : loadSimulationsConfig()
      ]);
      const results = await Promise.all(sims.map((sim) => probeSimulation(sim)));
      const upCount = results.filter((r) => r.status === 'operational').length;

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(
        JSON.stringify({
          hubVersion,
          checkedAt: new Date().toISOString(),
          upCount,
          totalCount: results.length,
          simulations: results
        })
      );
      return;
    }

    const relPath = pathname === '/' ? '/index.html' : pathname;
    const resolved = path.normalize(path.join(PUBLIC_DIR, relPath));
    if (!resolved.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    try {
      const data = await fs.readFile(resolved);
      const ext = path.extname(resolved);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
      });
      res.end(data);
    } catch {
      try {
        const html = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end(html);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
      }
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const server = createHubServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`sims-hub listening on http://0.0.0.0:${port}`);
  });
}
