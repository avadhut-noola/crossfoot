import { evaluate, startReview } from "./review.ts";
import { samples } from "./samples.ts";

const results = samples.map((sample) => {
  const { issues } = evaluate(startReview(sample.raw).values);
  return { sample, count: issues.filter(({ severity }) => severity !== "unchecked").length };
});

export function Home() {
  return (
    <div className="home">
      <h1>Does this GST invoice add up?</h1>
      <p className="lead">
        Patram 1.5 reads the invoice. Plain code checks the GSTINs, tax and totals. You confirm the
        fields that matter, then export.
      </p>
      <h2>Pick a sample invoice</h2>
      <ul className="samples">
        {results.map(({ sample, count }) => (
          <li key={sample.id}>
            <a href={`#/${sample.id}`}>
              <img src={sample.image} alt="" loading="lazy" />
              <strong>{sample.title}</strong>
              <span className={count ? "flagged" : "clear"}>
                {count ? `${count} flagged` : "Nothing flagged"}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="small">All companies, GSTINs and invoices here are fictional.</p>
    </div>
  );
}
