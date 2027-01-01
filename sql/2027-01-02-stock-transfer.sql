-- Moving stock between two warehouses in ONE step. Before, it was two: if the second failed, stock was lost.
-- Changes no bill, no GST amount and no account. Safe to run again.

create or replace function public.transfer_stock(
  p_organization_id uuid, p_product_id uuid, p_from_warehouse uuid, p_to_warehouse uuid, p_quantity integer, p_notes text default null
) returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_ref uuid := gen_random_uuid();
begin
  if p_quantity is null or p_quantity <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;
  if p_from_warehouse is null or p_to_warehouse is null or p_from_warehouse = p_to_warehouse then
    raise exception 'invalid_request: choose two different warehouses';
  end if;
  -- adjust_stock checks the member, the role, the product, both warehouses and the stock
  perform public.adjust_stock(p_organization_id, p_product_id, p_from_warehouse, -p_quantity, 'transfer_out', 'stock_transfer', v_ref, p_notes);
  perform public.adjust_stock(p_organization_id, p_product_id, p_to_warehouse, p_quantity, 'transfer_in', 'stock_transfer', v_ref, p_notes);
end;
$function$;

revoke all on function public.transfer_stock(uuid, uuid, uuid, uuid, integer, text) from public, anon;
grant execute on function public.transfer_stock(uuid, uuid, uuid, uuid, integer, text) to authenticated;

notify pgrst, 'reload schema';

-- should show 1
select count(*) as function_ready from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'transfer_stock';
