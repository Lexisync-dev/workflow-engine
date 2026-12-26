"use server";

import type {
  Delivery,
  ErrorTriggerStatus,
  HttpTarget,
  ScheduleAction,
  ScheduleStatus,
  TriggerAction,
  WebhookAction,
  WebhookStatus,
} from "@workflow/contracts";
import { request } from "./client";

import { id } from "./id";
export async function listHttpTargets() {
  return request<{ targets: HttpTarget[] }>("http-targets");
}

export async function webhookStatus(workflowId: string) {
  return request<WebhookStatus>(`workflows/${id(workflowId)}/webhook`);
}
export async function changeWebhook(workflowId: string, body: WebhookAction) {
  return request<WebhookStatus>(
    `workflows/${id(workflowId)}/webhook`,
    "POST",
    body,
  );
}

export async function scheduleStatus(workflowId: string) {
  return request<ScheduleStatus>(`workflows/${id(workflowId)}/schedule`);
}
export async function changeSchedule(workflowId: string, body: ScheduleAction) {
  return request<ScheduleStatus>(
    `workflows/${id(workflowId)}/schedule`,
    "POST",
    body,
  );
}

export async function errorTriggerStatus(workflowId: string) {
  return request<ErrorTriggerStatus>(
    `workflows/${id(workflowId)}/error-trigger`,
  );
}
export async function changeErrorTrigger(
  workflowId: string,
  body: TriggerAction,
) {
  return request<ErrorTriggerStatus>(
    `workflows/${id(workflowId)}/error-trigger`,
    "POST",
    body,
  );
}

export async function deliveries(workflow: string) {
  return request<Delivery[]>(`workflows/${id(workflow)}/deliveries`);
}
