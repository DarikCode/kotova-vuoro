import { CalendarArrowUp, Clock, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { getCleaner, type TimeSlot } from "@/lib/logic";
import { formatTime } from "@/lib/time";
import type { DemoData } from "@/lib/types";

/** Shown when nobody passes the rules: shift time, move day, or escalate. */
export function NoCandidateOptions({
  data,
  slots,
  onShift,
  onMoveDay,
  onEscalate,
}: {
  data: DemoData;
  slots: TimeSlot[];
  onShift: (startMin: number) => void;
  onMoveDay: () => void;
  onEscalate: () => void;
}) {
  const { t } = useI18n();
  const firstName = (id: string) => getCleaner(data, id).name.split(" ")[0];

  return (
    <section aria-labelledby="none-title" className="space-y-4 divide-y divide-line [&>*]:pt-4 [&>*:first-child]:pt-0">
      <div>
        <h3 id="none-title" className="m-0 font-display text-base font-extrabold text-text">
          {t("cover.noneTitle")}
        </h3>
        <p className="m-0 mt-1 text-sm text-muted">{t("cover.noneBody")}</p>
      </div>

      <div>
        <h4 className="m-0 mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <Clock aria-hidden="true" className="size-4" />
          {t("cover.shiftTitle")}
        </h4>
        {slots.length > 0 ? (
          <ul className="m-0 grid list-none gap-2 p-0">
            {slots.slice(0, 4).map((slot) => (
              <li key={slot.startMin}>
                <Button
                  variant="outline"
                  onClick={() => onShift(slot.startMin)}
                  className="h-auto min-h-11 w-full justify-between bg-bg py-2"
                >
                  <span className="font-semibold">{t("cover.shiftSlot", { time: formatTime(slot.startMin) })}</span>
                  <span className="truncate text-xs font-normal text-muted">
                    {t("cover.shiftWho", { names: slot.candidateIds.slice(0, 3).map(firstName).join(", ") })}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-muted">{t("cover.shiftNone")}</p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={onMoveDay} className="h-auto min-h-11 flex-col items-start gap-0 bg-bg py-2 text-left">
          <span className="flex items-center gap-1.5 font-semibold">
            <CalendarArrowUp aria-hidden="true" className="size-4" />
            {t("cover.moveDay")}
          </span>
          <span className="text-xs font-normal whitespace-normal text-muted">{t("cover.moveDayHint")}</span>
        </Button>
        <Button variant="outline" onClick={onEscalate} className="h-auto min-h-11 flex-col items-start gap-0 bg-bg py-2 text-left">
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert aria-hidden="true" className="size-4" />
            {t("cover.escalate")}
          </span>
          <span className="text-xs font-normal whitespace-normal text-muted">{t("cover.escalateHint")}</span>
        </Button>
      </div>
    </section>
  );
}
