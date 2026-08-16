/**
 * @file WebVSP window type declarations
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export {};

import type { WEBVSP_APP } from '../win-app.js';

declare global {
  interface Window {
    app: WEBVSP_APP;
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
      jsonIpc?: {
        getInfo: () => Promise<{
          enabled: boolean;
          host: string;
          port: number | null;
          protocol: string;
        }>;
        onEvaluate: (callback: (request: { id: string; code: string }) => void) => () => void;
        respond: (result: unknown) => void;
      };
      test?: {
        enabled: boolean;
        complete: (result: unknown) => void;
      };
    };
  }
}
