begin;

-- 1. Drop credit top-up tables (verified 0 paid balances in prod before dropping)
drop table if exists public.billing_topup_purchases cascade;
drop table if exists public.billing_topup_products cascade;

-- 2. Remove credit-only feature keys if any remain
delete from public.billing_plan_features
where feature_key in ('monthly_ai_credits', 'daily_ai_requests', 'premium_models', 'byok');

-- 3. Remove credit top-up rows from feature catalog if present
delete from public.billing_feature_catalog
where feature_key in ('monthly_ai_credits', 'daily_ai_requests', 'premium_models', 'byok');

commit;
