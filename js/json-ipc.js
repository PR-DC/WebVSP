/**
 * @file WebVSP JSON IPC server module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';

/** @typedef {import('node:net').Server} Server */

/** @typedef {import('node:net').Socket} Socket */

/** @typedef {import('electron').BrowserWindow} BrowserWindow */

/**
 * @typedef {object} JsonIpcApp
 * @property {Electron.App} electron
 * @property {BrowserWindow | null} win
 */

/**
 * @typedef {object} JsonIpcMessage
 * @property {string} [destination]
 * @property {string} [action]
 * @property {unknown} [data]
 */

/**
 * @typedef {object} JsonIpcEvaluationRequest
 * @property {string} id
 * @property {string} code
 */

/**
 * @typedef {object} JsonIpcEvaluationResult
 * @property {string} id
 * @property {boolean} ok
 * @property {unknown} [value]
 * @property {string} [error]
 */

/**
 * @typedef {object} PendingEvaluation
 * @property {Socket} socket
 * @property {JsonIpcEvaluationRequest} request
 * @property {NodeJS.Timeout} timeout
 * @property {boolean} sent
 */

/**
 * Class for the always-on, authenticated JSON IPC server.
 */
export class WEBVSP_JSON_IPC_SERVER {

  /**
   * Owning application instance.
   * @type {JsonIpcApp}
   */
  app;

  /**
   * Per-process credential used to authorize local automation clients.
   */
  token = randomUUID();

  /**
   * Connected automation clients.
   */
  sockets = new Map();

  /**
   * Connected clients that completed authentication.
   */
  authenticated_sockets = new WeakSet();

  /**
   * Unprocessed message fragments keyed by client connection.
   */
  socket_buffers = new Map();

  /**
   * Requests waiting for results from the renderer.
   */
  pending_evaluations = new Map();

  /**
   * Loopback automation server, or null when stopped.
   * @type {Server | null}
   */
  server = null;

  /**
   * Active loopback server port, or null before listening.
   * @type {number | null}
   */
  port = null;

  /**
   * Shared initialization promise, or null before startup.
   * @type {Promise<number> | null}
   */
  ready = null;

  /**
   * Whether the desktop renderer can receive requests.
   */
  renderer_ready = false;

  /**
   * Initializes JSON IPC state with the main application context.
   * @param {JsonIpcApp} app Main application context.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Starts the loopback server on the configured PR-DC port range.
   * @returns Listening TCP port.
   */
  start() {
    if(!this.ready) {
      this.ready = this.listen(4000);
    }
    return this.ready;
  }

