export type AttemptEvent = "succeed" | "fail" | "cancel";
export type RunEvent = "start" | "suspend" | "resume" | AttemptEvent;
