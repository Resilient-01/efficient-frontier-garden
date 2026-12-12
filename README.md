# Efficient Frontier Garden

An interactive portfolio-visualization app split into reusable frontend and portfolio-math modules.

## Structure

- `public/index.html` — page markup
- `public/styles.css` — responsive and theme styles
- `public/app.js` — canvas UI and browser interactions
- `src/portfolio.js` — assets, covariance, projection, frontier calculations, and portfolio statistics
- `server.js` — dependency-free static file server and portfolio API

## Run

Requires Node.js 18 or newer.

```sh
npm start
```

Open `http://localhost:3000`.

## API

- `GET /api/health` — service status
- `POST /api/portfolio` — calculate a portfolio

Example:

```json
{
  "dial": 0,
  "weights": [0.45, 0.25, 0.15, 0.05, 0, 0.10]
}
```
