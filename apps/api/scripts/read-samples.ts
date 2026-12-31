/**
 * Reads the sample invoices through a Hugging Face Space and saves the results for scoring.
 *
 *   SPACE_URL=https://owner-name.hf.space HF_TOKEN=... node apps/api/scripts/read-samples.ts eval/runs/<file>.json [name ...]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { zerogpuExtractor } from "../src/zerogpu.ts";

const [out, ...only] = process.argv.slice(2);
const url = process.env.SPACE_URL;
if (!out || !url) throw new Error("Give SPACE_URL and a file to save to");

const images = new URL("../../../eval/images/", import.meta.url);
const host = zerogpuExtractor({ url, token: process.env.HF_TOKEN });
const run = existsSync(out)
  ? JSON.parse(readFileSync(out, "utf-8"))
  : {
      model: host.model,
      host: "Hugging Face ZeroGPU",
      started: new Date().toISOString(),
      reads: { [host.prompt]: {} },
    };
const reads = run.reads[host.prompt];

for (const file of readdirSync(images).sort()) {
  const name = file.replace(".png", "");
  if (reads[name] || (only.length > 0 && !only.includes(name))) continue;
  const started = performance.now();
  const id = await host.start(readFileSync(new URL(file, images)));
  let result = await host.poll(id);
  while (result.status === "waiting" && performance.now() - started < 120_000) {
    await new Promise((done) => setTimeout(done, 1000));
    result = await host.poll(id);
  }
  const waited = Number(((performance.now() - started) / 1000).toFixed(1));
  if (result.status !== "done") {
    console.log(name, result.status === "failed" ? result.reason : "timed out", waited);
    process.exit(1);
  }
  reads[name] = {
    data: result.data,
    error: null,
    seconds: result.seconds,
    round_trip_seconds: waited,
  };
  console.log(name, "ok", result.seconds, waited);
  // Saved after every page so that a later failure does not waste GPU time.
  writeFileSync(out, `${JSON.stringify(run, null, 2)}\n`);
}
