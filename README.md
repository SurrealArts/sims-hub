# Sims Hub (`sims.anatoarchives.win`)

Lightweight live-status directory and launcher for hosted simulations (As of v0.1.0), probing `/healthz` endpoints on each configured simulation container and routing directly into subpaths such as `/sigflow/`.

## Configuration

Simulations are configured via `sims.json` (or `SIMS_CONFIG` JSON env var array in Dokploy) and served on `PORT` (default `3000`).

- `GET /healthz`: Hub liveness & version JSON
- `GET /api/simulations`: Live health probe results (`status`, `latencyMs`, remote `version`)

## Releases & GHCR Publishing

```bash
python3 tools/bump_version.py X.Y.Z
git commit -am "chore(release): X.Y.Z"
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin main vX.Y.Z
```
