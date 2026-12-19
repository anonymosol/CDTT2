import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  Clock3,
  Dice5,
  LoaderCircle,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '../api/client';
import { genreLabels } from '../api/catalog';
import { useApp } from '../store/AppProvider';
import { shelfLabels, type Game, type ShelfFlag, type UserGame } from '../api/models';

export function Loading({ label = 'Đang tìm những lựa chọn dành cho bạn…' }: { label?: string }) {
  return (
    <div className="state-box" role="status">
      <LoaderCircle className="spin" size={27} />
      <p>{label}</p>
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="state-box error-state" role="alert">
      <AlertCircle size={29} />
      <h2>Có một chút gián đoạn</h2>
      <p>{message}</p>
      {retry && (
        <button className="button secondary" onClick={retry}>
          Thử lại
        </button>
      )}
    </div>
  );
}
export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="state-box empty-state">
      <div className="state-icon">
        <Dice5 size={29} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => {
      dialog.current?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault();
        closeRef.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeRef.current();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" aria-label="Đóng hộp thoại" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
const publishedArataCovers = import.meta.glob<string>(
  '/src/assets/arata/published/*.{webp,jpg}',
  { eager: true, import: 'default', query: '?url' },
);

// Enumerate preview filenames without importing them into a build.
const localArataCovers = new Set(
  import.meta.env.DEV ? Object.keys(import.meta.glob('/src/assets/arata/*.{webp,jpg}')) : [],
);

export function GameCover({ game, className = '' }: { game: Game; className?: string }) {
  const localPath = `/src/assets/arata/${game.id}`;
  const localCover = import.meta.env.DEV
    ? [`${localPath}.webp`, `${localPath}.jpg`].find((path) => localArataCovers.has(path))
    : undefined;
  const publishedPath = `/src/assets/arata/published/${game.id}`;
  const publishedCover =
    publishedArataCovers[`${publishedPath}.webp`] ??
    publishedArataCovers[`${publishedPath}.jpg`];
  const arataCover = publishedCover ?? localCover;
  const imageUrl = arataCover ?? game.imageUrl;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  return (
    <div className={`game-cover ${className}`} style={{ backgroundColor: game.color || '#d8dfd3' }}>
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={`Minh họa ${game.name}`}
          loading="lazy"
          style={arataCover ? { objectFit: 'contain' } : undefined}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="cover-fallback">
          <Dice5 size={42} />
          <span>{game.name}</span>
        </div>
      )}
    </div>
  );
}
export function GameMeta({ game }: { game: Game }) {
  return (
    <div className="game-meta">
      <span>
        <Users size={14} />
        {game.minPlayers !== undefined &&
        game.minPlayers !== null &&
        game.maxPlayers !== undefined &&
        game.maxPlayers !== null
          ? `${game.minPlayers}–${game.maxPlayers} người`
          : 'Chưa rõ số người'}
      </span>
      <span>
        <Clock3 size={14} />
        {game.duration
          ? `${game.duration} phút`
          : game.minPlayTime !== undefined &&
              game.minPlayTime !== null &&
              game.maxPlayTime !== undefined &&
              game.maxPlayTime !== null
            ? `${game.minPlayTime}–${game.maxPlayTime} phút`
            : 'Chưa rõ thời lượng'}
      </span>
      <span className="difficulty">
        <span aria-hidden="true">◷</span>
        {game.weight === undefined
          ? 'Chưa rõ độ khó'
          : game.weight <= 2
            ? 'Dễ làm quen'
            : game.weight <= 3
              ? 'Vừa sức'
              : 'Thử thách'}
      </span>
    </div>
  );
}
export function GameCard({ game, reason }: { game: Game; reason?: string }) {
  const { records, update, sessionLoading, shelfLoading, shelfError, notify } = useApp();
  const record = records.find((item) => item.gameId === game.id);
  const [saving, setSaving] = useState(false);
  async function save(patch: Partial<Omit<UserGame, 'gameId'>>) {
    setSaving(true);
    try {
      await update(game.id, patch);
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <article className="game-card" data-testid="game-card">
      <div className="card-art">
        <Link to={`/games/${game.id}`} aria-label={`Xem ${game.name}`}>
          <GameCover game={game} />
        </Link>
      </div>
      <div className="card-content">
        <div className="card-genre">{game.genres?.slice(0, 2).map((genre) => genreLabels.get(genre) ?? genre).join(' · ') || 'Boardgame'}</div>
        <h3>
          <Link to={`/games/${game.id}`}>{game.name}</Link>
        </h3>
        <p className="card-tagline">
          {game.tagline || game.description || 'Một lựa chọn mới cho buổi chơi của bạn.'}
        </p>
        <GameMeta game={game} />
        <fieldset
          className="mt-3 border-t border-[#e4e9df] pt-2"
          disabled={saving || sessionLoading || shelfLoading || !!shelfError}
          aria-busy={saving}
        >
          <legend className="sr-only">Kệ game cho {game.name}</legend>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(shelfLabels) as ShelfFlag[]).map((flag) => {
              const selected = record?.[flag] ?? false;
              const label = shelfLabels[flag];
              return (
                <button
                  type="button"
                  key={flag}
                  aria-label={`${selected ? 'Bỏ ' + label.toLocaleLowerCase('vi') : label} ${game.name}`}
                  aria-pressed={selected}
                  className="min-h-9 rounded-md border border-[#d6dfd1] px-2 text-[11px] text-[#345749] aria-pressed:border-[#234e40] aria-pressed:bg-[#234e40] aria-pressed:text-white"
                  onClick={() => void save({ [flag]: !selected })}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <Rating value={record?.rating ?? null} onChange={(rating) => void save({ rating })} />
        </fieldset>
        {reason && (
          <p className="recommendation-reason">
            <Sparkles size={15} />
            <span>{reason}</span>
          </p>
        )}
      </div>
    </article>
  );
}
export function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="page-intro">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <div className="intro-copy">{children}</div>
    </div>
  );
}
export function InlineNotice({ children }: { children: ReactNode }) {
  return (
    <div className="inline-notice">
      <Bookmark size={17} />
      <div>{children}</div>
    </div>
  );
}
export function Rating({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <div className="rating-row">
      <div className="stars" role="group" aria-label="Chấm điểm game">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            type="button"
            key={star}
            aria-label={`Chấm ${star} sao`}
            aria-pressed={value === star}
            onClick={() => onChange(star === value ? null : star)}
          >
            <Star size={24} fill={star <= (value ?? 0) ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <button type="button" className="text-button" onClick={() => onChange(null)}>
        Xóa điểm
      </button>
    </div>
  );
}
export function SmallSuccess({ children }: { children: ReactNode }) {
  return (
    <span className="small-success">
      <Check size={15} />
      {children}
    </span>
  );
}
export function ExploreLink() {
  return (
    <Link className="button primary" to="/games">
      Khám phá game <ArrowRight size={17} />
    </Link>
  );
}
