# Deployment Guide (Free / Low-Cost Hosting)

## Persistent Storage Notice
Some free hosting platforms (e.g., Render free tier, Vercel serverless) use ephemeral filesystems that reset on restart/deploy.
For JSON file storage to persist:
1. **Recommended:** Deploy the backend to a host with a persistent disk (e.g., Railway, Fly.io with a mounted volume, or a VPS) and point `DATA_DIR` to the mounted volume path.
2. **Alternative:** Implement the `StorageAdapter` interface in `backend/src/storage/storageAdapter.ts` backed by an external JSON-compatible store (e.g., Upstash Redis, S3/R2, orTurso/KV).

## Build Commands
- **Backend:** `cd backend && npm install && npm run build && npm start`
- **Frontend:** `cd frontend && npm install && npm run build` (serve `frontend/dist` via Vercel, Netlify, or Cloudflare Pages)

## Required Production Environment Variables
- `NODE_ENV=production`
- `PORT=4000`
- `JWT_SECRET` (64+ char random hex)
- `PIN_ENCRYPTION_KEY` (32+ char random secret)
- `CORS_ORIGIN` (exact frontend origin, e.g. `https://your-app.vercel.app`)
- `PUBLIC_BASE_URL` (exact frontend origin for WhatsApp links)
- `DATA_DIR` (persistent volume path)
