import { Upload } from "lucide-react";
import { useEffect, useState } from "react";
import type { Doc } from "./doc.ts";
import { Home } from "./Home.tsx";
import { ReviewScreen } from "./ReviewScreen.tsx";
import {
  type Action,
  changes,
  evaluate,
  type Review,
  reduceReview,
  startReview,
  type Values,
} from "./review.ts";
import { SpotScreen } from "./SpotScreen.tsx";
import { samples } from "./samples.ts";
import { UploadScreen } from "./UploadScreen.tsx";
import { ButtonLink } from "./ui.tsx";
import { useUpload } from "./useUpload.ts";

const pageFromHash = () => location.hash.replace(/^#\/?/, "");

export function App() {
  const [page, setPage] = useState(pageFromHash);
  // Uploads and reviews live only in this tab and are gone when it closes.
  const [uploads, setUploads] = useState<Doc[]>([]);
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  /** The values each invoice had when it was last exported. */
  const [exported, setExported] = useState<Record<string, Values>>({});
  const upload = useUpload((doc) => setUploads((all) => [...all, doc]));

  useEffect(() => {
    const onChange = () => {
      setPage(pageFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const docs = [...samples, ...uploads];
  const doc = docs.find(({ id }) => id === page);
  const reviewOf = (id: string) =>
    reviews[id] ?? startReview(docs.find((item) => item.id === id)?.raw);
  const update = (id: string, action: Action) =>
    setReviews((all) => ({ ...all, [id]: reduceReview(all[id] ?? reviewOf(id), action) }));
  const seen = Object.keys(exported)
    .filter((id) => id !== doc?.id)
    .map((id) => evaluate(reviewOf(id).values).invoice);

  const finished = samples.filter(({ id }) => exported[id]).map(({ id }) => id);
  const current = samples.findIndex(({ id }) => id === page);
  const progress = {
    finished: finished.length,
    total: samples.length,
    // Carries on from this sample, then starts again from the first.
    next: [...samples.slice(current + 1), ...samples.slice(0, Math.max(0, current))].find(
      ({ id }) => !exported[id],
    ),
  };

  const { state } = upload;

  // An upload costs one of two tries, so an unexported one counts even before any correction.
  const unsaved =
    state.phase === "reading" ||
    docs.some(({ id, raw }) => {
      const review = reviews[id];
      if (exported[id] && exported[id] === review?.values) return false;
      const paidFor = raw !== null && uploads.some((item) => item.id === id);
      return paidFor || (review !== undefined && changes(review).length > 0);
    });
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const uploadHref = state.phase === "ready" ? `#/${state.id}` : "#/upload";
  const uploadLink = {
    idle: "Upload an invoice",
    reading: "Reading your invoice…",
    failed: "Upload an invoice",
    ready: "Your invoice is ready",
  }[state.phase];

  return (
    <>
      <header className="top">
        <a className="brand" href="#/">
          <img src="/logo.svg" alt="" width="32" height="32" />
          Crossfoot
        </a>
        <ButtonLink icon={Upload} href={uploadHref}>
          {uploadLink}
        </ButtonLink>
      </header>
      <main>
        {doc ? (
          <ReviewScreen
            key={doc.id}
            doc={doc}
            review={reviewOf(doc.id)}
            seen={seen}
            dispatch={(action) => update(doc.id, action)}
            progress={current === -1 ? null : progress}
            onExport={(values) => setExported((all) => ({ ...all, [doc.id]: values }))}
          />
        ) : page === "upload" ? (
          <UploadScreen {...upload} />
        ) : page === "spot" ? (
          <SpotScreen />
        ) : (
          <Home finished={finished} uploadHref={uploadHref} />
        )}
      </main>
    </>
  );
}
