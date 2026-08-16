/**
 * @file WebVSP JSON IPC evaluation module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { WEBVSP_APP } from './win-app.js';

export type WebVspEvaluationResult = {
  id: string;
  ok: boolean;
  value?: unknown;
  error?: string;
};

/**
 * Class for evaluating JSON IPC requests against the live application graph.
 */
export class WEBVSP_JSON_IPC {

  readonly app: WEBVSP_APP;
  enabled = false;
  port: number | null = null;
  ready: Promise<WEBVSP_JSON_IPC> | null = null;
  remove_listener: (() => void) | null = null;

  /**
   * Initializes the evaluation endpoint with the renderer app context.
   * @param app Renderer application context.
   */
  constructor(app: WEBVSP_APP) {
    this.app = app;
  }

  /**
   * Registers evaluation routing and resolves JSON IPC connection information.
   */
  init() {
    if(!this.ready) {
      const bridge = this.app.bridge?.jsonIpc;
      if(!bridge) {
        this.ready = Promise.resolve(this);
        return this.ready;
      }
      this.remove_listener = bridge.onEvaluate((request) => {
        void this.evaluate(request.code, request.id).then((result) => bridge.respond(result));
      });
      this.ready = bridge.getInfo().then((info) => {
        this.enabled = info.enabled;
        this.port = info.port;
        return this;
      });
    }
    return this.ready;
  }

  /**
   * Evaluates code with app bound to the live renderer application.
   * @param code JavaScript source to evaluate.
   * @param id Optional request identifier.
   * @returns JSON-safe evaluation result.
   */
  async evaluate(code: string, id = 'direct'): Promise<WebVspEvaluationResult> {
    const app = this.app;
    try {
      const value = await eval(code);
      return { id, ok: true, value: this.normalize(value, new WeakSet<object>(), 0) };
    } catch(error) {
      return {
        id,
        ok: false,
        error: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      };
    }
  }

  /**
   * Converts evaluation values into bounded JSON-safe data.
   * @param value Value returned by evaluation.
   * @param seen Objects already visited during normalization.
   * @param depth Current object depth.
   * @returns JSON-safe value.
   */
  private normalize(value: unknown, seen: WeakSet<object>, depth: number): unknown {
    if(value === undefined) {
      return { type: 'undefined' };
    }
    if(value === null || typeof value === 'string' || typeof value === 'boolean') {
      return value;
    }
    if(typeof value === 'number') {
      return Number.isFinite(value) ? value : String(value);
    }
    if(typeof value === 'bigint') {
      return value.toString();
    }
    if(typeof value === 'function') {
      return `[Function ${value.name || 'anonymous'}]`;
    }
    if(typeof value !== 'object') {
      return String(value);
    }
    if(depth >= 8) {
      return '[Maximum depth]';
    }
    if(seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);
    if(value instanceof Error) {
      return { name: value.name, message: value.message, stack: value.stack ?? null };
    }
    if(value instanceof Date) {
      return value.toISOString();
    }
    if(value instanceof Map) {
      return Array.from(value.entries())
        .slice(0, 200)
        .map(([key, entry]) => [this.normalize(key, seen, depth + 1), this.normalize(entry, seen, depth + 1)]);
    }
    if(value instanceof Set) {
      return Array.from(value.values())
        .slice(0, 200)
        .map((entry) => this.normalize(entry, seen, depth + 1));
    }
    if(ArrayBuffer.isView(value)) {
      return Array.from(value as unknown as ArrayLike<number>).slice(0, 200);
    }
    if(value instanceof ArrayBuffer) {
      return Array.from(new Uint8Array(value)).slice(0, 200);
    }
    if(Array.isArray(value)) {
      return value.slice(0, 200).map((entry) => this.normalize(entry, seen, depth + 1));
    }
    const normalized: Record<string, unknown> = {};
    Object.keys(value)
      .slice(0, 200)
      .forEach((key) => {
        try {
          normalized[key] = this.normalize((value as Record<string, unknown>)[key], seen, depth + 1);
        } catch(error) {
          normalized[key] = `[Unreadable: ${String(error)}]`;
        }
      });
    return normalized;
  }
}
