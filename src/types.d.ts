// Ambient types for browser APIs that TypeScript's DOM library does not describe yet.
// Type-checking only: nothing here ships or runs.

/** Chrome built-in AI (Prompt API). https://developer.chrome.com/docs/ai/prompt-api */
declare const LanguageModel: {
  availability(): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options?: object): Promise<{ prompt(text: string): Promise<string>; destroy(): void }>;
};

interface Window {
  /** Older built-in AI namespace (window.ai). */
  ai?: Record<string, any>;
}

interface PerformanceResourceTiming {
  /** Chrome 116+: MIME type of the response when visible to the page. */
  readonly contentType: string;
  /** Chrome 109+: HTTP status of the response (0 when hidden cross-origin). */
  readonly responseStatus: number;
}
