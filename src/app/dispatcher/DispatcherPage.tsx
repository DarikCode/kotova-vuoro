import { LayoutGroup, MotionConfig } from "motion/react";
import { useMemo, useState } from "react";
import { useAppState } from "@/app/appStore";
import { CleanerCards } from "@/app/dispatcher/CleanerCards";
import { SickReportDialog } from "@/app/dispatcher/SickReportDialog";
import { Timeline } from "@/app/dispatcher/Timeline";
import { Toolbar } from "@/app/dispatcher/Toolbar";
import { UncoveredLane } from "@/app/dispatcher/UncoveredLane";
import { useMediaQuery } from "@/hooks/use-media-query";
import { buildBoard } from "@/lib/board";
import type { Cleaner } from "@/lib/types";

export function DispatcherPage() {
  const { data, past } = useAppState();
  const board = useMemo(() => buildBoard(data), [data]);
  const [sickFor, setSickFor] = useState<Cleaner | null>(null);
  // Render only one layout: both use the same Motion layoutIds for the
  // slide animation, and two mounted copies would hide each other.
  const wide = useMediaQuery("(min-width: 768px)");

  return (
    // reducedMotion="user": no sliding when the OS asks for reduced motion.
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="space-y-5">
          <Toolbar data={data} counts={board.counts} canUndo={past.length > 0} />
          <UncoveredLane visits={board.uncovered} hadAbsences={data.absences.length > 0} />
          {wide ? (
            <Timeline board={board} onReportSick={setSickFor} />
          ) : (
            <CleanerCards board={board} onReportSick={setSickFor} />
          )}
        </div>
      </LayoutGroup>
      <SickReportDialog cleaner={sickFor} onClose={() => setSickFor(null)} />
    </MotionConfig>
  );
}
