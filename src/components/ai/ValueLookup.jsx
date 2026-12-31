import React, { useState, useRef } from 'react';
import { appraisalAmount } from '@/lib/valuation/applyPipeAppraisal';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, DollarSign, TrendingUp, AlertCircle } from "lucide-react";
import { trackedInvokeLLM } from '@/lib/integrationTelemetry';
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "@/components/i18n/safeTranslation";
import { useCurrency } from "@/lib/currency/useCurrency";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/hooks/useCurrentUser";
import UpgradePrompt from "@/components/subscription/UpgradePrompt";
import { hasModuleProAccess } from "@/components/utils/moduleEntitlements";

export default function ValueLookup({ pipe, onUpdateValue }) {
  const { t } = useTranslation();
  const { formatFromBase } = useCurrency();
  const { user } = useCurrentUser();
  const hasPremium = hasModuleProAccess(user, 'pipekeeper');
  const [loading, setLoading] = useState(false);
  const [valuation, setValuation] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(null);
  const [applyError, setApplyError] = useState('');
  const applyLock = useRef(false);
  const amount = appraisalAmount(valuation?.estimated_value_mid);

  const lookupValue = async () => {
    setLoading(true);
    setApplied(null);
    setApplyError('');
    try {
      const condition = pipe.condition_tracking?.overall_condition || pipe.condition || 'Unknown';
      const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long' });

      // Collect stamping photos if available
      const stampingPhotos = (pipe.photos || []).filter(
        p => typeof p === 'string'
          ? p.toLowerCase().includes('stamp')
          : p?.photo_type === 'stamping'
      ).map(p => typeof p === 'string' ? p : p?.url).filter(Boolean);

      const pipeDescription = `
        Pipe: ${pipe.name}
        Maker: ${pipe.maker || 'Unknown'}
        Country of Origin: ${pipe.country_of_origin || 'Unknown'}
        Shape: ${pipe.shape || 'Unknown'}
        Bowl Material: ${pipe.bowl_material || 'Unknown'}
        Stem Material: ${pipe.stem_material || 'Unknown'}
        Finish: ${pipe.finish || 'Unknown'}
        Year Made: ${pipe.year_made || 'Unknown'}
        Condition: ${condition}
        Stamping: ${pipe.stamping || 'Not specified'}
      `;

      const result = await trackedInvokeLLM({
        prompt: `You are an expert pipe appraiser with extensive knowledge of the estate pipe market. Research and estimate the current market value of this pipe based on recent sales data, collector interest, and market trends.

Current date: ${today}

${pipeDescription}

Search for:
1. Recent eBay sold listings for similar pipes
2. Estate pipe dealer prices (smokingpipes.com, cupojoes.com, 4noggins.com, etc.)
3. Auction results for this maker/style
4. Collector forum discussions on value

IMPORTANT VALUATION GUIDELINES:
- Estate pipes from quality makers typically range from $100-$500+
- Artisan pipes often start at $200-$300 and can exceed $1000
- Factory pipes in good condition: $75-$300 depending on maker
- Premium makers (Dunhill, Charatan, Peterson, Savinelli): $150-$800+
- Modern artisans: $250-$2000+
- Vintage collectibles can command significant premiums
- Condition heavily impacts value - excellent condition adds 30-50%

BE REALISTIC with valuations based on actual market prices, not theoretical values.

CRITICAL: Do NOT include any URLs, links, sources, citations, or website names in your response. Provide only descriptions and analysis.

Provide a detailed valuation in JSON format with:
- estimated_value_low: low end of value range in USD
- estimated_value_high: high end of value range in USD
- estimated_value_mid: most likely value in USD
- confidence: "high", "medium", or "low" based on data availability
- market_factors: array of factors affecting value (positive and negative, no sources)
- comparable_sales: brief description of similar pipes and their prices (no sources or links)
- notes: any important considerations for this specific pipe (no sources or links)
- value_trend: "rising", "stable", or "declining"`,
        add_context_from_internet: true,
        ...(stampingPhotos.length > 0 ? { file_urls: stampingPhotos } : {}),
        response_json_schema: {
          type: "object",
          properties: {
            estimated_value_low: { type: "number" },
            estimated_value_high: { type: "number" },
            estimated_value_mid: { type: "number" },
            confidence: { type: "string" },
            market_factors: { type: "array", items: { type: "string" } },
            comparable_sales: { type: "string" },
            notes: { type: "string" },
            value_trend: { type: "string" }
          }
        }
      }, { feature: 'valuation.lookup', module: 'shared' });

      setValuation(result);
    } catch (err) {
      console.error('Error looking up value:', err);
      toast.error(t("errors.valueLookupFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleApplyValue = async () => {
    if (applyLock.current || amount == null || applied === amount) return;
    applyLock.current = true;
    setApplying(true);
    setApplyError('');
    try {
      const saved = await onUpdateValue(amount);
      if (appraisalAmount(saved?.estimated_value) !== amount || String(saved?.id) !== String(pipe.id)) {
        throw new Error('The saved value could not be verified.');
      }
      setApplied(amount);
      toast.success(t("matching.appraisalValueSaved", "Appraisal value saved"));
    } catch (err) {
      const message = err?.message || t("matching.appraisalSaveFailed", "Could not save the appraisal value. Please try again.");
      setApplyError(message);
      toast.error(message);
    } finally {
      applyLock.current = false;
      setApplying(false);
    }
  };

  const surface = { background: '#303638', color: '#F5F1E7', borderColor: '#766245' };
  const estimateSurface = { background: '#20372F', color: '#F5F1E7', borderColor: '#66A78B' };
  const noteSurface = { background: '#293940', color: '#F5F1E7', borderColor: '#7397A9' };
  const bodyColor = '#E7E1D6';

  const confidenceColors = {
    high: "bg-emerald-100 text-emerald-800 border-emerald-200",
    medium: "bg-amber-100 text-amber-800 border-amber-200",
    low: "bg-rose-100 text-rose-800 border-rose-200"
  };

  const trendIcons = {
    rising: <TrendingUp className="w-4 h-4 text-[#6EE7B7]" />,
    stable: <div className="w-4 h-4 border-t-2 border-stone-400" />,
    declining: <TrendingUp className="w-4 h-4 text-[#FCA5A5] rotate-180" />
  };

  if (!hasPremium) {
    return (
      <UpgradePrompt
        featureName={t("matching.marketValueLookup")}
        description={t("matching.searchMarketDesc")}
      />
    );
  }

  return (
    <div className="space-y-6">
      {!valuation && (
        <div className="text-center py-8">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-emerald-100 to-emerald-200 flex items-center justify-center">
            <DollarSign className="w-8 h-8 text-[#6EE7B7]" />
          </div>
          <h3 className="text-lg font-semibold text-[#F5F1E7] mb-2">{t("matching.marketValueLookup")}</h3>
          <p className="text-[#E7E1D6] mb-6 max-w-md mx-auto">
            {t("matching.searchMarketDesc")}
          </p>
          <Button
            onClick={lookupValue}
            disabled={loading}
            className="min-h-11 text-white" style={{ background: "#047857", color: "#fff" }}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t("matching.searchingMarkets")}
              </>
            ) : (
              <>
                <Search className="w-4 h-4 mr-2" />
                {t("matching.lookupCurrentValue")}
              </>
            )}
          </Button>
        </div>
      )}

      <AnimatePresence>
        {valuation && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-[#F5F1E7]">{t("matching.results")}</h3>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => setCollapsed(!collapsed)}
              >
                {collapsed ? t("common.show") : t("common.hide")}
              </Button>
            </div>

            {!collapsed && (
              <div className="space-y-6">
            {/* Value Estimate */}
            <Card className="overflow-hidden" style={estimateSurface}>
              <CardHeader className="p-4 sm:p-6 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-[#6EE7B7]" />
                    {t("matching.estimatedValue")}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={confidenceColors[valuation.confidence]}>
                      {valuation.confidence} {t("matching.confidence")}
                    </Badge>
                    {valuation.value_trend && (
                      <div className="flex items-center gap-1 text-sm text-[#E7E1D6]">
                        {trendIcons[valuation.value_trend]}
                        <span className="capitalize">{valuation.value_trend}</span>
                      </div>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-4 sm:px-6 pb-5">
                <div className="text-center py-4">
                  <div className="text-3xl sm:text-4xl font-bold text-[#A7F3D0] mb-2 break-words">
                    {amount == null ? "—" : formatFromBase(amount)}
                  </div>
                  <div className="text-sm text-[#E7E1D6]">
                    {t("matching.range")} {formatFromBase(valuation.estimated_value_low)} - {formatFromBase(valuation.estimated_value_high)}
                  </div>
                </div>
                <Button 
                  onClick={handleApplyValue}
                  type="button" disabled={applying || amount == null || applied === amount} className="w-full min-h-11 mt-4 text-white" style={{ background: "#047857", color: "#fff" }}
                >
                  {applying ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t("common.saving", "Saving…")}</> : applied === amount && amount != null ? t("matching.appraisalApplied", "Value applied") : t("matching.applyThisValue")}
                </Button>
                {applied != null && <p role="status" className="mt-3 text-sm text-[#A7F3D0] font-medium">{t("matching.appraisalSavedToRecord", "Saved to this pipe:")} {formatFromBase(applied)}.</p>}
                {applyError && <p role="alert" className="mt-3 text-sm text-[#FECACA] break-words">{applyError}</p>}
                {amount == null && <p role="status" className="mt-3 text-sm text-[#FECACA]">{t("matching.invalidAppraisal", "No valid appraisal amount was returned. Search again.")}</p>}
              </CardContent>
            </Card>

            {/* Market Factors */}
            <Card style={surface}>
              <CardHeader className="p-4 sm:p-6 pb-3">
                <CardTitle className="text-lg">{t("matching.marketFactors")}</CardTitle>
              </CardHeader>
              <CardContent className="px-4 sm:px-6 pb-5">
                <ul className="space-y-2">
                  {valuation.market_factors?.map((factor, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed min-w-0" style={{ color: bodyColor }}>
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" />
                      <span className="min-w-0 break-words">{factor}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* Comparable Sales */}
            <Card style={surface}>
              <CardHeader className="p-4 sm:p-6 pb-3">
                <CardTitle className="text-lg">{t("matching.comparableSales")}</CardTitle>
              </CardHeader>
              <CardContent className="px-4 sm:px-6 pb-5">
                <p className="leading-relaxed break-words" style={{ color: bodyColor }}>{(valuation.comparable_sales || '').replace(/https?:\/\/\S+/g, '[link removed]')}</p>
              </CardContent>
            </Card>

            {/* Notes */}
            {valuation.notes && (
              <Card style={noteSurface}>
                <CardHeader className="p-4 sm:p-6 pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-[#BAE6FD]" />
                    {t("matching.importantNotes")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 sm:px-6 pb-5">
                  <p className="leading-relaxed break-words" style={{ color: bodyColor }}>{valuation.notes}</p>
                </CardContent>
              </Card>
            )}

              <div className="text-center">
                <Button variant="outline" disabled={applying} onClick={() => {setValuation(null); setApplied(null); setApplyError('');}}>
                  {t("matching.searchAgain")}
                </Button>
              </div>
            </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}