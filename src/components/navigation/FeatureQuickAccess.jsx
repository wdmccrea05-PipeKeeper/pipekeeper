// Quick access panel for feature discoverability
// Helps users remember where features live without redesigning navigation

import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { createPageUrl } from '@/components/utils/createPageUrl';
import { useNavigate } from 'react-router-dom';
import { Package, Leaf, BarChart3, FileText, Sparkles, User, HelpCircle, CreditCard, GlassWater, Cigarette, Wrench, Wallet, Share2, ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { useModuleVisibility } from '@/components/hooks/useModuleVisibility';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';

export default function FeatureQuickAccess({ isOpen, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isModuleEnabled } = useModuleVisibility();
  const { user } = useCurrentUser();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  
  const features = [
    isModuleEnabled('pipekeeper') && {
      icon: Package,
      label: t("nav.pipes"),
      description: t("quickAccess.catalogPipes"),
      page: "Pipes",
    },
    isModuleEnabled('pipekeeper') && {
      icon: Leaf,
      label: t("nav.tobacco"),
      description: t("quickAccess.manageBlendsAndCellar"),
      page: "Tobacco",
    },
    isModuleEnabled('whiskeykeeper') && {
      icon: GlassWater,
      label: t("quickAccess.whiskeyLabel"),
      description: t("quickAccess.manageWhiskey"),
      page: "Whiskey",
    },
    isModuleEnabled('cigarkeeper') && {
      icon: Cigarette,
      label: t("quickAccess.cigarsLabel"),
      description: t("quickAccess.manageCigars"),
      page: "Cigars",
    },
    {
      icon: BarChart3,
      label: t("quickAccess.collectionInsights"),
      description: t("quickAccess.viewPairingsUsageTrends"),
      page: "Insights",
    },
    {
      icon: FileText,
      label: t("quickAccess.reportsExports"),
      description: t("quickAccess.generatePDFCSV"),
      page: "ReportingCenter",
    },
    {
      icon: Wrench,
      label: t("quickAccess.collectionTools"),
      description: t("quickAccess.collectionToolsDesc"),
      page: "CollectionTools",
    },
    {
      icon: Share2,
      label: t("quickAccess.shareAndGift"),
      description: t("quickAccess.shareAndGiftDesc"),
      page: "ShareCenter",
    },
    {
      icon: Wallet,
      label: t("quickAccess.valuationCenter"),
      description: t("quickAccess.valuationCenterDesc"),
      page: "ValuationCenter",
    },
    {
      icon: Sparkles,
      label: t("quickAccess.aiTools"),
      description: t("quickAccess.photoIdentificationOptimization"),
      page: "AIUpdates",
    },
    {
      icon: CreditCard,
      label: t("subscription.title"),
      description: t("quickAccess.manageSubscription"),
      page: "Subscription",
    },
    {
      icon: User,
      label: t("nav.profile"),
      description: t("quickAccess.accountSettings"),
      page: "Profile",
    },
    isAdmin && {
      icon: ShieldCheck,
      label: t("quickAccess.entitlementDiagnostics"),
      description: t("quickAccess.entitlementDiagnosticsDesc"),
      href: "/AdminDiagnostics",
    },
    {
      icon: HelpCircle,
      label: t("nav.help"),
      description: t("nav.faq"),
      page: "HelpCenter",
    },
  ].filter(Boolean);
  
  const handleFeatureClick = (feature) => {
    const url = feature.href || createPageUrl(feature.page);
    navigate(url + (feature.hash || ''));
    onClose();
  };
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">{t("quickAccess.quickAccess")}</DialogTitle>
          <p className="text-sm text-[#E0D8C8]/70">{t("quickAccess.jumpToFeatures")}</p>
        </DialogHeader>
        
        <div className="grid gap-3 mt-4">
          {features.map((feature, index) => (
            <button
              key={index}
              onClick={() => handleFeatureClick(feature)}
              className="flex items-start gap-3 p-3 rounded-lg hover:bg-white/5 transition-colors text-left"
            >
              <div className="w-10 h-10 rounded-lg bg-[#705d39]/20 flex items-center justify-center flex-shrink-0">
                <feature.icon className="w-5 h-5 text-[#705d39]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#E0D8C8] text-sm">{feature.label}</p>
                <p className="text-xs text-[#E0D8C8]/70 mt-0.5">{feature.description}</p>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}