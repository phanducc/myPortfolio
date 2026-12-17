interface CacheStorage {
  readonly default?: Cache;
}

interface PDCloudUser {
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface PDCloudBatchItem {
  id: string;
  data: Record<string, unknown>;
}

interface PDCloudApi {
  ready?: Promise<void>;
  signIn?: () => Promise<unknown>;
  signOut?: () => Promise<void>;
  onUser?: (cb: (user: PDCloudUser | null) => void) => () => void;
  watch?: (
    col: string,
    cb: (rows: Array<Record<string, unknown>>, fromCache?: boolean) => void,
    onError?: (err: unknown) => void,
  ) => () => void;
  put?: (col: string, id: string, data: Record<string, unknown>) => Promise<void>;
  remove?: (col: string, id: string) => Promise<void>;
  moveDoc?: (col: string, oldId: string, newId: string, data: Record<string, unknown>) => Promise<void>;
  putMany?: (col: string, items: PDCloudBatchItem[]) => Promise<void>;
  replaceAll?: (col: string, items: PDCloudBatchItem[], oldIds?: string[]) => Promise<void>;
}

interface ChartInstance {
  destroy: () => void;
  resize?: () => void;
}

interface Window {
  Chart?: new (
    target: HTMLCanvasElement | CanvasRenderingContext2D,
    config: Record<string, unknown>,
  ) => ChartInstance;
  PDCloud?: PDCloudApi;
  axe?: {
    run: (
      options?: Record<string, unknown>,
    ) => Promise<{ violations: Array<{ id: string; nodes: unknown[] }> }>;
  };
  webkitAudioContext?: typeof AudioContext;
  __cspErrors?: string[];
  __avCsp?: string[];
}

declare module 'html-minifier-terser' {
  export function minify(value: string, options?: Record<string, unknown>): Promise<string>;
}
