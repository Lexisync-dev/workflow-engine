"use client";
import { createContext, useContext } from "react";
import { type StoreApi, useStore } from "zustand";
import type { BuilderState } from "./builder-store";

export const BuilderStoreContext = createContext<StoreApi<BuilderState> | null>(
  null,
);

export function useBuilderStore<T>(selector: (state: BuilderState) => T) {
  const store = useContext(BuilderStoreContext);
  if (!store) throw new Error("Builder store requires a workspace.");
  return useStore(store, selector);
}
