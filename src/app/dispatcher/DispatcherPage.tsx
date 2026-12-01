import { LayoutGroup, MotionConfig } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppState } from "@/app/appStore";
import { ActivityLog } from "@/app/dispatcher/ActivityLog";
import { CleanerCards } from "@/app/dispatcher/CleanerCards";
import { CoveragePanel } from "@/app/dispatcher/CoveragePanel";
import { SickReportDialog } from "@/app/dispatcher/SickReportDialog";
import { Outbox } from "@/app/dispatcher/Outbox";
import { Timeline } from "@/app/dispatcher/Timeline";
import { TryGuide } from "@/app/dispatcher/TryGuide";
import { Toolbar } from "@/app/dispatcher/Toolbar";
import { UncoveredLane } from "@/app/dispatcher/UncoveredLane";
import { showToast } from "@/components/Toast";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useI18n } from "@/i18n/useI18n";
import { buildBoard } from "@/lib/board";
import { uncoveredVisits } from "@/lib/logic";
import { appStore } from "@/app/appStore";
import type { Cleaner } from "@/lib/types";

export function DispatcherPage() {
  const { data, canUndo } = useAppState();
  const board = useMemo(() => buildBoard(data), [data]);
  const [sickFor, setSickFor] = useState<Cleaner | null>(null);
  // null = panel closed; { visitId: null } = open on the "all covered" state.
  const [cover, setCover] = useState<{ visitId: string | null } | null>(null);
  const openCover = (visitId: string | null) => setCover({ visitId });
  // Render only one layout: both use the same Motion layoutIds for the
  // slide animation, and two mounted copies would hide each other.
  const wide = useMediaQuery("(min-width: 768px)");
  const { t } = useI18n();

  // A sick report made somewhere else (a cleaner's phone, another
  // dispatcher) arrives live: say so, since nobody here clicked anything.
  const knownAbsences = useRef(new Set(data.absences.map((a) => a.cleanerId)));
  useEffect(() => {
    for (const a of data.absences) {
      if (knownAbsences.current.has(a.cleanerId)) continue;
      if (a.cleanerId !== sickFor?.id) {
        const name = data.cleaners.find((c) => c.id === a.cleanerId)?.name ?? "";
        const count = data.visits.filter((v) => v.originalCleanerId === a.cleanerId && v.status === "uncovered").length;
        showToast(t("live.sickReported", { name, count }));
      }
    }
    knownAbsences.current = new Set(data.absences.map((a) => a.cleanerId));
  }, [data, sickFor, t]);

  return (
    // reducedMotion="user": no sliding when the OS asks for reduced motion.
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="space-y-5">
          <Toolbar data={data} counts={board.counts} canUndo={canUndo} />
          <TryGuide />
          <UncoveredLane visits={board.uncovered} hadAbsences={data.absences.length > 0} onFind={openCover} />
          {wide ? (
            <Timeline board={board} onReportSick={setSickFor} />
          ) : (
            <CleanerCards board={board} onReportSick={setSickFor} />
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            <Outbox drafts={data.outbox} />
            <ActivityLog data={data} />
          </div>
        </div>
      </LayoutGroup>
      <SickReportDialog
        cleaner={sickFor}
        onClose={() => setSickFor(null)}
        // Go straight to re-coverage: the panel opens on the earliest uncovered visit.
        onReported={() => openCover(uncoveredVisits(appStore.getState().data)[0]?.id ?? null)}
      />
      <CoveragePanel
        data={data}
        open={cover !== null}
        visitId={cover?.visitId ?? null}
        onVisitChange={openCover}
        onClose={() => setCover(null)}
      />
    </MotionConfig>
  );
}
