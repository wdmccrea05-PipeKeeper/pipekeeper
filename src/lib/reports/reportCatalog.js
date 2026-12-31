/**
 * reportCatalog.js
 *
 * The Reporting Center registry. One list of reports, one context builder, one
 * access decision — so the page, the exports and Curator all agree.
 */

import { buildReportItems, filterItems, describeFilters, DEFAULT_FILTERS, buildFilterOptions } from "./reportModel";
import { buildUsageEvents } from "./reportUsage";
import { CORE_REPORTS } from "./reportCatalogCore";
import { INTELLIGENCE_REPORTS } from "./reportCatalogIntelligence";
import { buildPairingInsights } from "./pairingInsightsEngine";
import { STRATEGY_REPORT } from "./collectionStrategy";
import { enrichReport } from "./reportAnalysis";
import { selectActivePipes, selectActiveBlends } from "@/lib/collection/activeFilters";
import { isCatalogComparisonEligible } from "@/lib/collection/catalogPairingScope";

export const REPORTS = Object.freeze(
  [...CORE_REPORTS, ...INTELLIGENCE_REPORTS, STRATEGY_REPORT].sort((a, b) => a.order - b.order)
);

export const REPORT_GROUPS = Object.freeze([
  "Strategy",
  "Overview",
  "Composition",
  "Collection practice",
  "Intelligence",
  "History",
  "Documentation",
  "Preservation",
  "Value",
]);

export function getReport(reportId) {
  return REPORTS.find((report) => report.id === reportId) || REPORTS[0];
}

export function reportsForGroup(group) {
  return REPORTS.filter((report) => report.group === group);
}

/**
 * Build the single context every report reads.
 * `sources` carries the raw supporting records (logs, valuations, inspections).
 */
export function buildReportContext({
  data = {},
  filters = DEFAULT_FILTERS,
  pairing = null,
  userProfile = null,
  currency = "USD",
  curatorQuestion = "",
  generatedAt = new Date(),
} = {}) {
  const locations = data.locations || [];
  const humidors = data.humidors || [];
  const allItems = buildReportItems({
    pipes: data.pipes,
    blends: data.blends,
    bottles: data.bottles,
    cigars: data.cigars,
    wines: data.wines,
    wineTastings: data.wineTastings,
    locations,
    humidors,
  });
  const items = filterItems(allItems, filters);
  const usage = buildUsageEvents({
    smokingLogs: data.smokingLogs,
    tastingLogs: data.tastingLogs,
    cigarSessions: data.cigarSessions,
    wineTastings: data.wineTastings,
  });
  const itemIds = new Set(items.map((item) => item.id));

  return {
    items,
    allItems,
    usage: usage.filter((entry) => itemIds.has(entry.itemId)),
    filters,
    currency,
    curatorQuestion,
    generatedAt,
    pairing,
    data,
    userProfile,
    options: buildFilterOptions(allItems, [...locations, ...humidors]),
    sources: {
      locations,
      humidors,
      humidorReadings: data.humidorReadings || [],
      valuations: data.valuations || [],
      cigarRatings: data.cigarRatings || [],
      bottleFills: data.bottleFills || [],
      wineInspections: data.wineInspections || [],
      pipeMaintenance: data.pipeMaintenance || [],
      humidorMaintenance: data.humidorMaintenance || [],
      cellarLogs: data.cellarLogs || [],
      collectionActivity: data.collectionActivity || [],
      smokingLogs: data.smokingLogs || [],
      tastingLogs: data.tastingLogs || [],
      cigarSessions: data.cigarSessions || [],
      wineTastings: data.wineTastings || [],
    },
  };
}

