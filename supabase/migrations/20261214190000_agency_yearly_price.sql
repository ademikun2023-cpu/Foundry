create or replace function public.apply_paystack_payment(payment_reference text,account_id uuid,customer_code text,provider_plan text,new_plan text,new_interval text,paid_amount integer,paid_currency text,paid_at timestamptz)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.accounts; c public.paystack_checkouts; expected integer; expiry timestamptz;
begin
  if new_interval not in ('monthly','yearly') or new_plan not in ('starter','growth','agency') then raise exception 'Invalid plan'; end if;
  expected:=case new_plan when 'starter' then case new_interval when 'monthly' then 3000 else 20000 end
    when 'growth' then case new_interval when 'monthly' then 20000 else 79900 end
    when 'agency' then case new_interval when 'monthly' then 50000 else 149900 end end;
  if paid_currency='NGN' then
    select amount into expected from public.billing_prices where plan_code=provider_plan and plan=new_plan and billing_interval=new_interval and currency=paid_currency;
  end if;
  if paid_currency not in ('NGN','USD') or paid_currency is null or expected is null or paid_amount is distinct from expected or paid_at is null or paid_at>now()+interval '5 minutes' then raise exception 'Invalid payment'; end if;
  select * into strict a from public.accounts where user_id=account_id for update;
  if a.paystack_customer_code is not null and a.paystack_customer_code<>customer_code then raise exception 'Customer mismatch'; end if;
  select * into c from public.paystack_checkouts where reference=payment_reference;
  if found then
    if c.user_id<>account_id or c.plan_code<>provider_plan or c.plan<>new_plan or c.billing_interval<>new_interval then raise exception 'Checkout mismatch'; end if;
  elsif a.paystack_customer_code is distinct from customer_code or a.paystack_plan_code is distinct from provider_plan or a.paystack_subscription_code is null then
    raise exception 'Unknown renewal';
  end if;
  expiry:=((paid_at at time zone 'UTC') + case new_interval when 'yearly' then interval '1 year' else interval '1 month' end) at time zone 'UTC';
  insert into public.paystack_payments(reference,user_id,amount,currency,paid_at,expires_at,plan,billing_interval)
    values(payment_reference,account_id,paid_amount,paid_currency,paid_at,expiry,new_plan,new_interval) on conflict do nothing;
  if not found then return; end if;
  update public.paystack_checkouts set state='paid' where reference=payment_reference;
  update public.accounts set plan=new_plan,billing_interval=new_interval,paystack_customer_code=customer_code,paystack_plan_code=provider_plan,
    paystack_paid_at=paid_at,subscription_status='active',subscription_expires_at=expiry
    where user_id=account_id and (paystack_paid_at is null or paystack_paid_at<paid_at);
end;
$$;
