/**
 * @file WebVSP JSON IPC server module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { randomUUID } from 'node:crypto';
import { createServer, type Server, type Socket } from 'node:net';
import type { BrowserWindow } from 'electron';

type JsonIpcApp = {
  electron: Electron.App;
  win: BrowserWindow | null;
};

type JsonIpcMessage = {
  destination?: string;
  action?: string;
  data?: unknown;
};

type JsonIpcEvaluationRequest = {
  id: string;
  code: string;
};

export type JsonIpcEvaluationResult = {
  id: string;
  ok: boolean;
  value?: unknown;
  error?: string;
};

type PendingEvaluation = {
  socket: Socket;
  request: JsonIpcEvaluationRequest;
  timeout: NodeJS.Timeout;
  sent: boolean;
};

/**
 * Class for always-on, authenticated JSON IPC compatible with FlightControl framing.
 */
export class PRDC_JSON_IPC {

  readonly app: JsonIpcApp;
  readonly token = randomUUID();
  readonly sockets = new Map<string, Socket>();
  readonly authenticated_sockets = new WeakSet<Socket>();
  readonly socket_buffers = new Map<Socket, string>();
  readonly pending_evaluations = new Map<string, PendingEvaluation>();
  server: Server | null = null;
  port: number | null = null;
  ready: Promise<number> | null = null;
  renderer_ready = false;

  /**
   * Initializes JSON IPC state with the main application context.
   * @param app Main application context.
   */
  constructor(app: JsonIpcApp) {
    this.app = app;
  }

  /**
   * Starts the loopback server on the FlightControl port range.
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
   * @param port Candidate TCP port.
   * @returns Listening TCP port.
   */
  private listen(port: number): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      const server = createServer((socket) => this.onConnection(socket));
      const onError = (error: NodeJS.ErrnoException) => {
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
   * @param socket Connected TCP socket.
   */
  private onConnection(socket: Socket) {
    this.socket_buffers.set(socket, '');
    socket.setEncoding('utf8');
    socket.on('data', (data) => this.onData(socket, data));
    socket.on('close', () => this.onSocketClosed(socket));
    socket.on('error', () => this.onSocketClosed(socket));
  }

  /**
   * Parses complete newline-delimited messages from a socket buffer.
   * @param socket Source TCP socket.
   * @param data Incoming UTF-8 data.
   */
  private onData(socket: Socket, data: string | Buffer) {
    const buffered = `${this.socket_buffers.get(socket) ?? ''}${data.toString()}`;
    const messages = buffered.split('\n');
    this.socket_buffers.set(socket, messages.pop() ?? '');
    messages.forEach((serialized) => {
      if(!serialized.trim()) {
        return;
      }
      try {
        this.parseMessage(socket, JSON.parse(serialized) as JsonIpcMessage);
      } catch(error) {
        this.write(socket, 'error', { error: `Invalid JSON IPC message: ${String(error)}` });
      }
    });
  }

  /**
   * Routes authenticated registration and live-app evaluation messages.
   * @param socket Source TCP socket.
   * @param message Parsed JSON IPC message.
   */
  private parseMessage(socket: Socket, message: JsonIpcMessage) {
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
   * @param socket Source TCP socket.
   * @param data Registration payload containing name and token.
   */
  private registerSocket(socket: Socket, data: unknown) {
    const registration = data as { name?: unknown; token?: unknown } | null;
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
   * @param socket Requesting TCP socket.
   * @param data Evaluation payload or source string.
   */
  private queueEvaluation(socket: Socket, data: unknown) {
    const request = data as { id?: unknown; code?: unknown } | string | undefined;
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
   * @param ready Whether the renderer has completed loading.
   */
  setRendererReady(ready: boolean) {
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
   * @param result Correlated renderer result.
   */
  completeEvaluation(result: JsonIpcEvaluationResult) {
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
   * @param destination Registered client name.
   * @returns True when the client socket is connected.
   */
  isConnected(destination: string) {
    const socket = this.sockets.get(destination);
    return !!socket && !socket.destroyed;
  }

  /**
   * Sends an action to a registered JSON IPC client.
   * @param destination Registered client name.
   * @param action Message action.
   * @param data Message payload.
   * @returns True when the message was sent.
   */
  send(destination: string, action: string, data?: unknown) {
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
   */
  getInfo(includeToken = false) {
    return {
      enabled: true,
      host: '127.0.0.1',
      port: this.port,
      protocol: 'prdc-json-ipc',
      ...(includeToken ? { token: this.token } : {})
    };
  }

  /**
   * Writes one newline-delimited JSON message.
   * @param socket Destination socket.
   * @param action Message action.
   * @param data Message payload.
   */
  private write(socket: Socket, action: string, data?: unknown) {
    if(!socket.destroyed) {
      socket.write(`${JSON.stringify({ action, data })}\n`);
    }
  }

  /**
   * Removes socket registrations and pending requests after disconnect.
   * @param socket Closed TCP socket.
   */
  private onSocketClosed(socket: Socket) {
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
