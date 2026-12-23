const hubVersionEl = document.getElementById('hub-version');
const overallPillEl = document.getElementById('overall-pill');
const lastCheckedEl = document.getElementById('last-checked');
const simGridEl = document.getElementById('sim-grid');
const refreshBtn = document.getElementById('refresh-btn');
const themeBtn = document.getElementById('theme-btn');

function getSystemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isResolvedDark() {
  try {
    const s = localStorage.getItem('color-scheme');
    if (s === 'dark') return true;
    if (s === 'light') return false;
  } catch {}
  return getSystemDark();
}

function syncThemeButton() {
  const dark = isResolvedDark();
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  themeBtn.textContent = dark ? 'Light Mode' : 'Dark Mode';
  themeBtn.setAttribute('aria-label', label);
  themeBtn.setAttribute('title', label);
}

const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
colorSchemeQuery.addEventListener('change', syncThemeButton);

window.addEventListener('storage', (e) => {
  if (e.key === 'color-scheme' || e.key === null) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : 'light dark');
    }
    syncThemeButton();
  }
});

themeBtn.addEventListener('click', () => {
  const nextDark = !isResolvedDark();
  const target = nextDark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="color-scheme"]');
  try {
    if (nextDark === getSystemDark()) {
      localStorage.removeItem('color-scheme');
      if (meta) meta.setAttribute('content', 'light dark');
    } else {
      localStorage.setItem('color-scheme', target);
      if (meta) meta.setAttribute('content', target);
    }
  } catch {
    if (meta) meta.setAttribute('content', target);
  }
  syncThemeButton();
});

function renderSimCard(sim) {
  const card = document.createElement('article');
  card.className = 'sim-card';

  const statusClass =
    sim.status === 'operational'
      ? 'is-ok'
      : sim.status === 'degraded'
        ? 'is-degraded'
        : 'is-down';
  const statusLabel =
    sim.status === 'operational'
      ? 'Operational'
      : sim.status === 'degraded'
        ? 'Degraded'
        : 'Offline';

  const top = document.createElement('div');
  top.className = 'sim-card-top';

  const titleBlock = document.createElement('div');
  titleBlock.className = 'sim-title-block';
  const h2 = document.createElement('h2');
  h2.textContent = sim.name;
  const metaRow = document.createElement('div');
  metaRow.className = 'sim-meta-row';

  const catPill = document.createElement('span');
  catPill.className = 'version-pill';
  catPill.textContent = sim.category;
  metaRow.appendChild(catPill);

  if (sim.version) {
    const verPill = document.createElement('span');
    verPill.className = 'version-pill';
    verPill.textContent = `v${sim.version}`;
    metaRow.appendChild(verPill);
  }

  titleBlock.append(h2, metaRow);

  const badge = document.createElement('span');
  badge.className = `health-pill ${statusClass}`;
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.setAttribute('aria-hidden', 'true');
  const badgeText = document.createElement('span');
  badgeText.textContent = statusLabel;
  badge.append(dot, badgeText);

  top.append(titleBlock, badge);

  const desc = document.createElement('p');
  desc.className = 'sim-desc';
  desc.textContent = sim.description;

  const telemetry = document.createElement('div');
  telemetry.className = 'sim-telemetry';
  const routeSpan = document.createElement('span');
  routeSpan.textContent = sim.path;
  const perfSpan = document.createElement('span');
  perfSpan.textContent =
    sim.latencyMs != null
      ? `${sim.latencyMs} ms · HTTP ${sim.httpStatus}`
      : sim.error
        ? `Check: ${sim.error}`
        : 'Unavailable';
  telemetry.append(routeSpan, perfSpan);

  const actions = document.createElement('div');
  actions.className = 'sim-actions';

  if (sim.repo) {
    const repoLink = document.createElement('a');
    repoLink.className = 'btn';
    repoLink.href = sim.repo;
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    repoLink.textContent = 'GitHub';
    actions.appendChild(repoLink);
  }

  const openLink = document.createElement('a');
  openLink.className = 'btn btn-primary';
  openLink.href = sim.path;
  openLink.textContent = 'Open Simulation →';
  actions.appendChild(openLink);

  card.append(top, desc, telemetry, actions);
  return card;
}

async function fetchStatus() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Checking…';
  try {
    const res = await fetch('/api/simulations', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    hubVersionEl.textContent = `v${data.hubVersion}`;
    const allUp = data.totalCount > 0 && data.upCount === data.totalCount;
    overallPillEl.className = `health-pill ${allUp ? 'is-ok' : data.upCount > 0 ? 'is-degraded' : 'is-down'}`;
    overallPillEl.innerHTML = `<span class="status-dot" aria-hidden="true"></span><span>${data.upCount}/${data.totalCount} Operational</span>`;

    const checkedTime = new Date(data.checkedAt).toLocaleTimeString();
    lastCheckedEl.textContent = `Last health check: ${checkedTime}`;

    simGridEl.replaceChildren(...data.simulations.map(renderSimCard));
  } catch (err) {
    overallPillEl.className = 'health-pill is-down';
    overallPillEl.innerHTML = `<span class="status-dot" aria-hidden="true"></span><span>Hub check failed</span>`;
    lastCheckedEl.textContent = err instanceof Error ? err.message : 'Unable to reach /api/simulations';
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Refresh';
  }
}

refreshBtn.addEventListener('click', fetchStatus);
syncThemeButton();
fetchStatus();
window.setInterval(fetchStatus, 30000);
