import { createLogger } from "@workflow/logger";
import { Queue } from "bullmq";
import { redisConnection } from "./config";
import { queueName, type RunJob } from "./job";

export function createProducer(name = queueName) {
  const queue = new Queue<RunJob>(name, {
    connection: {
      ...redisConnection(),
      // BullMQ waits for initial readiness before sending commands. A request
      // retry limit alone cannot bound reconnects during that wait.
      retryStrategy: () => null,
      maxRetriesPerRequest: 1,
      commandTimeout: 5000,
      connectTimeout: 5000,
    },
  });
  queue.on("error", () =>
    createLogger("queue").error("queue.connection_error"),
  );
  return queue;
}
