import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { fetchAllEntities } from "@/lib/base44/fetchAllEntities";
import { isCatalogComparisonEligible, compareCatalogBlendRows } from "@/lib/collection/catalogPairingScope";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, RefreshCw } from "lucide-react";
import { expandPipesToVariants, getVariantFromPipe } from "@/components/utils/pipeVariants";
import { toast } from "sonner";
import { regeneratePairingsConsistent } from "@/components/utils/pairingRegeneration";
import { getCurrentPairingMatrix } from "@/components/utils/pairingPolicy";
import { usePipeCatalogPreferences } from "@/hooks/usePipeCatalogPreferences";
import { pipeCatalogProfile } from "@/lib/collection/pipeCatalogProfile";
import { scorePipeBlend } from "@/components/utils/pairingScoreCanonical";
import { isAppleBuild } from "@/components/utils/appVariant";
import InfoTooltip from "@/components/ui/InfoTooltip";
import { useTranslation } from "@/components/i18n/safeTranslation";

export default function PairingGrid({ user, pipes, blends, profile }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const resolvedProfile = usePipeCatalogPreferences(user, profile);
  const [regenerating, setRegenerating] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hasAutoRegenerated, setHasAutoRegenerated] = useState(false);

  // Fallback to fetch pipes if not provided
  const { data: fetchedPipes = [], isLoading: pipesLoading } = useQuery({
    queryKey: ["pipes", user?.email],
    queryFn: async () => (await fetchAllEntities(base44.entities.Pipe, { created_by: user?.email }, "-updated_date")) || [],
    enabled: !!user?.email && !pipes,
  });

  const { data: fetchedBlends = [], isLoading: blendsLoading } = useQuery({
    queryKey: ["tobaccos", user?.email],
    queryFn: async () => (await fetchAllEntities(base44.entities.TobaccoBlend, { created_by: user?.email }, "-updated_date")) || [],
    enabled: !!user?.email && !blends,
  });

  const allPipes = useMemo(()=>(pipes || fetchedPipes).filter(isCatalogComparisonEligible),[pipes,fetchedPipes]);
  const allBlends = useMemo(()=>(blends || fetchedBlends).filter(isCatalogComparisonEligible),[blends,fetchedBlends]);

  // ✅ Pairings in your app are stored in PairingMatrix (not AIArtifact)
  const { data: activePairings, isLoading: pairingsLoading } = useQuery({
    queryKey: ["activePairings", user?.email],
    enabled: !!user?.email,
    queryFn: async () => {
      return await getCurrentPairingMatrix(user?.email);
    },
  });

  // Auto-regenerate on first load if no pairings exist and data is ready
  // NOTE: regenPairings is defined below; this effect only runs after mount so the closure is fine
  // at runtime (functions defined with const are in scope by the time the effect callback executes).
  React.useEffect(() => {
    if (!hasAutoRegenerated && !regenerating && allPipes.length > 0 && allBlends.length > 0 && user?.email && 
        (!activePairings || (activePairings?.pairings?.length === 0))) {
      setHasAutoRegenerated(true);
      // Defer to next tick so regenPairings is guaranteed to be defined
      setTimeout(() => regenPairings(), 0);
    }

  }, [user?.email, allPipes.length, allBlends.length, activePairings, hasAutoRegenerated, regenerating]);

  const pairingsByVariant = useMemo(() => {
    const keyOf = (pipe_id, bowl_variant_id) =>
      `${String(pipe_id)}::${bowl_variant_id ? String(bowl_variant_id) : "main"}`;

    const map = new Map();
    const list = activePairings?.pairings || activePairings?.data?.pairings || [];
    (Array.isArray(list) ? list : []).forEach((p) => {
      if (!p) return;
      try {
        const key = keyOf(p.pipe_id, p.bowl_variant_id);
        map.set(key, p);
      } catch (e) {
        console.error('Failed to process pairing:', p, e);
      }
    });
    return map;
  }, [activePairings]);

  // ✅ Expand pipes to bowl variants (each bowl becomes a row)
  const pipeVariants = useMemo(() => {
    try {
      return expandPipesToVariants(allPipes || [], { includeMainWhenBowls: false });
    } catch (e) {
      console.error('expandPipesToVariants error:', e);
      return [];
    }
  }, [allPipes]);

  const rows = useMemo(() => {
    const keyOf = (pipe_id, bowl_variant_id) =>
      `${String(pipe_id)}::${bowl_variant_id ? String(bowl_variant_id) : "main"}`;

    return (pipeVariants || []).map((pv) => {
      try {
        const pipe = (allPipes || []).find((p) => p && String(p.id) === String(pv.id));
        const variant = pipe ? getVariantFromPipe(pipe, pv.bowl_variant_id || null) : null;

        // Lookup using ONLY pipe_id + bowl_variant_id
        const tileKey = keyOf(pv.id, pv.bowl_variant_id || null);
        const pairing = pairingsByVariant.get(tileKey);

        return {
          key: tileKey,
          pipe_id: pv.id,
          bowl_variant_id: pv.bowl_variant_id || null,
          name: variant?.variant_name || pv.variant_name || pv.name || t('common.unknown'),
          focus: Array.isArray(variant?.focus) && variant.focus.length ? variant.focus : Array.isArray(variant?.specialization) ? variant.specialization : variant?.specialization ? [variant.specialization] : [],
          // Complete resolved pipe/bowl record — the canonical scorer reads
          // chamber geometry, material, shape and usage characteristics, so it
          // must never receive a stripped {focus, id, name} object.
          variant: variant || pipe || null,
          recommendations: pairing?.recommendations || pairing?.blend_matches || [],
        };
      } catch (e) {
        console.error('Row mapping error for pipe variant:', pv, e);
        return {
          key: `error-${pv.id}`,
          pipe_id: pv.id,
          bowl_variant_id: null,
          name: 'Error loading variant',
          focus: [],
          variant: null,
          recommendations: [],
        };
      }
    }).sort((a, b) => (a?.name || '').localeCompare(b?.name || ''));
  }, [pipeVariants, allPipes, pairingsByVariant, t]);

  const regenPairings = async () => {
    setRegenerating(true);
    try {
      if (!allPipes?.length || !allBlends?.length) {
        toast.error(t("errors.noPipesOrBlends"));
        return;
      }
      const result = await regeneratePairingsConsistent({
        pipes: allPipes,
        blends: allBlends,
        profile: resolvedProfile,
        user,
        queryClient,
        activePairings,
        skipIfUpToDate: true,
      });

      if (result?.skipped) {
        toast.success(t("pairingGrid.alreadyUpToDate"));
      } else {
        toast.success(t("pairingGrid.regenerateSuccess"));
      }
    } catch (error) {
      console.error("Regeneration error:", error);
      toast.error(t("errors.regenerateFailed"));
    } finally {
      setRegenerating(false);
    }
  };

  if (isAppleBuild) return null;

  if (pipesLoading || pairingsLoading || blendsLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-[#A4B0C4]">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        {t("pairingGrid.loading")}
      </div>
    );
  }

  return (
    <Card style={{
      background: "linear-gradient(145deg, rgba(54,58,60,0.95), rgba(45,48,50,0.95))",
      border: "1px solid rgba(140,105,65,0.35)",
      boxShadow: "0 10px 28px rgba(0,0,0,0.6), inset 0 1px 0 rgba(200,160,110,0.12)"
    }}>
      <CardHeader>
         <div className="flex flex-wrap items-start justify-between gap-2">
           <div className="flex-1 min-w-0">
             <div className="flex items-center gap-2 flex-wrap">
               <CardTitle className="break-words whitespace-normal">{t("pairingGrid.title")}</CardTitle>
               <InfoTooltip text={t("pairingGrid.tooltipText")} />
             </div>
             <CardDescription className="break-words whitespace-normal">{t("pairingGrid.subtitle")}</CardDescription>
             </div>
            <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCollapsed(!collapsed)}
              className="text-white hover:text-white hover:bg-[#705d39]/30"
            >
              {collapsed ? t("tobacconist.show") : t("tobacconist.hide")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={regenPairings}
              disabled={regenerating}
            >
              {regenerating ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <RefreshCw className="h-3 w-3 mr-1" />
              )}
              {t("pairingGrid.refresh")}
            </Button>
          </div>
        </div>
      </CardHeader>
      {!collapsed && (
        <CardContent className="space-y-3 min-w-0">
          <div className="text-xs text-[#E0D8C8]/90 break-words">{t("pairingGrid.scopeNote",{defaultValue:"Scores show individual documented model rankings and can repeat. Review the collection as a whole, compare coverage and differentiation goals, and inspect recorded evidence in "})}<Link className="underline underline-offset-2" to="/ReportingCenter?report=blend-coverage&module=pipekeeper">{t("pairingGrid.coverageReport",{defaultValue:"Blend Coverage & Specialization Review"})}</Link>.</div>
          {rows.length === 0 ? (
            <div className="text-sm text-[#A4B0C4]">{t("pairingGrid.noPipes")}</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
              {rows.map((r) => (
                <PipeCard key={r.key} row={r} allBlends={allBlends} userProfile={resolvedProfile} />
              ))}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

function PipeCard({ row, allBlends, userProfile }) {
  const { t } = useTranslation();
  const [selectedBlendId, setSelectedBlendId] = useState("");
  const [calculatedScore, setCalculatedScore] = useState(null);

  // Canonical scorer input: the COMPLETE resolved pipe/bowl record.
  const pipeForScore = useMemo(() => ({
    ...(row.variant || {}),
    pipe_id: row.pipe_id,
    pipe_name: row.name,
    bowl_variant_id: row.bowl_variant_id,
    focus: row.focus || [],
  }), [row]);

  const catalog = useMemo(() => pipeCatalogProfile(pipeForScore), [pipeForScore]);

  // Top matches: always recompute locally to ensure up-to-date scores (artifact may be stale)
  const topMatches = useMemo(() => {
    const scored = (allBlends || []).map((b) => {
      const { score, confidence, components, technicalScore, rawTechnicalScore } = scorePipeBlend(
        pipeForScore,
        { ...b, tobacco_id: String(b.id), tobacco_name: b.name },
        userProfile
      );
      return { tobacco_id: String(b.id), tobacco_name: b.name, score, confidence, technicalScore, rawTechnicalScore, geometry: components?.chamberGeometry?.score };
    });
    return scored.sort(compareCatalogBlendRows).slice(0, 3);
  }, [pipeForScore, allBlends, userProfile]);

  const selectedBlendScore = useMemo(() => {
    if (!selectedBlendId) return calculatedScore;

    const sid = String(selectedBlendId);

    // Use the same live model as the grid; cached scores can predate record edits.
    const selectedBlend = (allBlends || []).find((b) => String(b.id) === sid);
    if (selectedBlend) {
      const { score } = scorePipeBlend(
        pipeForScore,
        { ...selectedBlend, tobacco_id: sid, tobacco_name: selectedBlend.name },
        userProfile
      );
      return score;
    }

    return calculatedScore;
  }, [selectedBlendId, calculatedScore, allBlends, pipeForScore, userProfile]);

  const calculateScore = () => {
    if (!selectedBlendId) {
      setCalculatedScore(null);
      return;
    }
    const selectedBlend = (allBlends || []).find((b) => String(b.id) === String(selectedBlendId));
    if (!selectedBlend) {
      setCalculatedScore(null);
      return;
    }

    // Deterministic scoring (same everywhere)
    const { score } = scorePipeBlend(
      pipeForScore,
      { ...selectedBlend, tobacco_id: String(selectedBlend.id), tobacco_name: selectedBlend.name },
      userProfile
    );
    setCalculatedScore(score);
  };

  // Reset calculated score when blend selection changes
  React.useEffect(() => {
    setCalculatedScore(null);
  }, [selectedBlendId]);

  const selectedBlendName = useMemo(() => {
    if (!selectedBlendId) return null;
    const blend = allBlends.find(b => String(b.id) === String(selectedBlendId));
    return blend?.name || t("common.unknown");
  }, [selectedBlendId, allBlends]);

  return (
    <div className="border rounded-lg p-3 min-w-0" style={{
      background: "linear-gradient(135deg, rgba(69,74,76,0.4), rgba(40,30,20,0.6))",
      border: "1px solid rgba(140,105,65,0.25)"
    }}>
      <div className="font-semibold text-white break-words">{row.name}</div>
      <div className="text-xs text-[#E0D8C8]/80 mt-1">
        {t("pairingGrid.focus")} {catalog.designations.length ? catalog.designations.map(d=>d.label).join(", ") : "—"}
      </div>
      <div className="text-xs text-[#E0D8C8]/80">
        {catalog.dimensions}
        {catalog.attributes.length > 0 && <div className="break-words">{catalog.attributes.map(a=>a.value).join(" · ")}</div>}
        {catalog.aspectRatio != null && <div>Depth/diameter: {catalog.aspectRatio}</div>}
        {catalog.areaMm2 != null && <div>Opening: {Math.round(catalog.areaMm2)} mm²</div>}
        {catalog.cylindricalCapacityMl != null && <div>Estimated cylindrical capacity: {catalog.cylindricalCapacityMl.toFixed(1)} mL</div>}
        {catalog.designations.some(d=>d.aliases.length>1) && <div>{t("pairingGrid.aliasNote", { defaultValue: "Equivalent catalog labels grouped; saved records unchanged." })}</div>}
        {(!catalog.diameter || !catalog.depth) && <div>{t("pairingGrid.partialProfile", { defaultValue: "Scores are estimates; internal measurements are incomplete." })}</div>}
      </div>

      <div className="mt-3 space-y-2">
        <div className="text-xs font-semibold text-white">{t("pairingGrid.topMatches")}</div>
        <div className="text-xs text-[#E0D8C8]/80">{t("pairingGrid.confidenceNote", {defaultValue: "Modeled scores; percentages indicate data confidence. Ties can be valid."})}</div>
        {topMatches.length > 0 ? (
          <div className="text-sm space-y-1">
            {topMatches.map((rec, idx) => (
              <div key={`${row.key}-top-${idx}`} className="flex justify-between gap-2">
                <span className="min-w-0 break-words text-[#E0D8C8]">{rec.tobacco_name || rec.name || t("common.tobacco")}</span>
                 <span className="shrink-0 font-medium text-white">{rec.score ?? "—"}{rec.confidence != null && <span className="block text-xs text-[#E0D8C8]/80">{Math.floor(rec.confidence*100)}%</span>}{rec.geometry != null && <span className="block text-xs text-[#E0D8C8]/80">Geometry {rec.geometry.toFixed(1)}</span>}</span>
              </div>
            ))}
          </div>
        ) : (
          <span className="text-xs text-[#A4B0C4]">{t("pairingGrid.noRecommendations")}</span>
        )}
      </div>

      <div className="mt-3 space-y-2">
        <div className="text-xs font-semibold text-white">{t("pairingGrid.checkAnyBlend")}</div>
        <Select value={selectedBlendId} onValueChange={setSelectedBlendId}>
          <SelectTrigger className="text-sm text-[#E0D8C8] border-[#8b6239]/30 bg-[#3b4042]/50 hover:bg-[#3b4042]/70">
            <SelectValue placeholder={t("pairingGrid.selectABlend")} />
          </SelectTrigger>
          <SelectContent>
            {allBlends.map(b => (
              <SelectItem key={b.id} value={String(b.id)}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedBlendId && (
          <div className="space-y-2">
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate text-[#E0D8C8]">{selectedBlendName}</span>
              <span className="font-medium text-white">
                {selectedBlendScore !== null ? selectedBlendScore : t("pairingGrid.noScore")}
              </span>
            </div>
            {selectedBlendScore === null && (
              <Button
                size="sm"
                variant="outline"
                onClick={calculateScore}
                className="w-full text-[#E0D8C8] border-[#8b6239]/30 hover:bg-[#3b4042]/50"
              >
                {t("pairingGrid.getScore")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}