import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createHubServer } from '../server.mjs';

test('sims-hub serves /healthz and probes running simulations in /api/simulations', async () => {
  const mockSim = http.createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', name: 'SigFlow Sim', version: '1.0.0' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockSim.listen(0, '127.0.0.1', resolve));
  const simPort = mockSim.address().port;

  const hub = createHubServer({
    simsConfigOverride: [
      {
        id: 'sigflow',
        name: 'SigFlow Sim',
        category: 'Control Systems',
        description: 'SFG & Block Diagram solver',
        path: '/sigflow/',
        healthUrls: [`http://127.0.0.1:${simPort}/healthz`]
      }
    ]
  });

  await new Promise((resolve) => hub.listen(0, '127.0.0.1', resolve));
  const hubPort = hub.address().port;

  try {
    const hz = await fetch(`http://127.0.0.1:${hubPort}/healthz`);
    assert.equal(hz.status, 200);
    const hzJson = await hz.json();
    assert.equal(hzJson.status, 'ok');
    assert.match(hzJson.version, /^\d+\.\d+\.\d+$/);

    const api = await fetch(`http://127.0.0.1:${hubPort}/api/simulations`);
    assert.equal(api.status, 200);
    const apiJson = await api.json();
    assert.equal(apiJson.upCount, 1);
    assert.equal(apiJson.totalCount, 1);
    assert.equal(apiJson.simulations[0].status, 'operational');
    assert.equal(apiJson.simulations[0].version, '1.0.0');
  } finally {
    await new Promise((resolve) => hub.close(resolve));
    await new Promise((resolve) => mockSim.close(resolve));
  }
});
