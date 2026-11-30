// Noska Billing API client — thin fetch layer over Edge Functions.
// All pricing/coupon/entitlement decisions happen server-side.
import { currentAccessToken } from "../supabase";
import type { BillingPlan, EntitlementSnapshot, InvoiceRow, PaymentRow, TopupProduct } from "./types";

const BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

async function callFn<T>(fn: string, init: RequestInit & { query?: string } = {}): Promise<T> {
  const token = await currentAccessToken();
  // An empty `Authorization: Bearer ` is guaranteed to fail the edge
  // function's auth check with 401. Omit the header entirely so the gateway
  // reports the real reason (missing/expired session) in logs instead of us
  // shipping a request that can only ever 401.
  const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  let res: Response;
  try {
    res = await fetch(`${BASE}/${fn}${init.query ?? ""}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...auth, ...(init.headers ?? {}) },
    });
  } catch (networkErr) {
    // Network / CORS failure — wrap so callers get a consistent Error object
    // (not a plain TypeError) and can display a meaningful message.
    const msg = networkErr instanceof Error ? networkErr.message : "Network error";
    throw Object.assign(new Error(msg), { code: "NETWORK_ERROR", status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // `data` may be a plain object (server JSON error body). Throw a real Error
    // so React error boundaries never receive a non-primitive value.
    const serverMsg = (data as { message?: string; code?: string })?.message ?? `HTTP ${res.status}`;
    throw Object.assign(new Error(serverMsg), data as object, { status: res.status });
  }
  return data as T;
}

export interface PublicPlan extends BillingPlan {
  features: Array<{ feature_key: string; enabled: boolean; limit_value: number | null; limit_unit: string | null }>;
}

export const OFFICIAL_PUBLIC_PLANS: PublicPlan[] = [
  {
    id: "plan_free",
    name: "Free",
    slug: "free",
    description: "Everything you need to get started.",
    currency: "USD",
    monthly_price: 0,
    yearly_price: 0,
    trial_days: 0,
    badge: null,
    cta_text: "Current plan",
    is_highlighted: false,
    display_order: 1,
    metadata: { per_seat: false, custom_pricing: false },
    features: [
      { feature_key: "ai_generation", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_workspaces", enabled: true, limit_value: 1, limit_unit: "workspaces" },
      { feature_key: "max_storage_mb", enabled: true, limit_value: 500, limit_unit: "mb" },
      { feature_key: "desktop_app", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "offline_mode", enabled: true, limit_value: null, limit_unit: null },
    ],
  },
  {
    id: "plan_plus",
    name: "Plus",
    slug: "plus",
    description: "Everything you need to organize your work.",
    currency: "USD",
    monthly_price: 6,
    yearly_price: 59,
    trial_days: 14,
    badge: null,
    cta_text: "Upgrade to Plus",
    is_highlighted: false,
    display_order: 2,
    metadata: { per_seat: false, custom_pricing: false },
    features: [
      { feature_key: "ai_generation", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "ai_image_analysis", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "ai_file_analysis", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_workspaces", enabled: true, limit_value: 3, limit_unit: "workspaces" },
      { feature_key: "max_storage_mb", enabled: true, limit_value: 5120, limit_unit: "mb" },
      { feature_key: "calendar_sync", enabled: true, limit_value: null, limit_unit: null },
    ],
  },
  {
    id: "plan_pro",
    name: "Pro",
    slug: "pro",
    description: "Build with AI, agents and MCP.",
    currency: "USD",
    monthly_price: 12,
    yearly_price: 119,
    trial_days: 14,
    badge: "POPULAR",
    cta_text: "Upgrade to Pro",
    is_highlighted: true,
    display_order: 3,
    metadata: { per_seat: false, custom_pricing: false },
    features: [
      { feature_key: "ai_generation", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "custom_agents", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "mcp_access", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_workspaces", enabled: true, limit_value: 10, limit_unit: "workspaces" },
      { feature_key: "max_storage_mb", enabled: true, limit_value: 20480, limit_unit: "mb" },
      { feature_key: "automation", enabled: true, limit_value: null, limit_unit: null },
    ],
  },
  {
    id: "plan_team",
    name: "Team",
    slug: "team",
    description: "Powerful workspaces for teams.",
    currency: "USD",
    monthly_price: 20,
    yearly_price: 199,
    trial_days: 14,
    badge: null,
    cta_text: "Upgrade to Team",
    is_highlighted: false,
    display_order: 4,
    metadata: { per_seat: true, custom_pricing: false },
    features: [
      { feature_key: "team_collaboration", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "teamspaces", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "rbac", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "audit_logs", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_workspaces", enabled: true, limit_value: 25, limit_unit: "workspaces" },
      { feature_key: "max_storage_mb", enabled: true, limit_value: 51200, limit_unit: "mb" },
    ],
  },
  {
    id: "plan_enterprise",
    name: "Enterprise",
    slug: "enterprise",
    description: "Security and scale for organizations.",
    currency: "USD",
    monthly_price: 0,
    yearly_price: 0,
    trial_days: 0,
    badge: null,
    cta_text: "Contact sales",
    is_highlighted: false,
    display_order: 5,
    metadata: { per_seat: false, custom_pricing: true },
    features: [
      { feature_key: "sso", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "scim", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_workspaces", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "max_storage_mb", enabled: true, limit_value: null, limit_unit: null },
      { feature_key: "analytics", enabled: true, limit_value: null, limit_unit: null },
    ],
  },
];

const PUBLIC_PLANS_CACHE_TTL = 5 * 60 * 1000;
const publicPlansCache = new Map<string, { expiresAt: number; plans: PublicPlan[] }>();
const publicPlansLoads = new Map<string, Promise<PublicPlan[]>>();

export async function fetchPublicPlans(displayCurrency?: string): Promise<PublicPlan[]> {
  const cacheKey = (displayCurrency ?? "").toUpperCase();
  const cached = publicPlansCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.plans;
  const pending = publicPlansLoads.get(cacheKey);
  if (pending) return pending;

  const load = (async () => {
    try {
      const { supabase } = await import("../supabase");
      if (!supabase) return OFFICIAL_PUBLIC_PLANS;
      const sb = supabase as unknown as { from(t: string): any };
      const { data: plans, error } = await sb
        .from("billing_plans")
        .select("id,name,slug,description,currency,monthly_price,yearly_price,trial_days,badge,cta_text,is_highlighted,display_order,metadata")
        .eq("status", "active")
        .eq("is_public", true)
        .order("display_order", { ascending: true });
      if (error || !plans || plans.length === 0) return OFFICIAL_PUBLIC_PLANS;
      const list = plans as unknown as BillingPlan[];
      const { data: feats } = await sb
        .from("billing_plan_features")
        .select("plan_id,feature_key,enabled,limit_value,limit_unit")
        .in("plan_id", list.map((p) => p.id));
      const byPlan = new Map<string, PublicPlan["features"]>();
      for (const f of (feats ?? []) as Array<{ plan_id: string } & PublicPlan["features"][number]>) {
        if (!byPlan.has(f.plan_id)) byPlan.set(f.plan_id, []);
        byPlan.get(f.plan_id)!.push(f);
      }
      let priced = list.map((p) => ({ ...p, features: byPlan.get(p.id) ?? [] }));
      const cur = cacheKey;
      if (cur) {
        const { data: rows } = await sb
          .from("billing_plan_prices")
          .select("plan_id,monthly_price,yearly_price")
          .eq("currency", cur)
          .eq("is_active", true);
        const byId = new Map(((rows ?? []) as Array<{ plan_id: string; monthly_price: number; yearly_price: number }>).map((r) => [r.plan_id, r]));
        priced = priced.map((p) => {
          const r = byId.get(p.id);
          return r ? { ...p, currency: cur, monthly_price: Number(r.monthly_price), yearly_price: Number(r.yearly_price) } : p;
        });
      }
      return priced.length > 0 ? priced : OFFICIAL_PUBLIC_PLANS;
    } catch {
      return OFFICIAL_PUBLIC_PLANS;
    }
  })();

  publicPlansLoads.set(cacheKey, load);
  try {
    const plans = await load;
    publicPlansCache.set(cacheKey, { expiresAt: Date.now() + PUBLIC_PLANS_CACHE_TTL, plans });
    return plans;
  } finally {
    publicPlansLoads.delete(cacheKey);
  }
}

export async function fetchEntitlements(workspaceId?: string): Promise<EntitlementSnapshot> {
  return callFn<EntitlementSnapshot>("billing-entitlements", {
    method: "GET",
    query: workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : "",
  });
}

export interface CheckoutResult {
  mode: "order" | "trial" | "topup" | "stripe_session";
  provider?: "stripe" | "razorpay";
  order_id?: string;
  session_id?: string;
  session_url?: string;
  amount?: number;
  amount_minor?: number;
  currency?: string;
  key_id?: string;
  subscription_id?: string;
  topup_id?: string;
  product?: { slug: string; name: string; credits?: number };
  plan?: { slug: string; name: string };
  base_amount?: number;
  discount?: number;
  tax?: number;
  seats?: number;
  trial_eligible?: boolean;
  trial_end?: string;
  email?: string;
}

export async function startCheckout(input: {
  plan_slug: string;
  billing_cycle: "monthly" | "yearly";
  coupon_code?: string;
  seats?: number;
  currency?: string;
  provider?: "stripe" | "razorpay";
}): Promise<CheckoutResult> {
  return callFn<CheckoutResult>("billing-checkout", {
    method: "POST",
    body: JSON.stringify({
      provider: "stripe",
      app_origin: typeof window !== "undefined" ? window.location.origin : undefined,
      ...input,
    }),
  });
}

export async function startTopup(product_slug: string, opts?: { currency?: string; provider?: "stripe" | "razorpay" }): Promise<CheckoutResult> {
  return callFn<CheckoutResult>("billing-checkout", {
    method: "POST",
    body: JSON.stringify({
      product_slug,
      provider: "stripe",
      app_origin: typeof window !== "undefined" ? window.location.origin : undefined,
      ...opts,
    }),
  });
}

export async function fetchTopupProducts(displayCurrency?: string): Promise<TopupProduct[]> {
  const { supabase } = await import("../supabase");
  const sb = supabase as unknown as { from(t: string): any };
  const { data, error } = await sb.from("billing_topup_products").select("*").eq("is_active", true).order("display_order", { ascending: true });
  if (error) throw error;
  const all = (data ?? []) as unknown as TopupProduct[];
  const cur = (displayCurrency ?? "").toUpperCase();
  if (!cur) return all;
  const exact = all.filter((p) => p.currency === cur);
  if (exact.length) return exact;
  const usd = all.filter((p) => p.currency === "USD");
  return usd.length ? usd : all;
}

export async function verifyPayment(input: {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  stripe_session_id?: string;
  subscription_id?: string;
  topup_id?: string;
}): Promise<{ ok: boolean; status?: string; mode?: string; credits?: number; duplicate?: boolean }> {
  return callFn("billing-verify", { method: "POST", body: JSON.stringify(input) });
}

export async function downgradePreview(plan_slug: string): Promise<{
  ok: boolean; target: string; used: Record<string, number>; limits: Record<string, number | null>;
  warnings: Array<{ key: string; used: number; allowed: number }>; effective: string | null;
}> {
  return callFn("billing-manage", { method: "POST", body: JSON.stringify({ action: "downgrade_preview", plan_slug }) });
}

export async function manageSubscription(input: Record<string, unknown>): Promise<Record<string, unknown>> {
  return callFn("billing-manage", { method: "POST", body: JSON.stringify(input) });
}

export async function checkFeature(feature_key: string, amount = 1): Promise<{ ok: boolean; transport?: boolean;[k: string]: unknown }> {
  try {
    return await callFn("billing-usage", { method: "POST", body: JSON.stringify({ action: "check", feature_key, amount }) });
  } catch (e) {
    const errObj = typeof e === "object" && e !== null ? (e as Record<string, unknown>) : {};
    const code = errObj.code;
    const status = typeof errObj.status === "number" ? errObj.status : undefined;
    // Transport failure (offline/unreachable/5xx) is flagged so callers can fail OPEN for
    // UX pre-checks. Server denials (4xx with a billing code) fail CLOSED.
    if (!code || code === "NETWORK_ERROR" || status === 0 || (status !== undefined && status >= 500)) {
      return { ok: false, transport: true };
    }
    return { ok: false, ...errObj };
  }
}

export async function consumeUsage(feature_key: string, amount = 1, workspace_id?: string): Promise<{ ok: boolean; transport?: boolean;[k: string]: unknown }> {
  try {
    return await callFn("billing-usage", { method: "POST", body: JSON.stringify({ action: "consume", feature_key, amount, workspace_id }) });
  } catch (e) {
    const errObj = typeof e === "object" && e !== null ? (e as Record<string, unknown>) : {};
    const code = errObj.code;
    const status = typeof errObj.status === "number" ? errObj.status : undefined;
    if (!code || code === "NETWORK_ERROR" || status === 0 || (status !== undefined && status >= 500)) {
      return { ok: false, transport: true };
    }
    return { ok: false, ...errObj };
  }
}

export async function fetchMyInvoices(): Promise<InvoiceRow[]> {
  const { supabase } = await import("../supabase");
  const sb = supabase as unknown as { from(t: string): any };
  const { data, error } = await sb.from("billing_invoices").select("*").order("created_at", { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []) as unknown as InvoiceRow[];
}

export async function fetchMyPayments(): Promise<PaymentRow[]> {
  const { supabase } = await import("../supabase");
  const sb = supabase as unknown as { from(t: string): any };
  const { data, error } = await sb.from("billing_payments").select("*").order("created_at", { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []) as unknown as PaymentRow[];
}

export interface ReferralTier {
  id: string;
  name: string;
  type: string;
  value: number;
  min_referrals?: number;
}

export interface ReferralSummary {
  code: string;
  stats: {
    total_referrals: number;
    active_referrals: number;
    rewards_earned: number;
    ai_credits: number;
    xp: number;
    level: number;
  };
  current_tier: ReferralTier | null;
  next_tier: (ReferralTier & { min_referrals: number }) | null;
  rewards: Array<ReferralTier & { description: string | null; icon: string | null; color: string | null }>;
  referred: { status: string; reward_claimed: boolean; joined_at: string } | null;
}

export async function fetchReferralSummary(): Promise<ReferralSummary> {
  return callFn<ReferralSummary>("referrals", { method: "GET" });
}

export async function applyReferralCode(code: string): Promise<{ referrer_code: string }> {
  return callFn("referrals", { method: "POST", body: JSON.stringify({ action: "apply", code }) });
}

export function yearlySavings(monthly: number, yearly: number): { total: number; save: number; pct: number } {
  const total = monthly * 12;
  const save = Math.max(total - yearly, 0);
  const pct = total > 0 ? Math.round((save / total) * 100) : 0;
  return { total, save, pct };
}

export function formatINR(n: number): string {
  return formatMoney(n, "INR");
}

export function formatMoney(n: number, currency = "INR"): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency", currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n);
  } catch {
    return `${currency} ${n}`;
  }
}
