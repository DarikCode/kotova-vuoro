import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { StatusChip, type VisitStatus } from "@/components/StatusChip";

const STATUSES: VisitStatus[] = ["planned", "covered", "uncovered", "warning", "moved", "escalated"];

export function HomePage() {
  return (
    <section className="space-y-8">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-wide text-brand-2">Vuorojen kattaminen</p>
        <h1 className="m-0 text-4xl font-extrabold text-brand sm:text-5xl">Sairastuminen klo 7. Katettu klo 7.02.</h1>
        <p className="m-0 max-w-2xl text-lg text-muted">
          Vuorokone näyttää työnjohdolle heti, mitkä käynnit jäivät kattamatta, ja ehdottaa sääntöjen mukaiset
          sijaiset perusteluineen.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/tyonjohto">
            Avaa työnjohdon näkymä <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/siivooja">Siivoojan sovellus</Link>
        </Button>
      </div>

      <div className="rounded-lg border bg-surface p-4">
        <h2 className="m-0 mb-3 text-base font-bold">Käyntien tilat</h2>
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
