import { ArrowRight, SearchCheck, Upload } from "lucide-react";
import { Aside } from "./Aside.tsx";
import { EXAMPLE_ID, Example } from "./Example.tsx";
import { Marker } from "./Paper.tsx";
import { placeOf } from "./places.ts";
import { evaluate, startReview, worst } from "./review.ts";
import { samples } from "./samples.ts";
import { ButtonLink, SampleProgress, StatusText } from "./ui.tsx";

const results = samples.map((sample) => {
  const result = evaluate(startReview(sample.raw).values);
  const flagged = result.issues.filter(({ severity }) => severity !== "unchecked");
  const fields = [...new Set(flagged.map(({ field }) => field))];
  const places = fields.flatMap((field) => placeOf(sample.id, field) ?? []);
  const size = placeOf(sample.id, "supplier_name")?.image ?? { width: 1240, height: 1754 };
  const status = worst(flagged) ?? ("pass" as const);
  return { sample, count: flagged.length, status, places, size };
});
type SampleResult = (typeof results)[number];

/** The top of the page, with everything the checks flagged marked on it. */
function Thumbnail({ sample, places, size }: SampleResult) {
  return (
    <svg className="thumb" viewBox={`0 0 ${size.width} ${size.width * 0.76}`} aria-hidden="true">
      <image href={sample.image} {...size} />
      {places.map((place) => (
        <Marker key={`${place.box.x} ${place.box.y}`} place={place} />
      ))}
    </svg>
  );
}

export function Home({ finished, uploadHref }: { finished: string[]; uploadHref: string }) {
  return (
    <div className="home">
      <div className="hero">
        <div>
          <Aside />
          <h1>Does this GST invoice add up?</h1>
          <p className="lead">
            Patram 1.5 reads it. Plain code checks the GSTINs, tax and totals. You confirm the
            fields that matter, then export.
          </p>
          <div className="actions">
            <ButtonLink look="mark" icon={ArrowRight} href={`#/${EXAMPLE_ID}`}>
              Check this invoice
            </ButtonLink>
            <ButtonLink icon={Upload} href={uploadHref}>
              Upload your own
            </ButtonLink>
          </div>
        </div>
        <Example />
      </div>

      <h2>Pick a sample invoice</h2>
      {finished.length > 0 && <SampleProgress finished={finished.length} total={samples.length} />}
      <ul className="samples">
        {results.map((item) => (
          <li key={item.sample.id}>
            <a href={`#/${item.sample.id}`}>
              <Thumbnail {...item} />
              <strong>{item.sample.title}</strong>
              <StatusText status={item.status}>
                {item.count ? `${item.count} flagged` : "Nothing flagged"}
              </StatusText>
              {finished.includes(item.sample.id) && <StatusText status="pass">Finished</StatusText>}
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
