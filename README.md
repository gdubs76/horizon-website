# Horizon Website

Static marketing site for Horizon, an independent performance-testing consultancy.

## Files
- `index.html` – main page
- `style.css`, `base.css` – styles
- `app.js`, `config.js` – scripts
- `assets/` – images

## Run locally
Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

## Deploy
Works on any static host (GitHub Pages, Netlify, Cloudflare Pages).

## Automatic deployment
`.github/workflows/deploy.yml` publishes the site to GitHub Pages on every push to `main` (or manually from the Actions tab).

One-time setup: Settings → Pages → Source: **GitHub Actions**.
Note: on a free GitHub plan, Pages requires the repository to be public.
