-- Every night the demo day starts over, so each evaluator finds the same
-- starting point even if someone left it half-covered.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;

select cron.schedule(
  'vuorokone-nightly-reset',
  '0 2 * * *', -- 02:00 UTC
  $$select private.reset_to_seed()$$
);
