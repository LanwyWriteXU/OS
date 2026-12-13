/**
 * Interfaces shared between the language runtime and the kernel, so that
 * builtins never need to import the kernel implementation directly.
 */
import type { Vfs } from '../core/fs';
import type { SettingsStore } from '../core/settings';

export interface WindowInfo {
  id: number;
  appId: string;
  title: string;
  icon: string;
  minimized: boolean;
  /** Mid-flight into the dock: the window is still drawn, but its thumbnail
   *  slot already exists, which is what the flight animation aims at. */
  minimizing: boolean;
  active: boolean;
  maximized: boolean;
}

export interface AppInfo {
  id: string;
  name: string;
  icon: string;
}

export interface MenuItem {
  label?: string;
  icon?: string;
  danger?: boolean;
  sep?: boolean;
  kbd?: string;
}

export interface WindowHandle {
  id: number;
  setTitle(title: string): void;
  close(): void;
  minimize(): void;
  maximize(): void;
  restore(): void;
  toggleMax(): void;
  setSize(w: number, h: number): void;
  move(x: number, y: number): void;
  center(): void;
  toggleFullscreen(): void;
  isFullscreen(): boolean;
  isMaximized(): boolean;
  /** Current client size in CSS pixels — read it on refresh to adapt layout. */
  size(): { width: number; height: number };
}

export interface UiBridge {
  alert(message: string, title?: string): void;
  confirm(message: string, onOk: any, title?: string): void;
  prompt(title: string, value: string, onOk: any): void;
  toast(message: string, icon?: string): void;
  menu(items: any[], onPick: any, x?: number, y?: number, keep?: boolean): void;
  /**
   * Opens the OS image picker (the desktop's own file browser, not the browser
   * file dialog); `onPick` receives a data URL or ''.
   */
  chooseImage(onPick: (dataUrl: string) => void): void;
}

export interface ScriptResult {
  ok: boolean;
  output: string;
  error: string;
  /**
   * Time spent in the front end (source → AST), in milliseconds. Reported
   * separately because it is the one cost that changes by an order of magnitude
   * when the backend switches, and the IDE shows it next to the run output.
   */
  parseMs?: number;
  /** Backend that produced the AST: "ts" or "osl". */
  frontEnd?: string;
}

export interface KernelApi {
  open(appId: string, args?: Record<string, any> | Map<string, any>): void;
  windows(): WindowInfo[];
  focusWindow(id: number): void;
  minimizeWindow(id: number): void;
  closeWindow(id: number): void;
  apps(): AppInfo[];
  /**
   * Menus an app declares for the macOS-style menu bar. Apps opt in with
   * `fn menus():` in their own OSL; the returned map is keyed by slot
   * ("file" / "view" / "window" / "help") and holds {label, id, checked,
   * enabled} entries. Null when the app declares nothing.
   */
  appMenus(appId: string): Map<string, any> | null;
  /** Runs `fn menuAction(id)` in that app. False when nothing handled it. */
  runAppMenu(appId: string, actionId: string): boolean;
  notify(title: string, body: string, icon?: string): void;
  recent(): Array<{ name: string; path: string }>;
  touchRecent(path: string): void;
  openPath(path: string): void;
  uptime(): number;
  version(): string;
  build(): string;
  shippedFile(path: string): string;
  systemFileState(path: string): string;
  restoreSystemFile(path: string): boolean;
  /** Identity from /usr/share/os/brand.osl. */
  brand(): { NAME: string; QUALIFIER: string; FULL_NAME: string; VERSION: string; CODENAME: string };
  notifications(): Array<{ id: number; title: string; body: string; icon: string }>;
  notificationHistory(): Array<{ id: number; title: string; body: string; icon: string; at: number }>;
  deleteNotification(id: number): void;
  clearNotificationHistory(): void;
  dismissNotification(id: number): void;
  minimizeAll(): void;
  lock(): void;
  power(mode: string): void;
  factoryReset(): void;
  /**
   * Runs OSL source in an isolated interpreter and captures its output.
   *
   * `backend` overrides the parse backend for this one run ("ts" or "osl"), so
   * the IDE can measure the self-hosted parser without switching the whole
   * session over to it.
   */
  runScript(source: string, path?: string, backend?: string): ScriptResult;
  /** Parse backend for newly created interpreters: "ts" or "osl". */
  frontEnd(): string;
  /**
   * Switches the parse backend. Returns the one actually in effect, so a caller
   * asking for "osl" learns immediately if it could not be built.
   */
  setFrontEnd(kind: string): string;
  /** Execution backend for newly created interpreters: "interp" or "compile". */
  backend(): string;
  /** Switches the execution backend; returns the one actually in effect. */
  setBackend(kind: string): string;
  /** System log ring buffer. */
  log(level: string, message: string): void;
  logs(limit?: number): LogEntry[];
  clearLogs(): void;
  /** Re-reads the VFS language catalogues. */
  reloadI18n(): boolean;
  /** Re-reads /etc/apps.json. */
  reloadApps(): boolean;
  /** Real battery state from the Battery Status API (percent 0–100). */
  battery(): { supported: boolean; level: number; charging: boolean; chargingTime: number; dischargingTime: number };
  storage(): { supported: boolean; usage: number; quota: number };
  network(): boolean;
  volume(): number;
  setVolume(level: number): void;
  toggleMute(): boolean;
}

export interface LogEntry {
  id: number;
  time: number;
  level: string;
  message: string;
}

export interface Host {
  vfs: Vfs;
  settings: SettingsStore;
  kernel: KernelApi;
  window: WindowHandle;
  appId: string;
  args: Map<string, any>;
  ui: UiBridge;
  refresh(): void;
  every(ms: number, fn: any): void;
  print(text: string): void;
  cwd(): string;
}
