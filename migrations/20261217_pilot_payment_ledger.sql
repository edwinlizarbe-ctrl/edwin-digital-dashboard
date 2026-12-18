-- DRAFT: no production migration until isolated staging/RLS and accounting review.
-- External payments are verified by an authorized operator; this table does not
-- represent subscriptions, tax invoices, refunds, entitlements or a payment gateway.
begin;
create table public.ed_pilot_payment_ledger (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  plan text not null,
  amount_minor integer not null,
  currency text not null check (currency = 'PEN'),
  period_start date not null check (extract(day from period_start)=1 and period_start >= date '2000-01-01' and period_start < date '2100-01-01'),
  recorded_by uuid not null,
  recorded_at timestamptz not null default now(),
  unique(business_id,period_start),
  check ((plan='emprendedor' and amount_minor=4900) or
         (plan='profesional' and amount_minor=9900) or
         (plan='agencia' and amount_minor=19900))
);
-- Keep the historical identifiers even if an enterprise/account is removed.
-- No FKs: the Worker verifies existing business through the admin's own session.
alter table public.ed_pilot_payment_ledger enable row level security;
revoke all on public.ed_pilot_payment_ledger from public, anon, authenticated, service_role;
grant select, insert on public.ed_pilot_payment_ledger to service_role;
commit;
