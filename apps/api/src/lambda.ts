import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { handle, type LambdaEvent } from "@hono/aws-lambda";
import { createApp } from "./app.ts";
import { dynamoStore } from "./dynamo.ts";
import { modalExtractor } from "./modal.ts";
import { zerogpuExtractor } from "./zerogpu.ts";

const setting = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const ssm = new SSMClient({});
async function secret(name: string): Promise<string> {
  const answer = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  if (!answer.Parameter?.Value) throw new Error(`${name} is empty`);
  return answer.Parameter.Value.trim();
}

/** The chosen model host, and its key. */
async function host() {
  const kind = setting("EXTRACTOR");
  if (kind === "zerogpu") {
    const token = await secret("/crossfoot/hf-token");
    return { extractor: zerogpuExtractor({ url: setting("SPACE_URL"), token }), key: token };
  }
  if (kind !== "modal") throw new Error(`Unknown EXTRACTOR: ${kind}`);
  const [tokenId, tokenSecret] = await Promise.all([
    secret("/crossfoot/modal-token-id"),
    secret("/crossfoot/modal-token-secret"),
  ]);
  return { extractor: modalExtractor({ tokenId, tokenSecret }), key: tokenSecret };
}
const { extractor, key } = await host();

export const handler = handle(
  createApp({
    extractor,
    store: dynamoStore(setting("TABLE_NAME")),
    // Hashes of IP addresses cannot be reversed without the key, so it doubles as the salt.
    salt: key,
    open: setting("UPLOADS_ENABLED") === "true",
    origins: setting("ALLOWED_ORIGINS").split(","),
    ipOf: (c) => {
      const { requestContext } = c.env.event as LambdaEvent;
      return "http" in requestContext ? requestContext.http.sourceIp : "unknown";
    },
  }),
);
