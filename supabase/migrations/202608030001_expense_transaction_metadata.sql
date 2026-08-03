alter table public.total_expenses
  add column if not exists transfer_group_id uuid,
  add column if not exists settlement_group_id uuid,
  add column if not exists settled_at timestamptz,
  add column if not exists settled_amount bigint;

create index if not exists total_expenses_transfer_group_id_idx
  on public.total_expenses (transfer_group_id)
  where transfer_group_id is not null;

create index if not exists total_expenses_settlement_group_id_idx
  on public.total_expenses (settlement_group_id)
  where settlement_group_id is not null;

alter table public.total_expenses
  drop constraint if exists total_expenses_sub_type_check;

alter table public.total_expenses
  add constraint total_expenses_sub_type_check
  check (sub_type in ('general', 'zibao', 'zi', 'transfer'));

alter table public.total_expenses
  drop constraint if exists total_expenses_settled_amount_check;

alter table public.total_expenses
  add constraint total_expenses_settled_amount_check
  check (settled_amount is null or settled_amount >= 0);

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select tc.constraint_name
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on tc.constraint_name = ccu.constraint_name
      and tc.constraint_schema = ccu.constraint_schema
    where tc.table_schema = 'public'
      and tc.table_name = 'total_expenses'
      and tc.constraint_type = 'FOREIGN KEY'
      and ccu.column_name = 'id'
      and ccu.table_name = 'accounts'
  loop
    execute format('alter table public.total_expenses drop constraint %I', constraint_name);
  end loop;
end
$$;

alter table public.total_expenses
  add constraint total_expenses_account_id_fkey
  foreign key (account_id)
  references public.accounts (id)
  on delete set null;
