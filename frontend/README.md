# Frontend

React + TypeScript + Vite application. Run `npm ci` and `npm run dev`; the
development server proxies `/api` to `http://localhost:3000`.

Set `VITE_API_BASE_URL` at build time only when the API is hosted at a different
base path. Never put provider credentials in frontend environment variables.
Use `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview` for
validation.
