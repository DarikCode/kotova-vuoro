export function PlaceholderPage({ title, step }: { title: string; step?: number }) {
  return (
    <section className="space-y-2">
      <h1 className="m-0 text-3xl font-extrabold text-brand">{title}</h1>
      <p className="m-0 text-muted">{step ? `Rakennetaan vaiheessa ${step}.` : "Tarkista osoite."}</p>
    </section>
  );
}
