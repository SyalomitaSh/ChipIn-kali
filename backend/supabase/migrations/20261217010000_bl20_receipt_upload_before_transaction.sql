-- BL-20: allow receipt uploads before a transaction is created.
-- Apply this migration to an existing ChipIn database.

alter table public.receipt_scans
  add column if not exists group_id uuid references public.groups(id) on delete cascade;

alter table public.receipt_scans
  alter column transaction_id drop not null;

create index if not exists receipt_scans_group_idx
  on public.receipt_scans(group_id);

-- Private bucket. The backend uploads with the service-role client.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
-- Backend accesses receipt metadata using the server-only service_role client.
grant select, insert on table public.receipt_scans to service_role;
