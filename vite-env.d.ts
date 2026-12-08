/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend URL that returns dashboard insights (optional). */
  readonly VITE_INSIGHTS_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
