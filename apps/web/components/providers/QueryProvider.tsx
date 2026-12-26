"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { createQueryClient } from "../../lib/query/client";

import { usePreferences } from "../../lib/stores/preferences";
export function QueryProvider({ children }: { children: ReactNode }) {
  useEffect(() => usePreferences.getState().hydrate(), []);
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
