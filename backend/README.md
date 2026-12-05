# Backend

Express + TypeScript API. Start locally with `npm ci` followed by `npm run dev`.
The server reads the sourced game catalog from `../data/games.csv` relative to
the backend working directory. Natural-language preference parsing uses
`OPENAI_API_KEY` and `OPENAI_MODEL`; both are server-side settings.

Available scripts: `npm run dev`, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build`, and `npm start`.
