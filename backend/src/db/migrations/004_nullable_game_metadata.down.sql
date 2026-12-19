BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM games
    WHERE max_players IS NULL
       OR min_play_time IS NULL
       OR max_play_time IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot restore NOT NULL game metadata while NULL values exist';
  END IF;
END
$$;

ALTER TABLE games
  DROP CONSTRAINT IF EXISTS games_play_time_pair_check,
  ALTER COLUMN max_players SET NOT NULL,
  ALTER COLUMN min_play_time SET NOT NULL,
  ALTER COLUMN max_play_time SET NOT NULL;

COMMIT;
