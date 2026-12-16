import { PrescriptiveDecision } from "@/lib/types";

export interface DecisionActionLink {
  href: string;
  label: string;
}

export function resolveDecisionActionLink(
  d: PrescriptiveDecision,
): DecisionActionLink {
  if (d.id === "live-anime-payments") {
    return {
      href: "/orgs/anime",
      label: "Verify Pending Receipts →",
    };
  }
  if (d.id === "live-merch-cancellations") {
    return {
      href: "/transactions?org=merchandise&status=cancelled",
      label: "Inspect Cancelled & Returned Orders →",
    };
  }
  if (
    d.id === "live-merch-stockouts" ||
    d.id === "live-merch-catalog-concentration"
  ) {
    return {
      href: "/inventory?tab=pos",
      label: "Review Suppliers & Inventory →",
    };
  }
  if (d.id === "live-manga-merch-synergy" || d.category === "merchandise_drop") {
    const colonIdx = d.title.indexOf(":");
    const rawSeries =
      colonIdx >= 0 ? d.title.slice(colonIdx + 1).trim() : "";
    const qs = rawSeries
      ? `?org=merchandise&series=${encodeURIComponent(rawSeries)}`
      : "?org=merchandise";
    return {
      href: `/products/new${qs}`,
      label: "Create Merch Tie-In Product →",
    };
  }
  if (d.category === "anime_license") {
    const colonIdx = d.title.indexOf(":");
    const rawSeries =
      colonIdx >= 0 ? d.title.slice(colonIdx + 1).trim() : "";
    const qs = rawSeries
      ? `?org=anime&series=${encodeURIComponent(rawSeries)}`
      : "?org=anime";
    return {
      href: `/products/new${qs}`,
      label: "Add Anime Title →",
    };
  }
  if (d.category === "inventory_restock") {
    return {
      href: "/inventory?tab=runway",
      label: "Open Inventory Runway →",
    };
  }
  return {
    href: `/orgs/${d.targetOrgSlug || "merchandise"}`,
    label: "Open Business Unit →",
  };
}
