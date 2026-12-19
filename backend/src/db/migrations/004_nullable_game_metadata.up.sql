BEGIN;

ALTER TABLE games
  ALTER COLUMN max_players DROP NOT NULL,
  ALTER COLUMN min_play_time DROP NOT NULL,
  ALTER COLUMN max_play_time DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'games_play_time_pair_check'
      AND conrelid = 'games'::regclass
  ) THEN
    ALTER TABLE games
      ADD CONSTRAINT games_play_time_pair_check CHECK (
        (min_play_time IS NULL AND max_play_time IS NULL)
        OR (min_play_time IS NOT NULL AND max_play_time IS NOT NULL)
      );
  END IF;
END
$$;

COMMIT;
