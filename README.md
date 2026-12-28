# NuData

Personal Real Estate Workspace.

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Deployment

GitHub Actions builds and deploys the app to GitHub Pages on every push to `main`.

The Vite base path and PWA scope are configured for:

`https://hrthksbn2.github.io/NuData/`

## Architecture principles

- Independent repository and deployment.
- Adaptive desktop, tablet, and mobile presentation.
- Local-first data architecture planned around IndexedDB.
- Cloud sync can be added without replacing local records.
- PWA updates are offered to the user instead of silently reloading the app.
- App data must remain separate from service-worker asset caches.
