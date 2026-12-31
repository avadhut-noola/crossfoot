import { Upload } from "lucide-react";
import { useEffect, useState } from "react";
import type { Doc } from "./doc.ts";
import { Home } from "./Home.tsx";
import { ReviewScreen } from "./ReviewScreen.tsx";
import { type Action, evaluate, type Review, reduceReview, startReview } from "./review.ts";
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
  const [exported, setExported] = useState<string[]>([]);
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
  const seen = exported
    .filter((id) => id !== doc?.id)
    .map((id) => evaluate(reviewOf(id).values).invoice);

  const { state } = upload;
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
        <ButtonLink icon={Upload} href={state.phase === "ready" ? `#/${state.id}` : "#/upload"}>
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
            onExport={() => setExported((ids) => [...new Set([...ids, doc.id])])}
          />
        ) : page === "upload" ? (
          <UploadScreen {...upload} />
        ) : (
          <Home />
        )}
      </main>
    </>
  );
}
