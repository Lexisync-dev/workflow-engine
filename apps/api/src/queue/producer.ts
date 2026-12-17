import { Queue } from "bullmq";
import { redisConnection } from "./config";
import { queueName, type RunJob } from "./run-job";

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
  queue.on("error", () => console.error("Workflow queue connection error."));
  return queue;
}
