import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { useAppState } from "@/app/appStore";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/StatusChip";
import { formatDate } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatTime } from "@/lib/time";
import type { VisitStatus } from "@/lib/types";

const STATUSES: VisitStatus[] = ["planned", "covered", "uncovered", "warning", "moved", "escalated", "external", "cancelled"];

export function HomePage() {
  const { t, lang } = useI18n();
  const { data } = useAppState();

  return (
    <section className="space-y-8">
      <div className="space-y-3">
        <p className="m-0 text-sm font-medium uppercase tracking-wide text-brand-2">{t("home.eyebrow")}</p>
        <h1 className="m-0 text-4xl font-extrabold text-brand sm:text-5xl">{t("home.title")}</h1>
        <p className="m-0 max-w-2xl text-lg text-muted">{t("home.lead")}</p>
        <p className="m-0 text-sm text-muted">
          {t("home.demoDay", { date: formatDate(data.date, lang), time: formatTime(data.nowMin) })}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/tyonjohto">
            {t("home.openDispatcher")} <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/siivooja">{t("home.openCleaner")}</Link>
        </Button>
      </div>

      <div className="rounded-lg border bg-surface p-4">
        <h2 className="m-0 mb-3 text-base font-bold">{t("home.statuses")}</h2>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {STATUSES.map((s) => (
            <li key={s}>
              <StatusChip status={s} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
