alter table public.orders
  add column if not exists driver_tracking_token text,
  add column if not exists driver_latitude double precision,
  add column if not exists driver_longitude double precision,
  add column if not exists driver_accuracy_m double precision,
  add column if not exists driver_location_updated_at timestamptz;

create unique index if not exists orders_driver_tracking_token_unique
  on public.orders (driver_tracking_token)
  where driver_tracking_token is not null;

notify pgrst, 'reload schema';
