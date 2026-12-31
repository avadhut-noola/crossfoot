import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { handle, type LambdaEvent } from "@hono/aws-lambda";
import { createApp } from "./app.ts";
import { dynamoStore } from "./dynamo.ts";
import { modalExtractor } from "./modal.ts";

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

const [tokenId, tokenSecret] = await Promise.all([
  secret("/crossfoot/modal-token-id"),
  secret("/crossfoot/modal-token-secret"),
]);

export const handler = handle(
  createApp({
    extractor: modalExtractor({ tokenId, tokenSecret }),
    store: dynamoStore(setting("TABLE_NAME")),
    // Hashes of IP addresses cannot be reversed without the key, so it doubles as the salt.
    salt: tokenSecret,
    open: setting("UPLOADS_ENABLED") === "true",
    origins: setting("ALLOWED_ORIGINS").split(","),
    ipOf: (c) => {
      const { requestContext } = c.env.event as LambdaEvent;
      return "http" in requestContext ? requestContext.http.sourceIp : "unknown";
    },
  }),
);
