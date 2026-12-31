import ProductHelpUpdates from '@/components/help/ProductHelpUpdates';
import React from "react";
import FAQFull from "./FAQFull";
import { isAppleBuild } from "@/components/utils/appVariant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/components/i18n/safeTranslation";

function AppleFAQ() {
  const { t } = useTranslation();
  const proLaunchDateLabel = "2026";

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="mb-2">
        <h1 className="text-3xl font-bold text-[#e8d5b7]">FAQ</h1>
        <p className="text-sm text-[#e8d5b7]/70 mt-2">
          Definitions, general information, and disclaimers
        </p>
      </div>

      <ProductHelpUpdates mode="faq"/>
        <Card className="border-[#8b3a3a]/40 bg-gradient-to-br from-[#34383a] to-[#292c2e]">
        <CardHeader>
          <CardTitle className="text-[#e8d5b7]">{t("faqExtended.whatIsApp")}</CardTitle>
        </CardHeader>
        <CardContent className="text-[#e8d5b7]/80 text-sm space-y-2">
          <p>
            {t("faqExtended.whatIsAppAnswer")}
          </p>
          <p>{t("faqExtended.notRecommendations")}</p>
        </CardContent>
      </Card>

      <Card className="border-[#8b3a3a]/40 bg-gradient-to-br from-[#34383a] to-[#292c2e]">
        <CardHeader>
          <CardTitle className="text-[#e8d5b7]">{t("faqExtended.whatCanDo")}</CardTitle>
        </CardHeader>
        <CardContent className="text-[#e8d5b7]/80 text-sm space-y-2">
          <ul className="list-disc pl-5 space-y-1">
            <li>{t("faqExtended.whatCanDoList1")}</li>
            <li>{t("faqExtended.whatCanDoList2")}</li>
            <li>{t("faqExtended.whatCanDoList3")}</li>
            <li>{t("faqExtended.whatCanDoList4")}</li>
            <li>{t("faqExtended.whatCanDoList5")}</li>
            <li>{t("faqExtended.whatCanDoList6")}</li>
            <li>{t("faqExtended.whatCanDoList7")}</li>
          </ul>
        </CardContent>
      </Card>

      <Card className="border-[#8b3a3a]/40 bg-gradient-to-br from-[#34383a] to-[#292c2e]">
        <CardHeader>
          <CardTitle className="text-[#e8d5b7]">{t("faqExtended.whyMissingFeatures")}</CardTitle>
        </CardHeader>
        <CardContent className="text-[#e8d5b7]/80 text-sm space-y-2">
          <p>
            {t("faqExtended.whyMissingFeaturesAnswer")}
          </p>
        </CardContent>
      </Card>

      <Card className="border-[#8b3a3a]/40 bg-gradient-to-br from-[#34383a] to-[#292c2e]">
        <CardHeader>
          <CardTitle className="text-[#e8d5b7]">{t("faqExtended.whatAreTiers")}</CardTitle>
        </CardHeader>
        <CardContent className="text-[#e8d5b7]/80 text-sm space-y-2">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <b>{t("subscription.free")}:</b> {t("faqExtended.freeTierDesc")}
            </li>

            <li>
              <b>{t("subscription.pro")}:</b> {t("faqExtended.proTierDesc", { date: proLaunchDateLabel })}
            </li>
          </ul>
          <p className="text-[#e8d5b7]/70">
            {t("faqExtended.legacySubscriberNote", { date: proLaunchDateLabel, defaultValue: "Founding subscribers have grandfathered access to all Pro features." })}
          </p>
        </CardContent>
      </Card>

      <Card className="border-[#8b3a3a]/40 bg-gradient-to-br from-[#34383a] to-[#292c2e]">
        <CardHeader>
          <CardTitle className="text-[#e8d5b7]">{t("faqExtended.howGetSupport")}</CardTitle>
        </CardHeader>
        <CardContent className="text-[#e8d5b7]/80 text-sm space-y-2">
          <p>
            {t("faqExtended.howGetSupportAnswer")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function FAQ() {
  if (isAppleBuild) return <AppleFAQ />;
  return <FAQFull />;
}