/**
 * @file WebVSP JSON IPC evaluation module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * @typedef {object} WebVspEvaluationResult
 * @property {string} id
 * @property {boolean} ok
 * @property {unknown} [value]
 * @property {string} [error]
 */

/**
 * Class for evaluating JSON IPC requests against the live application graph.
 */
export class WEBVSP_JSON_IPC {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Whether the host is accepting JSON IPC requests.
   */
  enabled = false;

  /**
   * Active loopback server port, or null before listening.
   * @type {number | null}
   */
  port = null;

  /**
   * Shared initialization promise, or null before startup.
   * @type {Promise<WEBVSP_JSON_IPC> | null}
   */
  ready = null;

  /**
   * Unsubscribes the renderer from host evaluation requests.
   * @type {(() => void) | null}
   */
  remove_listener = null;

  /**
   * Initializes the evaluation endpoint with the renderer app context.
   * @param {WEBVSP_APP} app Renderer application context.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Registers evaluation routing and resolves JSON IPC connection information.
   * @returns {Promise<WEBVSP_JSON_IPC> | null}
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
   * @param {string} code JavaScript source to evaluate.
   * @param id Optional request identifier.
   * @returns {Promise<WebVspEvaluationResult>} JSON-safe evaluation result.
   */
  async evaluate(code, id = 'direct') {
    const app = this.app;
    try {
      const value = await eval(code);
      return { id, ok: true, value: this.normalize(value, new WeakSet(), 0) };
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
   * @param {unknown} value Value returned by evaluation.
   * @param {WeakSet<object>} seen Objects already visited during normalization.
   * @param {number} depth Current object depth.
   * @returns {unknown} JSON-safe value.
   */
  normalize(value, seen, depth) {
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
      return Array.from(value).slice(0, 200);
    }
    if(value instanceof ArrayBuffer) {
      return Array.from(new Uint8Array(value)).slice(0, 200);
    }
    if(Array.isArray(value)) {
      return value.slice(0, 200).map((entry) => this.normalize(entry, seen, depth + 1));
    }

    /**
     * @type {Record<string, unknown>}
     */
    const normalized = {};
    Object.keys(value)
      .slice(0, 200)
      .forEach((key) => {
        try {
          normalized[key] = this.normalize((value)[key], seen, depth + 1);
        } catch(error) {
          normalized[key] = `[Unreadable: ${String(error)}]`;
        }
      });
    return normalized;
  }
}
