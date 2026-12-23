-- APPLIED 22 Dec 2026 as crisis_resource_pins, after a rolled-back run (the demo's stored copies restore with the new column empty).
-- 083 Pins (Peter, 22 Dec 2026): the backroom pins the resources that matter; they are drawn big for everyone. The write goes
-- through the existing policy (crisis_can 'resources').
set local lock_timeout = '3s';
alter table public.crisis_resource_types add column pinned_at timestamptz;
comment on column public.crisis_resource_types.pinned_at is 'Pinned by the backroom: drawn big on Resources, oldest pin first, three at most (the screen checks).';
