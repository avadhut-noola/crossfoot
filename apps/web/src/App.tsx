import { useEffect, useRef, useState } from "react";
import { Home } from "./Home.tsx";
import { ReviewScreen } from "./ReviewScreen.tsx";
import { type Action, evaluate, type Review, reduceReview, startReview } from "./review.ts";
import { samples } from "./samples.ts";

const sampleFromHash = () => samples.find(({ id }) => location.hash === `#/${id}`);

export function App() {
  const [sample, setSample] = useState(sampleFromHash);
  // Reviews live only in this tab and are gone when it closes.
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [exported, setExported] = useState<string[]>([]);
  const uploadDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onChange = () => {
      setSample(sampleFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const reviewOf = (id: string) =>
    reviews[id] ?? startReview(samples.find((item) => item.id === id)?.raw);

  const update = (id: string, action: Action) =>
    setReviews((all) => {
      const current = all[id] ?? startReview(samples.find((item) => item.id === id)?.raw);
      return { ...all, [id]: reduceReview(current, action) };
    });

  const seen = exported
    .filter((id) => id !== sample?.id)
    .map((id) => evaluate(reviewOf(id).values).invoice);

  return (
    <>
      <header className="top">
        <a className="brand" href="#/">
          <img src="/logo.svg" alt="" width="32" height="32" />
          Crossfoot
        </a>
        <button type="button" onClick={() => uploadDialog.current?.showModal()}>
          Upload an invoice
        </button>
      </header>
      <main>
        {sample ? (
          <ReviewScreen
            key={sample.id}
            sample={sample}
            review={reviewOf(sample.id)}
            seen={seen}
            dispatch={(action) => update(sample.id, action)}
            onExport={() => setExported((ids) => [...new Set([...ids, sample.id])])}
          />
        ) : (
          <Home />
        )}
      </main>
      <dialog ref={uploadDialog} aria-labelledby="upload-title">
        <h2 id="upload-title">Uploads are not open yet</h2>
        <p>
          We are still building this part. Until then, try one of the 10 sample invoices. They use
          real Patram results, and you can edit, check and export them.
        </p>
        <form method="dialog">
          <button type="submit" className="primary">
            Back to the samples
          </button>
        </form>
      </dialog>
    </>
  );
}
