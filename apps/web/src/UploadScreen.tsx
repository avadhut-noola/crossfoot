import { useEffect, useRef, useState } from "react";
import { getStatus, type Status } from "./api.ts";
import { type FileError, type PreparedImage, prepareImage, UnusableFile } from "./image.ts";
import type { ImageProblem } from "./quality.ts";
import { Button, ButtonLink, Checkbox, Panel, StatusText } from "./ui.tsx";
import type { UploadState } from "./useUpload.ts";

const FILE_PROBLEMS: Record<ImageProblem | FileError, string> = {
  too_blurry: "This image is too blurry to read safely. Hold the camera steady and try again.",
  too_dark: "This image is too dark. Try again in better light.",
  too_small: "This image is too small. Use one at least 700 pixels wide.",
  no_text: "We can't find any text in this image. Check that it shows the invoice.",
  file_too_large: "This file is over 25 MB. Choose a smaller one.",
  file_type: "Choose a PDF, JPEG, PNG or WebP file.",
  file_unreadable: "This file can't be opened. It may be damaged or protected by a password.",
};

const FAILURES: Record<string, string> = {
  offline: "We can't reach the reader. Check your connection and try again.",
  took_too_long: "No graphics processor (GPU) became free in time. Your try was not used.",
  read_failed: "Patram could not read this invoice. Your try was not used.",
  image_unreadable: "Patram could not open this image. Your try was not used.",
  reader_unavailable:
    "The reader is starting up or not available. Your try was not used. Try again in 2 minutes.",
  gpu_quota:
    "Today's free graphics processor (GPU) time is used up. Your try was not used. Try again tomorrow.",
  uploads_closed: "Uploads are closed at the moment.",
};

/** Says who sees the image. The API names its host, so this cannot fall behind a switch. */
const HOSTS = {
  modal:
    "The image is sent to Patram, which runs on Modal, a cloud computing service. Crossfoot does not keep it, but Modal may keep the result for up to 7 days.",
  zerogpu:
    "The image is sent to Patram, which runs on Hugging Face, a cloud computing service. Crossfoot keeps the result there for about 10 minutes, then deletes it. Hugging Face does not say whether it keeps anything itself.",
  saved: "This is a practice reader. It ignores your image and answers with a sample result.",
};

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

function limitText(reason: string | null, retryAt: number | null) {
  const when = retryAt ? ` Come back after ${time.format(retryAt * 1000)}.` : "";
  return reason === "site_limit"
    ? `Everyone's uploads for today are used up.${when}`
    : `You have used your 2 uploads.${when}`;
}

const Samples = () => <ButtonLink href="#/">Try a sample invoice</ButtonLink>;

function Reading({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <Panel title="Reading your invoice">
      <p role="status">
        {seconds < 60
          ? "Starting the reader. This usually takes about a minute."
          : "Still waiting for a free graphics processor (GPU). This can take a few minutes."}
      </p>
      <p className="elapsed" aria-hidden="true">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </p>
      <p>Keep this tab open. You can look at the samples while you wait.</p>
      <Samples />
    </Panel>
  );
}

interface Props {
  state: UploadState;
  send: (image: PreparedImage) => void;
  fillInByHand: (image: string) => void;
  reset: () => void;
}

export function UploadScreen({ state, send, fillInByHand, reset }: Props) {
  const [status, setStatus] = useState<Status | "loading" | "offline">("loading");
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [fileProblem, setFileProblem] = useState<FileError | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const latest = useRef(0);
  const { phase } = state;

  useEffect(() => {
    if (phase === "reading") return;
    getStatus().then(setStatus, () => setStatus("offline"));
  }, [phase]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const turn = ++latest.current;
    setImage(null);
    setFileProblem(null);
    setPreparing(true);
    try {
      const prepared = await prepareImage(file);
      if (turn === latest.current) setImage(prepared);
    } catch (error) {
      if (turn !== latest.current) return;
      setFileProblem(error instanceof UnusableFile ? error.reason : "file_unreadable");
    } finally {
      if (turn === latest.current) setPreparing(false);
    }
  };

  if (state.phase === "reading") return <Reading since={state.since} />;

  if (state.phase === "ready") {
    return (
      <Panel title="Your invoice is ready">
        <div className="actions">
          <ButtonLink look="primary" href={`#/${state.id}`}>
            Review your invoice
          </ButtonLink>
          <Button onClick={reset}>Upload another</Button>
        </div>
      </Panel>
    );
  }

  if (state.phase === "failed") {
    const limited = state.code === "person_limit" || state.code === "site_limit";
    return (
      <Panel title={limited ? "Upload limit reached" : "That didn't work"}>
        <p role="alert">
          {limited
            ? limitText(state.code, state.retryAt)
            : (FAILURES[state.code] ?? "Something went wrong on our side. Please try again.")}
        </p>
        <div className="actions">
          {!limited && (
            <Button look="primary" onClick={reset}>
              Try again
            </Button>
          )}
          <Button onClick={() => fillInByHand(state.image)}>Fill it in by hand</Button>
          <Samples />
        </div>
      </Panel>
    );
  }

  if (status === "loading") {
    return (
      <Panel title="Upload an invoice">
        <p role="status">Checking whether uploads are open.</p>
      </Panel>
    );
  }

  const blocked =
    status === "offline"
      ? FAILURES.offline
      : !status.open
        ? "Uploads are not open right now. The samples use real Patram results, and you can edit, check and export them."
        : status.reason && limitText(status.reason, status.retry_at);
  if (status === "offline" || blocked) {
    return (
      <Panel
        title={
          status !== "offline" && status.reason ? "Upload limit reached" : "Uploads are closed"
        }
      >
        <p>{blocked}</p>
        <Samples />
      </Panel>
    );
  }

  const problem = fileProblem ?? image?.problem;
  return (
    <Panel title="Upload an invoice">
      <p>
        <strong>{status.left} of 2 tries left.</strong> Tries come back after 24 hours.
      </p>

      <label className="file">
        <span>Choose a PDF or a photo</span>
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(event) => choose(event.target.files?.[0])}
        />
      </label>
      {preparing && <p role="status">Checking the image.</p>}
      {problem && (
        <div role="alert" className="problem">
          <StatusText status="error">{FILE_PROBLEMS[problem]}</StatusText>
        </div>
      )}
      {image && (
        <>
          {image.pages > 1 && <p>Only the first of {image.pages} pages will be read.</p>}
          <img className="preview" src={image.url} alt="The page that will be read" />
        </>
      )}

      <h2>Use a fictional or test invoice only</h2>
      <p>{HOSTS[status.host ?? "modal"]}</p>
      <Checkbox checked={accepted} onChange={(event) => setAccepted(event.target.checked)}>
        This is a fictional or test invoice
      </Checkbox>
      <Button
        look="primary"
        disabled={!image || Boolean(problem) || !accepted}
        onClick={() => image && send(image)}
      >
        Read this invoice
      </Button>
    </Panel>
  );
}
