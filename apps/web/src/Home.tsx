import { SearchCheck } from "lucide-react";
import { evaluate, startReview, worst } from "./review.ts";
import { samples } from "./samples.ts";
import { ButtonLink, SampleProgress, StatusText } from "./ui.tsx";

const results = samples.map((sample) => {
  const { issues } = evaluate(startReview(sample.raw).values);
  const flagged = issues.filter(({ severity }) => severity !== "unchecked");
  return { sample, count: flagged.length, status: worst(flagged) ?? ("pass" as const) };
});

export function Home({ finished }: { finished: string[] }) {
  return (
    <div className="home">
      <h1>Does this GST invoice add up?</h1>
      <p className="lead">
        Patram 1.5 reads the invoice. Plain code checks the GSTINs, tax and totals. You confirm the
        fields that matter, then export.
      </p>
      <h2>Pick a sample invoice</h2>
      {finished.length > 0 && <SampleProgress finished={finished.length} total={samples.length} />}
      <ul className="samples">
        {results.map(({ sample, count, status }) => (
          <li key={sample.id}>
            <a href={`#/${sample.id}`}>
              <img src={sample.image} alt="" loading="lazy" />
              <strong>{sample.title}</strong>
              <StatusText status={status}>
                {count ? `${count} flagged` : "Nothing flagged"}
              </StatusText>
              {finished.includes(sample.id) && <StatusText status="pass">Finished</StatusText>}
            </a>
          </li>
        ))}
      </ul>
      <h2>Or find the mistake yourself</h2>
      <p>Five short invoices, one mistake in each. There is no timer.</p>
      <ButtonLink icon={SearchCheck} href="#/spot">
        Spot the mistake
      </ButtonLink>
      <p className="small fictional">All companies, GSTINs and invoices here are fictional.</p>
    </div>
  );
}
