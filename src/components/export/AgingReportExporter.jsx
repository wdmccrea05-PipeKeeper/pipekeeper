import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { base44 } from "@/api/base44Client";
import { Download, FileJson, Loader2 } from "lucide-react";
import { useEntitlements } from "@/components/hooks/useEntitlements";
import UpgradePrompt from "@/components/subscription/UpgradePrompt";
import { useTranslation } from "@/components/i18n/safeTranslation";
import { toast } from "sonner";

function decodeReportBytes(base64) {
  if (typeof base64 !== 'string' || !base64) throw new Error('Report contains no data');
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

export default function AgingReportExporter({ user }) {
  const entitlements = useEntitlements();
  const { t } = useTranslation();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);

  if (!entitlements.canUse("EXPORT_REPORTS")) {
    return (
      <UpgradePrompt 
        featureName={t("agingReport.featureName")}
        description={t("agingReport.featureDescription")}
      />
    );
  }

  const handleExportPDF = async () => {
    setLoading(true);
    try {
      const response = await base44.functions.invoke('generateAgingReportPDF', {
        startDate,
        endDate,
        response_format: 'base64',
      });
      const blob = new Blob([decodeReportBytes(response.data?.base64)], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aging-report-${startDate}-to-${endDate}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (error) {
      console.error('PDF export failed:', error);
      toast.error(t("agingReport.failedPdf"));
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    setLoading(true);
    try {
      const response = await base44.functions.invoke('generateAgingReportExcel', {
        startDate,
        endDate,
        response_format: 'base64',
      });
      const blob = new Blob([decodeReportBytes(response.data?.base64)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aging-report-${startDate}-to-${endDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (error) {
      console.error('Excel export failed:', error);
      toast.error(t("agingReport.failedExcel"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-[#3b4042] to-[#303436] border border-[#8b6239]/30 rounded-lg p-4 space-y-4 mb-4">
      <div>
        <h3 className="font-semibold text-[#E0D8C8] mb-3">{t("agingReport.title")}</h3>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="flex-1 min-w-0">
            <label className="text-xs text-[#E0D8C8]/70 block mb-1">{t("agingReport.cellairedStartDate")}</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={loading}
              className="text-sm"
            />
          </div>
          <div className="flex-1 min-w-0">
            <label className="text-xs text-[#E0D8C8]/70 block mb-1">{t("agingReport.cellairedEndDate")}</label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              disabled={loading}
              className="text-sm"
            />
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            onClick={handleExportPDF}
            disabled={loading}
            variant="secondary"
            size="sm"
            className="flex-1 min-w-0"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Download className="w-4 h-4 mr-2" />
            )}
            {t("agingReport.downloadPdf")}
          </Button>
          <Button
            onClick={handleExportExcel}
            disabled={loading}
            variant="secondary"
            size="sm"
            className="flex-1 min-w-0"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <FileJson className="w-4 h-4 mr-2" />
            )}
            {t("agingReport.downloadExcel")}
          </Button>
        </div>
      </div>
    </div>
  );
}