import { findProblem, type ImageProblem } from "./quality.ts";

const LONGEST_SIDE = 2000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface PreparedImage {
  blob: Blob;
  url: string;
  problem: ImageProblem | null;
  /** More than 1 only for a PDF. Only the first page is used. */
  pages: number;
}

export type FileError = "file_too_large" | "file_type" | "file_unreadable";

export class UnusableFile extends Error {
  reason: FileError;
  constructor(reason: FileError) {
    super(reason);
    this.reason = reason;
  }
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new UnusableFile("file_unreadable");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

async function drawPdf(file: File) {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const loading = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await loading.promise;
    const page = await pdf.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: LONGEST_SIDE / Math.max(width, height) });
    const { canvas, context } = newCanvas(viewport.width, viewport.height);
    await page.render({ canvas, viewport }).promise;
    return { canvas, context, pages: pdf.numPages };
  } finally {
    await loading.destroy();
  }
}

async function drawPhoto(file: File) {
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, LONGEST_SIDE / Math.max(photo.width, photo.height));
  const { canvas, context } = newCanvas(photo.width * scale, photo.height * scale);
  context.imageSmoothingQuality = "high";
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return { canvas, context, pages: 1 };
}

/** Turns a photo or a PDF's first page into a JPEG and checks that it can be read. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (file.size > MAX_FILE_BYTES) throw new UnusableFile("file_too_large");
  const isPdf = file.type === "application/pdf";
  if (!isPdf && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new UnusableFile("file_type");
  }
  let drawn: Awaited<ReturnType<typeof drawPdf>>;
  try {
    drawn = await (isPdf ? drawPdf(file) : drawPhoto(file));
  } catch {
    throw new UnusableFile("file_unreadable");
  }
  const { canvas, context, pages } = drawn;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const grey = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < grey.length; i++) {
    const [r = 0, g = 0, b = 0] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    grey[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!blob) throw new UnusableFile("file_unreadable");
  const problem = findProblem(grey, canvas.width, canvas.height);
  return { blob, url: URL.createObjectURL(blob), problem, pages };
}
