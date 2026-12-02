import type { EcosystemConnectorDefinition, IntegrationProviderDefinition } from "./types";

/**
 * Computes the "More integrations" (coming-soon) cards from `registry.ts`
 * that are NOT already represented by an ecosystem card or a live gateway row.
 *
 * Root cause guard: a provider whose registry status is `"live"` or whose slug
 * is live in the gateway catalog must NEVER render a stale "Soon" card.
 */
export function computeMoreIntegrationsExtras(
  registryProviders: IntegrationProviderDefinition[],
  ecosystemConnectors: EcosystemConnectorDefinition[],
  isGatewaySlugLive: (slug: string) => boolean,
): IntegrationProviderDefinition[] {
  const catalogSlugs = new Set<string>();
  for (const c of ecosystemConnectors) {
    catalogSlugs.add((c.slug || c.id || "").toLowerCase());
    for (const s of c.services ?? []) {
      catalogSlugs.add((s.id || "").toLowerCase());
    }
    for (const g of c.gatewaySlugs ?? []) {
      catalogSlugs.add(g.toLowerCase());
    }
  }

  return registryProviders.filter((p) => {
    const slugLower = p.slug.toLowerCase();
    const idLower = p.id.toLowerCase();
    if (catalogSlugs.has(slugLower) || catalogSlugs.has(idLower)) return false;
    if (isGatewaySlugLive(p.slug) || isGatewaySlugLive(p.id)) return false;
    return p.status === "coming_soon";
  });
}
