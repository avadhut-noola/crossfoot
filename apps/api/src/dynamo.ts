import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Counter, Job, Store } from "./store.ts";

const errorName = (error: unknown) => (error instanceof Error ? error.name : "");

/** One table with key `id`. DynamoDB deletes records after `expires_at`. */
export function dynamoStore(table: string, client = new DynamoDBClient({})): Store {
  const db = DynamoDBDocumentClient.from(client);
  const read = async <T>(id: string) =>
    (await db.send(new GetCommand({ TableName: table, Key: { id }, ConsistentRead: true }))).Item as
      | T
      | undefined;

  return {
    counters: (ids) => Promise.all(ids.map((id) => read<Counter>(id))),
    async commit(changes) {
      try {
        await db.send(
          new TransactWriteCommand({
            TransactItems: changes.map(({ id, seen, next }) => ({
              Put: {
                TableName: table,
                Item: { id, ...next },
                ...(seen
                  ? {
                      ConditionExpression: "used = :used AND expires_at = :expires",
                      ExpressionAttributeValues: {
                        ":used": seen.used,
                        ":expires": seen.expires_at,
                      },
                    }
                  : { ConditionExpression: "attribute_not_exists(id)" }),
              },
            })),
          }),
        );
        return true;
      } catch (error) {
        if (errorName(error) === "TransactionCanceledException") return false;
        throw error;
      }
    },
    async saveJob(id, job, expiresAt) {
      const Item = { id: `job#${id}`, ...job, expires_at: expiresAt };
      await db.send(new PutCommand({ TableName: table, Item }));
    },
    job: (id) => read<Job>(`job#${id}`),
    async finishJob(id) {
      try {
        await db.send(
          new UpdateCommand({
            TableName: table,
            Key: { id: `job#${id}` },
            UpdateExpression: "SET finished = :yes",
            ConditionExpression: "finished = :no",
            ExpressionAttributeValues: { ":yes": true, ":no": false },
          }),
        );
        return true;
      } catch (error) {
        if (errorName(error) === "ConditionalCheckFailedException") return false;
        throw error;
      }
    },
  };
}
