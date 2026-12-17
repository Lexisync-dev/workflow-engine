function positiveInteger(name: string, raw: string, max: number) {
  if (!/^[1-9]\d*$/.test(raw) || Number(raw) > max)
    throw new Error(`Invalid ${name}. Expected an integer from 1 to ${max}.`);
  return Number(raw);
}

export function workerConcurrency(raw = process.env.WORKER_CONCURRENCY ?? "4") {
  return positiveInteger("WORKER_CONCURRENCY", raw, 1024);
}

export function redisConnection() {
  return {
    host: process.env.REDIS_HOST ?? "127.0.0.1",
    port: positiveInteger(
      "REDIS_PORT",
      process.env.REDIS_PORT ?? "6379",
      65535,
    ),
    password: process.env.REDIS_PASSWORD || undefined,
  };
}
