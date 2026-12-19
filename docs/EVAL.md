# AI evaluation

## Status

The current evaluation covers deterministic catalog filtering and API
validation through automated backend tests. There are not yet enough sourced
catalog records, licensed rule documents, or labeled personas to report
meaningful recommendation/RAG quality metrics.

## Planned measurements

- Rules Q&A correctness and citation support
- Abstention when retrieved evidence is insufficient
- Recommendation relevance, including Hit@5 on persona scenarios
- Comparison of at least two AI tools/models, with and without retrieval where
  applicable

## Reproducibility

Keep datasets in `../eval/`, record model/provider and evaluation settings, and
write results to `../eval/results/`. Recheck provider free-tier limits before
running larger evaluations. Do not include API keys or personal data. Do not
report a quality metric until the relevant dataset has verified expected
answers and enough cases to make the metric meaningful.

## Deterministic catalog evaluation

From the `backend/` directory, `npm run eval` reads `eval/questions.json`. Each
labeled case has this
shape:

```json
{
  "id": "four-player-short-game",
  "preferences": { "players": 4, "maxDuration": 45 },
  "expectedGameIds": ["catalog-id"],
  "forbiddenGameIds": []
}
```

The runner reports Hit@5 and violations of hard constraints/forbidden IDs to
`eval/results/latest.json`. The checked-in dataset is empty, so the runner
intentionally refuses to report a score until sourced catalog records and
reviewed expected IDs are supplied.

This runner is an offline baseline over `data/games.csv`; it does not exercise
Gemini prompt parsing or the live PostgreSQL recommendation endpoint. Backend
API tests separately verify that live recommendation filters are sent to the
PostgreSQL catalog repository.
