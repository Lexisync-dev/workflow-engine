import type { ApiError } from "@workflow/contracts";
export async function apiError(response: Response): Promise<ApiError> {
  if ([400, 401, 403, 404, 409, 413, 503].includes(response.status))
    return { error: String((await response.json()).message) };
  return unavailable;
}
export const unavailable: ApiError = {
  error:
    "Could not reach the playground API. Check the connection and reopen the workflow to verify its status.",
};
