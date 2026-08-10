create or replace function public.undo_expense_settlement(p_group_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if not exists (
    select 1
    from public.total_expenses
    where user_id = auth.uid()
      and settlement_group_id = p_group_id
      and amount > 0
      and sub_type in ('zibao', 'zi')
  ) then
    raise exception 'settlement group not found';
  end if;

  delete from public.total_expenses
  where user_id = auth.uid()
    and settlement_group_id = p_group_id
    and amount < 0
    and sub_type = 'general';

  update public.total_expenses
  set settlement_group_id = null,
      settled_at = null,
      settled_amount = null
  where user_id = auth.uid()
    and settlement_group_id = p_group_id
    and amount > 0
    and sub_type in ('zibao', 'zi');
end;
$$;

grant execute on function public.undo_expense_settlement(uuid) to authenticated;
