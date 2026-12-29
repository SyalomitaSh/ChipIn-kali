-- BL-10: record the member who paid for a transaction.
-- Existing transactions are backfilled to their creator before enforcing NOT NULL.
alter table public.transactions
  add column if not exists payer_id uuid references public.profiles(id) on delete restrict;

update public.transactions
set payer_id = created_by
where payer_id is null;

alter table public.transactions
  alter column payer_id set not null;

create index if not exists transactions_payer_idx
  on public.transactions(payer_id);

-- The backend uses the service-role client for transaction creation.
grant select, insert on table public.transactions to service_role;
