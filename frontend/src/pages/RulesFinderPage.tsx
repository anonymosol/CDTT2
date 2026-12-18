import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Lightbulb, Send, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import { isDemo, type Recommendations } from '../api/models';
import { GameCover, GameMeta, Loading, PageIntro } from '../components/ui';

const examples = [
  'Game hợp tác cho 4 người, khoảng 30 phút',
  'Game dễ học cho gia đình có trẻ em',
  'Game tiệc nhóm cho 6 người',
];

export default function RulesFinderPage() {
  const [query, setQuery] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [result, setResult] = useState<Recommendations>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function search(event?: FormEvent) {
    event?.preventDefault();
    if (loading) return;
    const prompt = query.trim();
    if (prompt.length < 3 || prompt.length > 1000) {
      setError('Hãy mô tả nhu cầu từ 3 đến 1.000 ký tự.');
      return;
    }
    if (!isDemo && !privacyConsent) {
      setError('Đồng ý gửi mô tả đến dịch vụ AI trước khi tìm game.');
      return;
    }

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    setResult(undefined);
    try {
      const response = await api.recommend(prompt, [], controller.signal, privacyConsent);
      if (!controller.signal.aborted) setResult(response);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="content-page">
      <PageIntro eyebrow="TÌM GAME TRƯỚC, HỎI LUẬT SAU" title="Bạn muốn tìm hiểu luật game nào?">
        <p>
          Mô tả nhóm chơi và sở thích. AI sẽ gợi ý game trong danh mục; chọn một game để bắt đầu
          hỏi luật.
        </p>
      </PageIntro>

      <section className="recommend-form-card" aria-label="Tìm game để hỏi luật">
        <div className="assistant-label">
          <span className="assistant-icon"><Sparkles size={21} /></span>
          <div>
            <strong>Tìm game bằng mô tả</strong>
            <p>Ví dụ số người chơi, thời gian hoặc thể loại bạn thích.</p>
          </div>
        </div>
        <form onSubmit={(event) => void search(event)}>
          <label className="sr-only" htmlFor="rules-game-query">Mô tả game muốn tìm</label>
          <textarea
            id="rules-game-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ví dụ: Tụi mình có 4 người, muốn chơi game hợp tác khoảng 30 phút…"
            maxLength={1000}
            rows={4}
          />
          <div className="composer-bottom">
            <span>{query.length}/1.000</span>
            <button
              className="button primary"
              type="submit"
              disabled={loading || query.trim().length < 3 || (!isDemo && !privacyConsent)}
            >
              Tìm game
              <Send size={16} />
            </button>
          </div>
          {!isDemo && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(event) => {
                  setPrivacyConsent(event.target.checked);
                  setError('');
                }}
              />
              Tôi đồng ý gửi mô tả này đến nhà cung cấp AI để phân tích.
            </label>
          )}
        </form>
        <div className="example-chips">
          <span>Thử một ý tưởng:</span>
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuery(example);
                document.getElementById('rules-game-query')?.focus();
              }}
            >
              {example}
              <ArrowRight size={13} />
            </button>
          ))}
        </div>
      </section>

      {isDemo && (
        <p className="demo-explanation">
          <Lightbulb size={16} />
          Chế độ demo dùng gợi ý mẫu, chưa gửi yêu cầu đến AI thật.
        </p>
      )}

      {loading ? (
        <Loading label="Đang tìm game phù hợp…" />
      ) : error ? (
        <div className="state-box error-state" role="alert">
          <h2>Chưa tìm được game</h2>
          <p>{error}</p>
          <button className="button secondary" onClick={() => void search()}>Thử lại</button>
        </div>
      ) : result ? (
        <section className="recommend-results" aria-live="polite">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CHỌN GAME ĐỂ HỎI LUẬT</span>
              <h2>{result.items.length ? 'Game phù hợp với bạn' : 'Chưa tìm thấy game phù hợp'}</h2>
              <p className="muted">{result.interpretation}</p>
            </div>
            <span className="result-mode">
              {result.mode === 'demo' ? 'Gợi ý mẫu' : 'Danh mục PostgreSQL'}
            </span>
          </div>
          {result.items.length ? (
            <div className="game-grid">
              {result.items.map(({ game, reason }) => (
                <article className="game-card" key={game.id}>
                  <div className="card-art"><GameCover game={game} /></div>
                  <div className="card-content">
                    <div className="card-genre">{game.genres?.slice(0, 2).join(' · ') || 'Boardgame'}</div>
                    <h3>{game.name}</h3>
                    <p className="card-tagline">
                      {game.tagline || game.description || 'Một lựa chọn cho buổi chơi của bạn.'}
                    </p>
                    <GameMeta game={game} />
                    <p className="recommendation-reason">
                      <Sparkles size={15} />
                      <span>{reason}</span>
                    </p>
                    <Link className="button primary" to={`/games/${encodeURIComponent(game.id)}/rules`}>
                      Hỏi luật game này
                      <ArrowRight size={16} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="muted">Thử mô tả thêm số người chơi, thời gian hoặc thể loại mong muốn.</p>
          )}
        </section>
      ) : (
        <div className="recommend-tip">
          <Lightbulb size={22} />
          <div>
            <h3>Bạn đã có game trong đầu?</h3>
            <p>
              Hãy mô tả kiểu game hoặc nhóm chơi để xem gợi ý. Sau khi chọn game, bạn sẽ vào trang
              hỏi đáp riêng cho game đó.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
