import { useEffect, useState, type FormEvent } from 'react';
import { getGames, recommend, type Game, type Preferences, type Recommendation } from './api/client';

type Status = 'idle' | 'loading' | 'error';

export function App() {
  const [games, setGames] = useState<Game[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [query, setQuery] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [recommendationCompleted, setRecommendationCompleted] = useState(false);
  const [players, setPlayers] = useState('');
  const [maxDuration, setMaxDuration] = useState('');
  const [genre, setGenre] = useState('');
  const [maxWeight, setMaxWeight] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('');
  const [recommendationStatus, setRecommendationStatus] = useState<Status>('idle');

  useEffect(() => {
    void loadGames();
  }, []);

  async function loadGames(filters: Preferences = {}) {
    setStatus('loading');
    setMessage('');
    try {
      const result = await getGames(filters);
      setGames(result.items);
      setStatus('idle');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Unable to load games.');
    }
  }

  function currentFilters(): Preferences {
    return {
      players: players ? Number(players) : undefined,
      maxDuration: maxDuration ? Number(maxDuration) : undefined,
      genres: genre.trim() ? [genre.trim()] : undefined,
      maxWeight: maxWeight ? Number(maxWeight) : undefined,
    };
  }

  async function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRecommendations([]);
    await loadGames(currentFilters());
  }

  async function submitRecommendation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRecommendationStatus('loading');
    setRecommendationCompleted(false);
    setMessage('');
    try {
      const result = await recommend(query.trim());
      setRecommendations(result.items);
      setRecommendationStatus('idle');
      setRecommendationCompleted(true);
      setPrivacyConsent(false);
    } catch (error) {
      setRecommendationStatus('error');
      setMessage(error instanceof Error ? error.message : 'Unable to create recommendations.');
    }
  }

  return (
    <main className="page-shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">YOUR NEXT GAME NIGHT, SORTED</p>
          <h1>Find the right game for your table.</h1>
          <p className="hero-description">
            Browse by group size and play time, or describe the kind of night you have in mind.
          </p>
        </div>
        <div className="hero-mark" aria-hidden="true">B<span>G</span></div>
      </header>

      <section className="recommend-panel" aria-labelledby="ask-title">
        <div>
          <p className="eyebrow">ASK FOR A MATCH</p>
          <h2 id="ask-title">What sounds fun tonight?</h2>
        </div>
        <form className="recommend-form" onSubmit={submitRecommendation}>
          <label className="sr-only" htmlFor="prompt">Describe your game night</label>
          <input
            id="prompt"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. 4 players, under an hour, something cooperative"
            maxLength={1000}
            required
          />
          <div className="recommend-actions">
            <label className="consent-label">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(event) => setPrivacyConsent(event.target.checked)}
                required
              />
              I agree to send this prompt to OpenAI for preference parsing. Please don’t include personal information.
            </label>
            <button type="submit" disabled={recommendationStatus === 'loading' || !privacyConsent}>
              {recommendationStatus === 'loading' ? 'Finding…' : 'Find games'}
            </button>
          </div>
        </form>
        {recommendationStatus === 'error' && <p className="inline-error" role="alert">{message}</p>}
        {recommendations.length > 0 && (
          <div className="recommendations" aria-live="polite">
            <h3>Good fits for your table</h3>
            <GameGrid games={recommendations} />
          </div>
        )}
        {recommendationCompleted && recommendations.length === 0 && (
          <p className="hint">No games matched those preferences in the current catalog.</p>
        )}
      </section>

      <section className="catalog-section" aria-labelledby="catalog-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE CATALOG</p>
            <h2 id="catalog-title">Browse games</h2>
          </div>
          <span className="result-count">{games.length} {games.length === 1 ? 'game' : 'games'}</span>
        </div>

        <form className="filters" onSubmit={submitFilters}>
          <label>
            Players
            <input type="number" min="1" max="20" value={players} onChange={(event) => setPlayers(event.target.value)} />
          </label>
          <label>
            Max minutes
            <input type="number" min="1" max="1440" value={maxDuration} onChange={(event) => setMaxDuration(event.target.value)} />
          </label>
          <label>
            Genre
            <input value={genre} onChange={(event) => setGenre(event.target.value)} placeholder="Any genre" />
          </label>
          <label>
            Max complexity
            <select value={maxWeight} onChange={(event) => setMaxWeight(event.target.value)}>
              <option value="">Any</option>
              <option value="2">Easy (2/5)</option>
              <option value="3">Medium (3/5)</option>
              <option value="4">Advanced (4/5)</option>
              <option value="5">Any (5/5)</option>
            </select>
          </label>
          <button type="submit" disabled={status === 'loading'}>Apply filters</button>
        </form>

        {status === 'loading' && <p className="status" role="status">Loading the catalog…</p>}
        {status === 'error' && <p className="inline-error" role="alert">{message}</p>}
        {status === 'idle' && games.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">✦</span>
            <h3>No games in this catalog yet</h3>
            <p>Add verified game metadata to <code>data/games.csv</code> to start browsing. Each row needs a source URL.</p>
          </div>
        )}
        {status === 'idle' && games.length > 0 && <GameGrid games={games} />}
      </section>
      <footer>
        <p>Game details link to their source. Rules answers are withheld unless licensed source documents are installed.</p>
      </footer>
    </main>
  );
}

function GameGrid({ games }: { games: Array<Game | Recommendation> }) {
  return (
    <div className="game-grid">
      {games.map((game) => (
        <article className="game-card" key={game.id}>
          <div className="card-topline">
            <span className="weight">Complexity {game.weight.toFixed(1)} / 5</span>
            <span className="player-count">{game.minPlayers}–{game.maxPlayers} players</span>
          </div>
          <h3>{game.name}</h3>
          <p className="game-description">{game.description || 'No description available.'}</p>
          <div className="game-facts">
            <span>{game.minPlayTime}–{game.maxPlayTime} min</span>
            <span>{game.genres.join(' · ') || 'Uncategorized'}</span>
          </div>
          {'reason' in game && <p className="reason">{game.reason}</p>}
          <a href={game.sourceUrl} target="_blank" rel="noreferrer">View source <span aria-hidden="true">↗</span></a>
        </article>
      ))}
    </div>
  );
}
