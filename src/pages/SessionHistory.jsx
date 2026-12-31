import { summarizeSessionHistory } from "@/lib/sessionHistory/sessionDetails";
import { parseDisplayDate } from '@/shared/utils/calculations/parseDisplayDate';
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useCurrentUser } from "@/components/hooks/useCurrentUser";
import { useTranslation } from "@/components/i18n/safeTranslation";
import { canUserAccessModule } from "@/components/utils/moduleReleaseState";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { toLocalDateYmd } from "@/components/utils/schemaCompatibility";
import { buildSessionCalendarData } from "@/lib/sessionHistory/calendarData";
import { resolveSessionModuleFilter } from "@/lib/sessionHistory/moduleFilter";
import { sortByLabel } from "@/lib/sorting/alphabetical";
import { X, Star, CalendarDays, List } from "lucide-react";
import { fetchAllEntities } from "@/lib/base44/fetchAllEntities";

const BASE_MODULE_FILTERS = ["all", "pipe", "whiskey", "cigar", "pipe_club"];



function getModuleLabel(key) {
  if (key === "all") return "All";
  if (key === "pipe_club") return "Pipe Club";
  return key[0].toUpperCase() + key.slice(1);
}

function formatDateLabel(value) {
  if (!value) return "Unknown date";
  const d = parseDisplayDate(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function normalizeSessions({ smokingLogs = [], tastingLogs = [], cigarSessions = [], wineTastings = [], pipeClubSessions = [] }) {
  const pipeRows = (smokingLogs || []).map((log) => ({
    id: `pipe_${log.id}`,
    moduleType: "pipe",
    date: log.date,
    itemLabel: [log.pipe_name, log.blend_name].filter(Boolean).join(" • ") || log.pipe_name || "Pipe session",
    rating: log.session_rating ?? null,
    duration: log.duration_minutes ?? null,
    comparisonKey: log.pipe_id && log.blend_id ? JSON.stringify([log.pipe_id, log.bowl_variant_id || null, log.blend_id]) : null,
    journalDetails: [log.recorded_quantity_grams != null ? `Recorded quantity: ${log.recorded_quantity_grams} g` : null, log.condition_observation ? `Condition: ${log.condition_observation}` : null, log.residual_aroma_observation ? `Residual aroma: ${log.residual_aroma_observation}` : null, log.session_location ? `Location: ${log.session_location}` : null].filter(Boolean),
    notes: log.notes || "",
  }));

  const whiskeyRows = (tastingLogs || []).map((log) => ({
    id: `whiskey_${log.id}`,
    moduleType: "whiskey",
    date: log.tasting_date,
    itemLabel: log.bottle_name || "Whiskey tasting",
    rating: log.rating ?? null,
    notes: log.notes || "",
  }));

  const cigarRows = (cigarSessions || []).map((session) => ({
    id: `cigar_${session.id}`,
    moduleType: "cigar",
    date: session.date,
    itemLabel:
      session.cigar_name ||
      [session.external_cigar_brand, session.external_cigar_name].filter(Boolean).join(" ") ||
      "Cigar session",
    rating: session.overall_enjoyment ?? null,
    duration: session.duration_actual_minutes ?? session.duration_minutes ?? null,
    comparisonKey: session.cigar_id || null,
    notes: session.notes || "",
  }));

  const wineRows = (wineTastings || []).map((tasting) => ({
    id: `wine_${tasting.id}`,
    moduleType: "wine",
    date: tasting.date,
    itemLabel: tasting.wine_name || "Wine tasting",
    rating: tasting.rating ?? null,
    notes: tasting.notes || "",
  }));

  const pipeClubRows = (pipeClubSessions || []).map((s) => ({
    id: `pipe_club_${s.id}`,
    moduleType: "pipe_club",
    date: s.date,
    itemLabel: [s.proposed_blend_name, s.club_name].filter(Boolean).join(" · ") || "Pipe Club session",
    rating: s.overall_rating ?? null,
    notes: s.post_session_notes || "",
  }));

  return [...pipeRows, ...whiskeyRows, ...cigarRows, ...wineRows, ...pipeClubRows];
}

export default function SessionHistory() {
  const { t } = useTranslation();
  const { user } = useCurrentUser();
  const wineEnabled = canUserAccessModule('winekeeper', user, true);
  const MODULE_FILTERS = wineEnabled ? [...BASE_MODULE_FILTERS, "wine"] : BASE_MODULE_FILTERS;
  const [moduleFilter, setModuleFilter] = useState(() =>
    resolveSessionModuleFilter(new URLSearchParams(window.location.search).get("module"), MODULE_FILTERS)
  );
  const [selectedDate, setSelectedDate] = useState(toLocalDateYmd(new Date()));
  const [selectedSession, setSelectedSession] = useState(null);
  const [viewMode, setViewMode] = useState("list");

  const { data, isLoading } = useQuery({
    queryKey: ["session-history-calendar", user?.email],
    enabled: !!user?.email,
    queryFn: async () => {
      const [smokingLogs, tastingLogs, cigarSessions, wineTastings, pipeClubSessions] = await Promise.all([
        fetchAllEntities(base44.entities.SmokingLog, { created_by: user.email }, "-date", 5000, 200, 'SessionHistory:SmokingLog').catch(() => []),
        fetchAllEntities(base44.entities.TastingLog, { created_by: user.email }, "-tasting_date", 5000, 200, 'SessionHistory:TastingLog').catch(() => []),
        fetchAllEntities(base44.entities.CigarSession, { created_by: user.email }, "-date", 5000, 200, 'SessionHistory:CigarSession').catch(() => []),
        wineEnabled
          ? fetchAllEntities(base44.entities.WineTasting, { created_by: user.email }, "-date", 5000, 200, 'SessionHistory:WineTasting').catch(() => [])
          : Promise.resolve([]),
        fetchAllEntities(base44.entities.PipeClubSession, { created_by: user.email }, "-date", 5000, 200, 'SessionHistory:PipeClubSession').catch(() => []),
      ]);
      return { smokingLogs, tastingLogs, cigarSessions, wineTastings, pipeClubSessions };
    },
  });

  const sessions = useMemo(() => normalizeSessions(data || {}), [data]);
  const { byDate, highlightedDates } = useMemo(
    () => buildSessionCalendarData(sessions, moduleFilter),
    [sessions, moduleFilter]
  );
  const chronologicalRows = useMemo(
    () => [...sessions]
      .filter((row) => moduleFilter === "all" || row.moduleType === moduleFilter)
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)),
    [sessions, moduleFilter]
  );
  const selectedDayRows = useMemo(
    () => sortByLabel(byDate[selectedDate] || [], (row) => `${row?.moduleType || ""} ${row?.itemLabel || ""}`),
    [byDate, selectedDate]
  );

  return (
    <div className="space-y-5 p-6 md:p-8 text-[#F5F1E7]">
      <div>
        <h1 className="text-3xl font-bold" style={{ fontFamily: "'Georgia', serif" }}>
          {t("sessionHistory.title", "Session History")}
        </h1>
        <p className="text-sm text-[#D8C7A6]/75 mt-1">
          {t("sessionHistory.subtitle", "Browse past sessions by calendar day across modules.")}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {MODULE_FILTERS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={moduleFilter === key ? "default" : "outline"}
            onClick={() => setModuleFilter(key)}
          >
            {t(`sessionHistory.filter.${key}`, getModuleLabel(key))}
          </Button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#D8C7A6]/70">
          {chronologicalRows.length} {chronologicalRows.length === 1 ? "session" : "sessions"}
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant={viewMode === "list" ? "default" : "outline"} onClick={() => setViewMode("list")}>
            <List className="w-4 h-4 mr-2" /> List
          </Button>
          <Button size="sm" variant={viewMode === "calendar" ? "default" : "outline"} onClick={() => setViewMode("calendar")}>
            <CalendarDays className="w-4 h-4 mr-2" /> Calendar
          </Button>
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="rounded-2xl border border-[rgba(180,140,75,0.2)] bg-[rgba(25,17,11,0.7)] p-4">
          {isLoading ? (
            <p className="text-[#D8C7A6]/75">{t("common.loading")}</p>
          ) : chronologicalRows.length === 0 ? (
            <p className="text-[#D8C7A6]/75">No sessions logged.</p>
          ) : (
            <div className="space-y-2">
              {chronologicalRows.map((row) => (
                <button key={row.id} onClick={() => setSelectedSession(row)}
                  className="w-full text-left rounded-xl p-3 border border-[rgba(180,140,75,0.2)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(180,140,75,0.08)] transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{row.itemLabel}</p>
                      <p className="text-xs text-[#D8C7A6]/70 mt-1">{formatDateLabel(row.date)} • {getModuleLabel(row.moduleType)}{row.duration != null ? ` • ${row.duration} min` : ""}</p>
                      {row.notes ? <p className="text-xs text-[#E0D8C8]/70 mt-2 line-clamp-2">{row.notes}</p> : null}
                    </div>
                    {row.rating != null ? <span className="text-xs text-[#B48C4B] shrink-0">★ {row.rating}</span> : null}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <div className="rounded-2xl border border-[rgba(180,140,75,0.2)] bg-[rgba(25,17,11,0.7)] p-3">
            <Calendar mode="single" selected={new Date(`${selectedDate}T12:00:00`)}
              onSelect={(date) => { if (date) setSelectedDate(toLocalDateYmd(date)); }}
              modifiers={{ hasSessions: highlightedDates }}
              modifiersClassNames={{ hasSessions: "ring-1 ring-[#B48C4B] ring-offset-0" }} />
          </div>
          <div className="rounded-2xl border border-[rgba(180,140,75,0.2)] bg-[rgba(25,17,11,0.7)] p-5">
            <h2 className="text-lg font-semibold mb-3">{selectedDate}</h2>
            {selectedDayRows.length === 0 ? <p className="text-[#D8C7A6]/75">No sessions logged for this day.</p> : (
              <div className="space-y-3">{selectedDayRows.map((row) => (
                <button key={row.id} onClick={() => setSelectedSession(row)}
                  className="w-full text-left rounded-xl p-3 border border-[rgba(180,140,75,0.2)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(180,140,75,0.08)] transition-colors">
                  <p className="text-sm font-semibold">{row.itemLabel}</p>
                  <p className="text-xs text-[#D8C7A6]/70 mt-1">{getModuleLabel(row.moduleType)}{row.rating != null ? ` • ★ ${row.rating}` : ""}</p>
                  {row.notes ? <p className="text-xs text-[#E0D8C8]/70 mt-2 line-clamp-2">{row.notes}</p> : null}
                </button>
              ))}</div>
            )}
          </div>
        </div>
      )}

      {/* Session Detail Modal */}
      {selectedSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.65)" }}
          onClick={() => setSelectedSession(null)}
        >
          <div
            className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-[rgba(180,140,75,0.35)] bg-[#1d1511] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedSession(null)}
              className="absolute top-4 right-4 text-[#D8C7A6]/60 hover:text-[#D8C7A6] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-1 text-xs uppercase tracking-widest text-[#B48C4B]">
              {t(`sessionHistory.module.${selectedSession.moduleType}`, getModuleLabel(selectedSession.moduleType))}
            </div>

            <h3 className="text-lg font-bold text-[#F5F1E7] pr-6">{selectedSession.itemLabel}</h3>

            <div className="mt-1 text-sm text-[#D8C7A6]/70">{selectedSession.date}{selectedSession.duration != null ? ` • ${selectedSession.duration} min` : ""}</div>

            {selectedSession.rating != null && (
              <div className="flex items-center gap-1 mt-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="w-4 h-4"
                    fill={i < selectedSession.rating ? "#B48C4B" : "transparent"}
                    stroke={i < selectedSession.rating ? "#B48C4B" : "#D8C7A6"}
                    strokeWidth={1.5}
                  />
                ))}
                <span className="ml-1 text-sm text-[#D8C7A6]/70">{selectedSession.rating} / 5</span>
              </div>
            )}

            {['pipe','cigar'].includes(selectedSession.moduleType) && (() => {
              const history = summarizeSessionHistory(selectedSession, sessions);
              return <section className="mt-4 rounded-xl bg-[#302b25] border border-[#78664b] text-[#f5f1e7] p-3 space-y-2">
                <h4 className="font-semibold">Session recap</h4>
                <p className="text-sm">{selectedSession.duration != null ? `Recorded duration: ${selectedSession.duration} minutes.` : 'Duration was not recorded.'}</p>
                {history.count ? <p className="text-sm">Earlier comparable records: {history.count}. Median recorded duration: {Math.round(history.median * 10) / 10} minutes. This is historical context, not a target.</p> : <p className="text-sm">There are no earlier comparable records with a recorded duration.</p>}
                {selectedSession.journalDetails?.map((detail, i) => <p key={i} className="text-sm break-words">{detail}</p>)}
                {selectedSession.rating == null && <p className="text-xs text-[#e0d8c8]">No rating was recorded. Add a personal observation if you have one.</p>}
              </section>;
            })()}

            {selectedSession.notes ? (
              <div className="mt-4 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(180,140,75,0.15)] p-3">
                <p className="text-xs uppercase tracking-widest text-[#B48C4B] mb-1">
                  {t("sessionHistory.notes", "Notes")}
                </p>
                <p className="text-sm text-[#E0D8C8] whitespace-pre-wrap">{selectedSession.notes}</p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#D8C7A6]/50 italic">
                {t("sessionHistory.noNotes", "No notes recorded.")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}