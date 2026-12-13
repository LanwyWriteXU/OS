/**
 * Cloud backup for the whole OS state: files plus the settings the browser holds.
 *
 * One row per device, addressed by a random backup key. The table itself is not
 * reachable from the client; only the two RPC functions below are.
 */
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk';
import { BUILD } from './build';
import type { FsNode, Vfs } from './fs';
import type { SettingsStore } from './settings';

const ENDPOINT = 'https://oriel-os.app.workbuddy.host';
const PUBLISHABLE_KEY = 'wbpk_6vlOY4CJVZAVpjhQM51kom_DWapt74hS2okXN1Bsz2rdNIlIRkv0qnX';

const KEY_AT = 'os.cloud.key';
const META_AT = 'os.cloud.meta';
const MAX_BYTES = 3.5 * 1024 * 1024;

/** The gateway inspects request bodies for markup, so the payload travels as base64. */
function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(bin);
}

function decode(data: string): string {
  const bin = atob(String(data ?? ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** System sources are rebuilt on boot, so they are not part of a backup. */
const SYSTEM_PREFIXES = ['/usr', '/etc'];

/** Folders that hold everything the user made. */
const USER_DIRS = ['/home', '/tmp'];

interface Snapshot {
  format: string;
  build: string;
  at: number;
  files: FsNode[];
  local: Record<string, string>;
}

export interface CloudState {
  key: string;
  lastBackup: number;
  bytes: number;
  busy: boolean;
  error: string;
}

function randomKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** This device's backup key, created on first use. */
export function backupKey(): string {
  const saved = localStorage.getItem(KEY_AT) ?? '';
  if (saved.length >= 16) return saved;
  const key = randomKey();
  localStorage.setItem(KEY_AT, key);
  return key;
}

/** Replaces the key, e.g. to read a backup made on another device. */
export function setBackupKey(input: string) {
  const key = input.trim().toLowerCase().replace(/[^0-9a-z]/g, '');
  if (key.length < 16) throw new Error('Backup key needs at least 16 characters');
  localStorage.setItem(KEY_AT, key);
  localStorage.removeItem(META_AT);
}

/** Storage keys in a plain array; `Object.keys(localStorage)` is not portable. */
function localKeys(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (name) out.push(name);
  }
  return out;
}

function readMeta(): { at: number; bytes: number } {  try {
    const raw = localStorage.getItem(META_AT);
    if (!raw) return { at: 0, bytes: 0 };
    const v = JSON.parse(raw);
    return { at: Number(v.at) || 0, bytes: Number(v.bytes) || 0 };
  } catch {
    return { at: 0, bytes: 0 };
  }
}

function writeMeta(at: number, bytes: number) {
  try {
    localStorage.setItem(META_AT, JSON.stringify({ at, bytes }));
  } catch {
    /* storage may be unavailable */
  }
}

class CloudSync {
  private client = createWorkBuddyCloud({ endpoint: ENDPOINT, publishableKey: PUBLISHABLE_KEY });
  private vfs: Vfs | null = null;
  private settings: SettingsStore | null = null;
  private busy = false;
  private error = '';

  bind(vfs: Vfs, settings: SettingsStore) {
    this.vfs = vfs;
    this.settings = settings;
  }

  key(): string {
    return backupKey();
  }

  state(): CloudState {
    const meta = readMeta();
    return { key: backupKey(), lastBackup: meta.at, bytes: meta.bytes, busy: this.busy, error: this.error };
  }

  /** Every file outside the system sources, plus the plain browser settings. */
  snapshot(): Snapshot {
    if (!this.vfs) throw new Error('Cloud backup is not ready');
    const files = [...this.vfs.nodes.values()].filter(
      (n) => !SYSTEM_PREFIXES.some((p) => n.path === p || n.path.startsWith(p + '/')),
    );
    const local: Record<string, string> = {};
    for (const name of localKeys()) {
      if (!name.startsWith('os.')) continue;
      if (name === KEY_AT || name === META_AT) continue;
      const value = localStorage.getItem(name);
      if (value !== null) local[name] = value;
    }
    return { format: 'oriel.snapshot', build: BUILD, at: Date.now(), files, local };
  }

  /** Both RPCs return one jsonb value; the SDK types them as `never` untyped. */
  private async call(fn: string, args: Record<string, unknown>): Promise<any> {
    const rpc = this.client.database.rpc as unknown as (
      name: string,
      params: Record<string, unknown>,
    ) => Promise<{ data: any; error: any }>;
    const { data, error } = await rpc(fn, args);
    if (error) throw new Error(this.explain(error));
    return Array.isArray(data) ? data[0] : data;
  }

  async backup(): Promise<CloudState> {
    if (this.busy) return this.state();
    this.busy = true;
    this.error = '';
    try {
      const snap = this.snapshot();
      const text = JSON.stringify(snap);
      if (text.length > MAX_BYTES) throw new Error('Backup is too large to upload');
      const row = await this.call('os_backup_put', { p_key: backupKey(), p_data: encode(text) });
      writeMeta(Date.now(), Number(row?.bytes ?? text.length));
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
    return this.state();
  }

  async restore(): Promise<CloudState> {
    if (this.busy) return this.state();
    this.busy = true;
    this.error = '';
    let applied = false;
    try {
      const row = await this.call('os_backup_get', { p_key: backupKey() });
      if (!row?.data) throw new Error('No backup found for this key');
      const snap: Snapshot = JSON.parse(decode(row.data));
      if (!snap || !Array.isArray(snap.files)) throw new Error('Backup is damaged');
      await this.apply(snap);
      writeMeta(Number(snap.at) || Date.now(), Number(row.bytes) || 0);
      applied = true;
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
    // The restored state only shows up after a reload.
    if (applied) setTimeout(() => location.reload(), 900);
    return this.state();
  }

  /** Overwrites the local state with a snapshot; the caller reloads. */
  private async apply(snap: Snapshot) {
    if (!this.vfs) throw new Error('Cloud backup is not ready');
    const key = backupKey();
    for (const name of localKeys()) {
      if (name.startsWith('os.')) localStorage.removeItem(name);
    }
    localStorage.setItem(KEY_AT, key);
    for (const [name, value] of Object.entries(snap.local ?? {})) localStorage.setItem(name, value);
    for (const dir of USER_DIRS) if (this.vfs.exists(dir)) this.vfs.remove(dir);
    for (const node of snap.files) {
      if (node.type === 'dir') this.vfs.mkdir(node.path, true, true);
      else this.vfs.write(node.path, node.content);
    }
    await this.vfs.flushNow();
  }

  private explain(error: any): string {
    const text = String(error?.message ?? error ?? '');
    if (text.trimStart().startsWith('<')) return 'Cloud gateway blocked the request';
    if (text.includes('Failed to fetch') || text.includes('NetworkError')) return 'No network connection';
    if (text.includes('42501') || text.includes('permission')) return 'Cloud rejected this device';
    return text.slice(0, 160) || 'Cloud request failed';
  }
}

function message(e: any): string {
  return String(e?.message ?? e ?? 'Cloud request failed');
}

export const cloud = new CloudSync();
