"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";

type PageMemory = Map<string, unknown>;
const Memory = createContext<PageMemory | null>(null);

// AdminGate remounts this boundary on every identity or scope change.
export function DashboardSession({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 10 * 60_000, networkMode: "always" },
        },
      }),
  );
  const [memory] = useState<PageMemory>(() => new Map());
  return (
    <QueryClientProvider client={client}>
      <Memory.Provider value={memory}>{children}</Memory.Provider>
    </QueryClientProvider>
  );
}

export function usePageMemory() {
  return useContext(Memory);
}

// Keep view preferences in memory only. Never store form drafts or contact details.
export function usePageState<T>(key: string, initial: T) {
  const memory = usePageMemory();
  const [value, setValue] = useState<T>(() =>
    memory?.has(key) ? (memory.get(key) as T) : initial,
  );
  useLayoutEffect(() => {
    memory?.set(key, value);
  }, [memory, key, value]);
  return [value, setValue] as const;
}

export function useRememberFilters(pathname: string, search: string) {
  const memory = usePageMemory();
  useLayoutEffect(() => {
    memory?.set("url:" + pathname, search ? pathname + "?" + search : pathname);
  }, [memory, pathname, search]);
}
