-- ============================================================
-- Migration: Deactivate legacy ai_credits referral reward tiers
-- Noska is BYOK; referral rewards grant Pro days, XP, themes, and badges.
-- ============================================================

UPDATE public.referral_rewards
SET active = false
WHERE type = 'ai_credits' AND active = true;