  /**
   * Attempts ports sequentially until an unused port is available.
   * @param {number} port Candidate TCP port.
   * @returns {Promise<number>} Listening TCP port.
   */
  listen(port) {
    return new Promise((resolve, reject) => {
      const server = createServer((socket) => this.onConnection(socket));

      /**
       * @param {NodeJS.ErrnoException} error
       */
      const onError = (error) => {
        server.close();
        if((error.code === 'EADDRINUSE' || error.code === 'EACCES') && port < 4999) {
          resolve(this.listen(port + 1));
          return;
        }
        reject(error);
      };
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onError);
        server.on('error', (error) => console.error('WebVSP JSON IPC server error', error));
        this.server = server;
        this.port = port;
        console.log(`WEBVSP_JSON_IPC ${JSON.stringify(this.getInfo(true))}`);
        resolve(port);
      });
    });
  }

  /**
   * Registers handlers for one JSON IPC client socket.
   * @param {Socket} socket Connected TCP socket.
   * @returns {void}
   */
  onConnection(socket) {
    this.socket_buffers.set(socket, '');
    socket.setEncoding('utf8');
    socket.on('data', (data) => this.onData(socket, data));
    socket.on('close', () => this.onSocketClosed(socket));
    socket.on('error', () => this.onSocketClosed(socket));
  }

  /**
   * Parses complete newline-delimited messages from a socket buffer.
   * @param {Socket} socket Source TCP socket.
   * @param {string | Buffer} data Incoming UTF-8 data.
   * @returns {void}
   */
  onData(socket, data) {
    const buffered = `${this.socket_buffers.get(socket) ?? ''}${data.toString()}`;
    const messages = buffered.split('\n');
    this.socket_buffers.set(socket, messages.pop() ?? '');
    messages.forEach((serialized) => {
      if(!serialized.trim()) {
        return;
      }
      try {
        this.parseMessage(socket, JSON.parse(serialized));
      } catch(error) {
        this.write(socket, 'error', { error: `Invalid JSON IPC message: ${String(error)}` });
      }
    });
  }

  /**
   * Routes authenticated registration and live-app evaluation messages.
   * @param {Socket} socket Source TCP socket.
   * @param {JsonIpcMessage} message Parsed JSON IPC message.
   * @returns {void}
   */
  parseMessage(socket, message) {
    if(message.destination === 'ServerIPC' && message.action === 'register') {
      this.registerSocket(socket, message.data);
      return;
    }
    if(!this.authenticated_sockets.has(socket)) {
      this.write(socket, 'error', { error: 'JSON IPC client is not authenticated.' });
      return;
    }
    if(message.destination !== 'MainWindow' || message.action !== 'eval') {
      this.write(socket, 'error', { error: 'Unsupported JSON IPC action.' });
      return;
    }
    this.queueEvaluation(socket, message.data);
  }

  /**
   * Authenticates and registers a named JSON IPC socket.
   * @param {Socket} socket Source TCP socket.
   * @param {unknown} data Registration payload containing name and token.
   * @returns {void}
   */
  registerSocket(socket, data) {
    const registration = data;
    const destination = String(registration?.name ?? '').trim();
    const token = String(registration?.token ?? '');
    if(!destination || token !== this.token) {
      this.write(socket, 'register-error', { error: 'Invalid JSON IPC credentials.' });
      socket.end();
      return;
    }
    this.authenticated_sockets.add(socket);
    this.sockets.set(destination, socket);
    this.write(socket, 'register-ack', this.app.electron.getName());
  }

  /**
   * Validates and queues one renderer evaluation request.
   * @param {Socket} socket Requesting TCP socket.
   * @param {unknown} data Evaluation payload or source string.
   * @returns {void}
   */
  queueEvaluation(socket, data) {
    const request = data;
    const code = typeof request === 'string' ? request : String(request?.code ?? '');
    const id = typeof request === 'object' && request && request.id ? String(request.id) : randomUUID();
    if(!code.trim()) {
      this.write(socket, 'eval-result', { id, ok: false, error: 'Evaluation code is required.' });
      return;
    }
    const timeout = setTimeout(() => {
      this.pending_evaluations.delete(id);
      this.write(socket, 'eval-result', { id, ok: false, error: 'Evaluation timed out.' });
    }, 30000);
    this.pending_evaluations.set(id, {
      socket,
      request: { id, code },
      timeout,
      sent: false
    });
    this.flushEvaluations();
  }

  /**
   * Marks the renderer as able to receive evaluation messages.
   * @param {boolean} ready Whether the renderer has completed loading.
   * @returns {void}
   */
  setRendererReady(ready) {
    this.renderer_ready = ready;
    if(!ready) {
      this.pending_evaluations.forEach((pending) => {
        pending.sent = false;
      });
      return;
    }
    this.flushEvaluations();
  }

  /**
   * Sends unsent evaluations to the live renderer application.
   * @returns {void}
   */
  flushEvaluations() {
    if(!this.renderer_ready || !this.app.win || this.app.win.isDestroyed()) {
      return;
    }
    this.pending_evaluations.forEach((pending) => {
      if(!pending.sent) {
        pending.sent = true;
        this.app.win?.webContents.send('json-ipc:evaluate', pending.request);
      }
    });
  }

  /**
   * Returns one renderer evaluation result to its requesting socket.
   * @param {JsonIpcEvaluationResult} result Correlated renderer result.
   * @returns {void}
   */
  completeEvaluation(result) {
    const pending = this.pending_evaluations.get(result.id);
    if(!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pending_evaluations.delete(result.id);
    this.write(pending.socket, 'eval-result', result);
  }

  /**
   * Checks whether a named JSON IPC client is connected.
   * @param {string} destination Registered client name.
   * @returns True when the client socket is connected.
   */
  isConnected(destination) {
    const socket = this.sockets.get(destination);
    return !!socket && !socket.destroyed;
  }

  /**
   * Sends an action to a registered JSON IPC client.
   * @param {string} destination Registered client name.
   * @param {string} action Message action.
   * @param {unknown} [data] Message payload.
   * @returns True when the message was sent.
   */
  send(destination, action, data) {
    const socket = this.sockets.get(destination);
    if(!socket || socket.destroyed) {
      return false;
    }
    this.write(socket, action, data);
    return true;
  }

  /**
   * Returns public connection information and optionally its capability token.
   * @param includeToken Whether the result should include the secret token.
   * @returns {object}
   */
  getInfo(includeToken = false) {
    return {
      enabled: true,
      host: '127.0.0.1',
      port: this.port,
      protocol: 'webvsp-json-ipc',
      ...(includeToken ? { token: this.token } : {})
    };
  }

  /**
   * Writes one newline-delimited JSON message.
   * @param {Socket} socket Destination socket.
   * @param {string} action Message action.
   * @param {unknown} [data] Message payload.
   * @returns {void}
   */
  write(socket, action, data) {
    if(!socket.destroyed) {
      socket.write(`${JSON.stringify({ action, data })}\n`);
    }
  }

  /**
   * Removes socket registrations and pending requests after disconnect.
   * @param {Socket} socket Closed TCP socket.
   * @returns {void}
   */
  onSocketClosed(socket) {
    this.socket_buffers.delete(socket);
    this.sockets.forEach((registeredSocket, destination) => {
      if(registeredSocket === socket) {
        this.sockets.delete(destination);
      }
    });
    this.pending_evaluations.forEach((pending, id) => {
      if(pending.socket === socket) {
        clearTimeout(pending.timeout);
        this.pending_evaluations.delete(id);
      }
    });
  }

  /**
   * Closes all sockets and stops the JSON IPC server.
   * @returns {void}
   */
  close() {
    this.pending_evaluations.forEach((pending) => clearTimeout(pending.timeout));
    this.pending_evaluations.clear();
    this.sockets.forEach((socket) => socket.destroy());
    this.sockets.clear();
    this.socket_buffers.clear();
    this.server?.close();
    this.server = null;
    this.port = null;
    this.ready = null;
    this.renderer_ready = false;
  }
}