/** Restrict supporting sources to the exact report record population. */
export function scopeReportContext(context, definition) {
  const moduleScope = definition.modules;
  const filters = context.filters || DEFAULT_FILTERS;
  const effectiveFilters = moduleScope ? {
    ...filters, modules: Object.fromEntries(Object.entries(filters.modules || DEFAULT_FILTERS.modules).map(([key, enabled]) => [key, Boolean(enabled && moduleScope.includes(key))]))
  } : filters;
  const items = moduleScope ? filterItems(context.items, effectiveFilters) : context.items;
  const ids = Object.fromEntries(["pipe","tobacco","whiskey","cigar","wine"].map(module => [module,new Set(items.filter(item=>item.module===module).map(item=>item.id))]));
  const entityModule = { Pipe:"pipe", TobaccoBlend:"tobacco", Bottle:"whiskey", Cigar:"cigar", Wine:"wine" };
  const storageIds = new Set(items.map(item=>item.storageId).filter(Boolean));
  const sources = {...context.sources};
  const linked = (name, module, field) => { sources[name]=(sources[name]||[]).filter(entry=>ids[module].has(entry[field])); };
  for (const [name,module,field] of [
    ["tastingLogs","whiskey","bottle_id"],["bottleFills","whiskey","bottle_id"],["cigarSessions","cigar","cigar_id"],["cigarRatings","cigar","cigar_id"],
    ["wineTastings","wine","wine_id"],["wineInspections","wine","wine_id"],["pipeMaintenance","pipe","pipe_id"],["cellarLogs","tobacco","blend_id"],
  ]) linked(name,module,field);
  for (const name of ["valuations","collectionActivity"]) sources[name]=(sources[name]||[]).filter(entry=>ids[entityModule[entry.record_entity]]?.has(entry.record_id));
  sources.smokingLogs=(sources.smokingLogs||[]).filter(entry=>ids.pipe.has(entry.pipe_id)||ids.tobacco.has(entry.blend_id));
  for (const name of ["humidorReadings","humidorMaintenance"]) sources[name]=(sources[name]||[]).filter(entry=>storageIds.has(entry.humidor_id));
  const usage = context.usage.filter(entry=>ids[entry.module]?.has(entry.itemId));
  let pairing = context.pairing;
  if (["specialization","pairing","strategy","discovery","blend-coverage"].includes(definition.id) && context.data) {
    const rawPipes=selectActivePipes(context.data.pipes).filter(pipe=>ids.pipe.has(pipe.id) && isCatalogComparisonEligible(pipe));
    const inventory = new Map(items.filter(item=>item.module==="tobacco").map(item=>[item.id,item.quantity]));
    const rawBlends=selectActiveBlends(context.data.blends).filter(blend=>ids.tobacco.has(blend.id) && inventory.get(blend.id)>0 && isCatalogComparisonEligible(blend));
    const result = buildPairingInsights({pipes:rawPipes,blends:rawBlends,smokingLogs:sources.smokingLogs,userProfile:context.userProfile,
      blendsPerPipe:definition.id==="pairing"? 5:Math.max(rawBlends.length,1)});
    pairing={pairingChart:result.pipeRows,blendRows:result.blendRows};
  }
  return {...context,items,filters:effectiveFilters,usage,sources,pairing};
}

/** Run one report and attach the metadata every export and view needs. */
export function runReport(reportId, context) {
  const definition = getReport(reportId);
  const generatedAt = context?.generatedAt || new Date();
  let body;
  try {
    context = scopeReportContext(context, definition);
    body = definition.compute(context) || {};
    if (!body.empty) body = enrichReport(definition.id, body, context);
  } catch (error) {
    body = { empty: "This report could not be built from the records loaded. Reload and try again." };
    if (typeof console !== "undefined") console.error(`[reporting] ${reportId} failed`, error);
  }

  return {
    id: definition.id,
    title: definition.title,
    description: definition.description,
    group: definition.group,
    generatedAt,
    currency: context?.currency || "USD",
    filters: context?.filters || DEFAULT_FILTERS,
    filtersLabel: describeFilters(context?.filters || DEFAULT_FILTERS, context?.options || {}),
    recordCount: context?.items?.length || 0,
    empty: body.empty || null,
    kpis: body.kpis || [],
    charts: body.charts || [],
    tables: (body.tables || []).filter(table => table.rows?.length || table.note),
    insights: body.insights || [],
    recommendations: body.recommendations || [],
    disclosures: body.disclosures || [],
    question: body.question || "",
    ...(definition.id==="blend-coverage"?{balancingCandidates:body.balancingCandidates||[]}:{}),
  };
}

/**
 * Access decision.
 *
 * Viewing every report stays available to every signed-in collector, exactly as
 * the existing Collection Reports page works today. Exporting and the
 * Curator-generated narrative are Pro capabilities, and the backend gate
 * (reportCenter) re-checks the export right with the same entitlement helper the
 * rest of the app uses.
 */
export function resolveReportAccess({ hasPro = false, reportId = "" } = {}) {
  const isCuratorReport = reportId === "custom-curator";
  return {
    canView: true,
    canExport: Boolean(hasPro),
    canSave: true,
    canUseCuratorNarrative: Boolean(hasPro) && isCuratorReport ? true : Boolean(hasPro),
    requiresProForExport: !hasPro,
  };
}