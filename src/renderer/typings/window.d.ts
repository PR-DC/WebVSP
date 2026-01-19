export {};

declare global {
  interface Window {
    webvsp?: {
      electronVersion: string;
      nodeVersion: string;
      windowControls?: {
        minimize: () => void;
        maximize: () => void;
        close: () => void;
      };
      file?: {
        saveWvsp: (data: string) => Promise<{ canceled: boolean; path?: string; error?: string }>;
        loadWvsp: () => Promise<{ canceled: boolean; data?: string; path?: string; error?: string }>;
        exportStl: (data: ArrayBuffer) => Promise<{ canceled: boolean; path?: string; error?: string }>;
        exportGlb: (data: ArrayBuffer) => Promise<{ canceled: boolean; path?: string; error?: string }>;
      };
      getAppInfo?: () => Promise<{ name: string; version: string }>;
      openExternal?: (url: string) => Promise<void>;
    };
  }
}


