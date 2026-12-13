/**
 * OSL standard library — the bridge between scripts and the OS.
 */
import { Interpreter, NativeObject, NativeFunction, OslErrorValue, isCallable } from './interp';
import type { Host } from './host';
import { getLang, t as translate } from '../i18n';
import {
  normalizePath, joinPath, dirname, basename, extname, splitPath, humanSize, byteLength, type FsNode,
} from '../core/fs';
import { cloud, backupKey, setBackupKey, type CloudState } from '../core/cloud';

function fsNodeToMap(n: FsNode): Map<string, any> {
  const m = new Map<string, any>();
  m.set('name', n.name);
  m.set('path', n.path);
  m.set('type', n.type);
  m.set('size', n.type === 'file' ? byteLength(n.content) : 0);
  m.set('mtime', n.mtime);
  m.set('ctime', n.ctime);
  m.set('ext', extname(n.name));
  m.set('mode', n.mode);
  return m;
}

function fromJson(v: any): any {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(fromJson);
  const m = new Map<string, any>();
  for (const [k, val] of Object.entries(v)) m.set(k, fromJson(val));
  return m;
}

function toJson(v: any): any {
  if (v instanceof Map) {
    const o: Record<string, any> = {};
    for (const [k, val] of v) o[String(k)] = toJson(val);
    return o;
  }
  if (Array.isArray(v)) return v.map(toJson);
  if (v === undefined) return null;
  return v;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Day and month names go through the catalogue, so `time.format` follows the UI language. */
function nameKey(key: string) {
  const translated = translate(key);
  return translated === key ? key : translated;
}

export function formatTime(ts: number, fmt: string): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const dayName = nameKey(DAYS[d.getDay()]);
  const monthName = nameKey(MONTHS[d.getMonth()]);
  const map: Record<string, string> = {
    YYYY: String(d.getFullYear()),
    YY: String(d.getFullYear()).slice(2),
    MMMM: monthName,
    MMM: monthName.slice(0, 3),
    MM: pad(d.getMonth() + 1),
    DD: pad(d.getDate()),
    dd: pad(d.getDate()),
    d: String(d.getDate()),
    dddd: dayName,
    ddd: dayName.slice(0, 3),
    HH: pad(h24),
    hh: pad(h12),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds()),
    A: nameKey(h24 < 12 ? 'AM' : 'PM'),
  };
  return fmt.replace(/YYYY|YY|MMMM|MMM|MM|DD|dddd|ddd|dd|d|HH|hh|mm|ss|A/g, (t) => map[t] ?? t);
}

export function createBuiltins(interp: Interpreter, host: Host): Record<string, any> {
  const vfs = host.vfs;
  const resolve = (p: any): string => normalizePath(String(p ?? '.'), host.cwd());

  const fs = {
    read: (p: any) => vfs.read(resolve(p)),
    write: (p: any, content: any) => {
      vfs.write(resolve(p), String(content ?? ''));
      return true;
    },
    append: (p: any, content: any) => {
      vfs.append(resolve(p), String(content ?? ''));
      return true;
    },
    list: (p: any) => vfs.list(resolve(p)).map(fsNodeToMap),
    mkdir: (p: any) => {
      vfs.mkdir(resolve(p));
      return true;
    },
    remove: (p: any) => {
      vfs.remove(resolve(p));
      return true;
    },
    rename: (from: any, to: any) => {
      vfs.rename(resolve(from), resolve(to));
      return true;
    },
    copy: (from: any, to: any) => {
      vfs.copy(resolve(from), resolve(to));
      return true;
    },
    exists: (p: any) => vfs.exists(resolve(p)),
    isDir: (p: any) => vfs.isDir(resolve(p)),
    stat: (p: any) => fsNodeToMap(vfs.stat(resolve(p))),
    size: (p: any) => vfs.sizeOf(resolve(p)),
    count: (p: any) => vfs.countFiles(resolve(p)),
    home: () => '/home/user',
    cwd: () => host.cwd(),
    normalize: (p: any) => normalizePath(String(p), host.cwd()),
    sizeText: (bytes: any) => humanSize(Number(bytes) || 0),
    readJson: (p: any) => fromJson(JSON.parse(vfs.read(resolve(p)))),
    writeJson: (p: any, value: any) => {
      vfs.write(resolve(p), JSON.stringify(toJson(value), null, 2));
      return true;
    },
    touch: (p: any) => {
      const path = resolve(p);
      if (vfs.exists(path)) vfs.write(path, vfs.isDir(path) ? '' : vfs.read(path));
      else vfs.write(path, '');
      return true;
    },
    /** Recursive filename search under `root`. Returns file nodes. */
    search: (root: any, query: any, limit: any = 50) => {
      const base = resolve(root);
      const needle = String(query ?? '').toLowerCase();
      const max = Math.max(1, Number(limit) || 50);
      const out: any[] = [];
      const walk = (dir: string) => {
        if (out.length >= max) return;
        let items: FsNode[];
        try {
          items = vfs.list(dir);
        } catch {
          return;
        }
        for (const n of items) {
          if (out.length >= max) return;
          if (n.name.startsWith('.')) continue;
          if (n.type === 'dir') walk(n.path);
          else if (!needle || n.name.toLowerCase().includes(needle)) out.push(fsNodeToMap(n));
        }
      };
      walk(base);
      return out;
    },
  };

  const paths = {
    join: (...parts: any[]) => joinPath(...parts.map((p) => String(p))),
    dirname: (p: any) => dirname(resolve(p)),
    basename: (p: any) => basename(String(p)),
    extname: (p: any) => extname(String(p)),
    normalize: (p: any) => normalizePath(String(p), host.cwd()),
    split: (p: any) => splitPath(resolve(p)),
    home: () => '/home/user',
    relative: (p: any) => {
      const abs = resolve(p);
      const home = '/home/user';
      return abs.startsWith(home) ? '~' + abs.slice(home.length) : abs;
    },
  };

  const sys = {
    open: (appId: any, args: any = null) => {
      host.kernel.open(String(appId), args instanceof Map ? args : undefined);
      return true;
    },
    openPath: (p: any) => {
      host.kernel.openPath(resolve(p));
      return true;
    },
    apps: () => host.kernel.apps().map((a) => {
      const m = new Map();
      m.set('id', a.id);
      m.set('name', a.name);
      m.set('icon', a.icon);
      return m;
    }),
    /** The menus an app declares in its own OSL (`fn menus():`). */
    appMenus: (id: any) => host.kernel.appMenus(String(id)),
    /** Send a menu click back to that app's `fn menuAction(id):`. */
    runAppMenu: (id: any, action: any) => host.kernel.runAppMenu(String(id), String(action)),
    windows: () => host.kernel.windows().map((w) => {
      const m = new Map();
      m.set('id', w.id);
      m.set('appId', w.appId);
      m.set('title', w.title);
      m.set('icon', w.icon);
      m.set('minimized', w.minimized);
      m.set('minimizing', w.minimizing);
      m.set('active', w.active);
      m.set('maximized', w.maximized);
      return m;
    }),
    focusWindow: (id: any) => host.kernel.focusWindow(Number(id)),
    minimizeWindow: (id: any) => host.kernel.minimizeWindow(Number(id)),
    closeWindow: (id: any) => host.kernel.closeWindow(Number(id)),
    notify: (title: any, body: any, icon: any = 'info') => {
      host.kernel.notify(String(title), String(body), String(icon));
      return true;
    },
    settings: () => {
      const m = new Map<string, any>();
      for (const [k, v] of Object.entries(host.settings.value)) m.set(k, v);
      return m;
    },
    setSetting: (key: any, value: any) => {
      host.settings.set(key as any, value);
      return true;
    },
    version: () => host.kernel.version(),
    shipped: (p: any) => host.kernel.shippedFile(resolve(p)),
    fileState: (p: any) => host.kernel.systemFileState(resolve(p)),
    restoreFile: (p: any) => host.kernel.restoreSystemFile(resolve(p)),
    build: () => host.kernel.build(),
    uptime: () => host.kernel.uptime(),
    user: () => host.settings.get('user'),
    hostname: () => 'origin',
    touchRecent: (p: any) => {
      host.kernel.touchRecent(resolve(p));
      return true;
    },
    recent: () => host.kernel.recent().map((r) => {
      const m = new Map();
      m.set('name', r.name);
      m.set('path', r.path);
      return m;
    }),
    platform: () => 'Oriel 1.1 (Origin)',
    arch: () => 'oml-runtime',
    info: () => {
      const m = new Map<string, any>();
      m.set('cores', navigator.hardwareConcurrency || 4);
      m.set('resolution', `${window.screen.width} × ${window.screen.height}`);
      const mem = (performance as any).memory;
      const used = mem ? Math.round(mem.usedJSHeapSize / 1048576) : 96;
      m.set('memory', `${used} MiB / 512 MiB`);
      m.set('language', navigator.language || 'en-US');
      m.set('platform', navigator.platform || 'origin');
      m.set('files', vfs.countFiles('/'));
      m.set('size', vfs.sizeOf('/'));
      m.set('uptime', host.kernel.uptime());
      m.set('userAgent', navigator.userAgent);
      return m;
    },
    factoryReset: () => {
      host.kernel.factoryReset();
      return true;
    },
    notifications: () => host.kernel.notifications().map((n) => {
      const m = new Map<string, any>();
      m.set('id', n.id);
      m.set('title', n.title);
      m.set('body', n.body);
      m.set('icon', n.icon);
      return m;
    }),
    dismissNotification: (id: any) => host.kernel.dismissNotification(Number(id)),
    notifHistory: () =>
      host.kernel.notificationHistory().map((n) => {
        const m = new Map<string, any>();
        m.set('id', n.id);
        m.set('title', n.title);
        m.set('body', n.body);
        m.set('icon', n.icon);
        m.set(
          'time',
          new Date(n.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
        );
        return m;
      }),
    dropNotif: (id: any) => {
      host.kernel.deleteNotification(Number(id));
      return true;
    },
    clearNotifs: () => {
      host.kernel.clearNotificationHistory();
      return true;
    },
    minimizeAll: () => {
      host.kernel.minimizeAll();
      return true;
    },
    lock: () => {
      host.kernel.lock();
      return true;
    },
    power: (mode: any) => {
      host.kernel.power(String(mode ?? 'off'));
      return true;
    },
    /**
     * Runs OSL in an isolated interpreter: { ok, output, error, parseMs,
     * frontEnd }. The third argument pins the parse backend for this run
     * ("ts" / "osl"), so a caller can measure the self-hosted parser without
     * switching the session over to it.
     */
    runScript: (source: any, p: any = null, fe: any = null) => {
      const res = host.kernel.runScript(
        String(source ?? ''),
        p ? resolve(p) : undefined,
        fe ? String(fe) : undefined,
      );
      const m = new Map<string, any>();
      m.set('ok', res.ok);
      m.set('output', res.output);
      m.set('error', res.error);
      m.set('parseMs', res.parseMs ?? 0);
      m.set('frontEnd', res.frontEnd ?? 'ts');
      return m;
    },
    /** Parse backend new interpreters use: "ts" or "osl". */
    frontEnd: () => host.kernel.frontEnd(),
    /** Switches the session's parse backend; returns the one in effect. */
    setFrontEnd: (kind: any) => host.kernel.setFrontEnd(String(kind ?? 'ts')),
    /** 执行后端："interp" 解释，"compile" 编译。只影响之后新建的窗口与脚本。 */
    backend: () => host.kernel.backend(),
    setBackend: (kind: any) => host.kernel.setBackend(String(kind ?? 'interp')),
    log: (level: any, message: any) => {
      host.kernel.log(String(level ?? 'info'), String(message ?? ''));
      return true;
    },
    logs: (limit: any = 200) => host.kernel.logs(Number(limit)).map((e) => {
      const m = new Map<string, any>();
      m.set('id', e.id);
      m.set('time', e.time);
      m.set('level', e.level);
      m.set('message', e.message);
      return m;
    }),
    clearLogs: () => {
      host.kernel.clearLogs();
      return true;
    },
    /** Live battery state: { supported, level, charging, chargingTime, dischargingTime }. */
    battery: () => {
      const b = host.kernel.battery();
      const m = new Map<string, any>();
      // Some hosts report a battery that exists but has no readable level
      // (NaN), which the shell rendered as "NaN%".
      const level = Number(b.level);
      const usable = b.supported && Number.isFinite(level);
      m.set('supported', usable);
      m.set('level', usable ? Math.round(level) : -1);
      m.set('charging', b.charging);
      m.set('chargingTime', b.chargingTime);
      m.set('dischargingTime', b.dischargingTime);
      return m;
    },
    network: () => host.kernel.network(),
    storage: () => {
      const st = host.kernel.storage();
      const m = new Map<string, any>();
      m.set('supported', st.supported);
      m.set('usage', st.usage);
      m.set('quota', st.quota);
      return m;
    },
    reloadApps: () => {
      host.kernel.reloadApps();
      return true;
    },
    volume: () => host.kernel.volume(),
    setVolume: (level: any) => {
      host.kernel.setVolume(Number(level));
      return true;
    },
    toggleMute: () => host.kernel.toggleMute(),
    /** Size of the window layer, useful for laying out desktop icons. */
    viewport: () => {
      const el = document.querySelector('#window-layer') as HTMLElement | null;
      const r = el?.getBoundingClientRect();
      const m = new Map<string, any>();
      m.set('width', Math.round(r?.width ?? window.innerWidth));
      m.set('height', Math.round(r?.height ?? window.innerHeight));
      return m;
    },
    /** Snapshot of window / storage / log counters. */
    metrics: () => {
      const m = new Map<string, any>();
      m.set('windows', host.kernel.windows().length);
      m.set('apps', host.kernel.apps().length);
      m.set('files', vfs.countFiles('/'));
      m.set('bytes', vfs.sizeOf('/'));
      m.set('logs', host.kernel.logs(1).length === 0 ? 0 : host.kernel.logs(1000).length);
      m.set('uptime', host.kernel.uptime());
      return m;
    },
  };

  const ui = {
    refresh: () => {
      host.refresh();
      return true;
    },
    alert: (message: any, title: any = 'Oriel') => {
      host.ui.alert(String(message), String(title));
      return true;
    },
    confirm: (message: any, onOk: any, title: any = 'Oriel') => {
      host.ui.confirm(
        String(message),
        () => {
          if (isCallable(onOk)) interp.callFunction(onOk, []);
        },
        String(title),
      );
      return true;
    },
    prompt: (title: any, value: any, onOk: any) => {
      host.ui.prompt(String(title), String(value ?? ''), (value: string) => {
        if (isCallable(onOk)) interp.callFunction(onOk, [value]);
      });
      return true;
    },
    toast: (message: any, icon: any = 'check') => {
      host.ui.toast(String(message), String(icon));
      return true;
    },
    menu: (items: any, onPick: any, x: any = null, y: any = null, keep: any = false) => {
      const list = Array.isArray(items) ? items : [];
      host.ui.menu(
        list,
        (item: any) => {
          if (isCallable(onPick)) interp.callFunction(onPick, [item]);
        },
        x === null ? undefined : Number(x),
        y === null ? undefined : Number(y),
        !!keep,
      );
      return true;
    },
    chooseImage: (onPick: any) => {
      host.ui.chooseImage((dataUrl: string) => {
        if (isCallable(onPick)) interp.callFunction(onPick, [dataUrl]);
      });
      return true;
    },
  };

  const win = {
    setTitle: (t: any) => {
      host.window.setTitle(String(t));
      return true;
    },
    close: () => {
      host.window.close();
      return true;
    },
    minimize: () => {
      host.window.minimize();
      return true;
    },
    maximize: () => {
      host.window.maximize();
      return true;
    },
    restore: () => {
      host.window.restore();
      return true;
    },
    toggleMax: () => {
      host.window.toggleMax();
      return true;
    },
    setSize: (w: any, h: any) => {
      host.window.setSize(Number(w), Number(h));
      return true;
    },
    move: (x: any, y: any) => {
      host.window.move(Number(x), Number(y));
      return true;
    },
    center: () => {
      host.window.center();
      return true;
    },
    toggleFullscreen: () => {
      host.window.toggleFullscreen();
      return true;
    },
    isFullscreen: () => host.window.isFullscreen(),
    isMaximized: () => host.window.isMaximized(),
    id: () => host.window.id,
    /** { width, height } of the content area — changes when the user resizes. */
    size: () => {
      const s = host.window.size();
      const m = new Map<string, any>();
      m.set('width', s.width);
      m.set('height', s.height);
      return m;
    },
    width: () => host.window.size().width,
    height: () => host.window.size().height,
  };

  const time = {
    now: () => Date.now(),
    format: (ts: any = Date.now(), fmt: any = 'YYYY-MM-DD HH:mm:ss') => formatTime(Number(ts), String(fmt)),
    date: () => new Date().toDateString(),
    year: () => new Date().getFullYear(),
    /** Calendar-friendly decomposition of a timestamp. */
    parts: (ts: any = Date.now()): Map<string, any> => {
      const d = new Date(Number(ts));
      const m = new Map<string, any>();
      m.set('year', d.getFullYear());
      m.set('month', d.getMonth() + 1);
      m.set('day', d.getDate());
      m.set('weekday', d.getDay());
      m.set('hours', d.getHours());
      m.set('minutes', d.getMinutes());
      m.set('seconds', d.getSeconds());
      m.set('daysInMonth', new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
      m.set('timestamp', d.getTime());
      return m;
    },
    /** Builds a timestamp from calendar fields (month is 1-based). */
    make: (year: any, month: any, day: any = 1, hours: any = 0, minutes: any = 0) =>
      new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes)).getTime(),
    /** Locale-aware formatting driven by the UI language setting. */
    intl: (ts: any = Date.now(), style: any = 'date'): string => {
      const locale = getLang() === 'zh' ? 'zh-CN' : 'en-US';
      const d = new Date(Number(ts));
      const options: Record<string, Intl.DateTimeFormatOptions> = {
        month: { month: 'long' },
        monthYear: { month: 'long', year: 'numeric' },
        weekday: { weekday: 'long' },
        weekdayShort: { weekday: 'short' },
        date: { year: 'numeric', month: 'short', day: 'numeric' },
        dateTimeShort: { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' },
        time: { hour: '2-digit', minute: '2-digit' },
        full: { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' },
      };
      try {
        return new Intl.DateTimeFormat(locale, options[String(style)] ?? options.date).format(d);
      } catch {
        return d.toDateString();
      }
    },
    startOfDay: (ts: any = Date.now()) => {
      const d = new Date(Number(ts));
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    addDays: (ts: any, days: any) => {
      const d = new Date(Number(ts));
      d.setDate(d.getDate() + Number(days));
      return d.getTime();
    },
  };

  const math = {
    pi: Math.PI,
    e: Math.E,
    floor: (n: any) => Math.floor(Number(n)),
    ceil: (n: any) => Math.ceil(Number(n)),
    round: (n: any, digits: any = 0) => {
      const f = Math.pow(10, Number(digits));
      return Math.round(Number(n) * f) / f;
    },
    abs: (n: any) => Math.abs(Number(n)),
    sqrt: (n: any) => Math.sqrt(Number(n)),
    pow: (a: any, b: any) => Math.pow(Number(a), Number(b)),
    min: (...a: any[]) => Math.min(...a.map(Number)),
    max: (...a: any[]) => Math.max(...a.map(Number)),
    sin: (n: any) => Math.sin(Number(n)),
    cos: (n: any) => Math.cos(Number(n)),
    tan: (n: any) => Math.tan(Number(n)),
    asin: (n: any) => Math.asin(Number(n)),
    acos: (n: any) => Math.acos(Number(n)),
    atan: (n: any) => Math.atan(Number(n)),
    log: (n: any) => Math.log(Number(n)),
    log10: (n: any) => Math.log10(Number(n)),
    exp: (n: any) => Math.exp(Number(n)),
    /** Integer factorial; negative and non-integer input yields NaN. */
    fact: (n: any) => {
      const v = Number(n);
      if (!Number.isFinite(v) || v < 0 || Math.floor(v) !== v) return NaN;
      if (v > 170) return Infinity;
      let out = 1;
      for (let i = 2; i <= v; i++) out *= i;
      return out;
    },
    random: () => Math.random(),
    randint: (a: any, b: any) => Math.floor(Math.random() * (Number(b) - Number(a) + 1)) + Number(a),
    sign: (n: any) => Math.sign(Number(n)),
  };

  const json = {
    parse: (s: any) => fromJson(JSON.parse(String(s))),
    stringify: (v: any, pretty: any = false) => JSON.stringify(toJson(v), null, pretty ? 2 : 0),
  };

  const i18n = {
    /** Re-reads /usr/share/i18n/*.json and repaints every window. */
    reload: () => {
      host.kernel.reloadI18n();
      return true;
    },
    /** Parsed catalogue for a language (defaults to the active one). */
    catalog: (lang: any = null) => {
      const code = String(lang ?? host.settings.get('lang'));
      const p = resolve(`/usr/share/i18n/${code}.json`);
      if (!vfs.exists(p)) return new Map<string, any>();
      try {
        return fromJson(JSON.parse(vfs.read(p)));
      } catch (e) {
        throw new Error(`invalid i18n catalogue: ${(e as Error).message}`);
      }
    },
    langs: () => ['en', 'zh'],
  };

  const store = {
    get: (key: any, def: any = null) => {
      try {
        const raw = localStorage.getItem('os.store.' + String(key));
        return raw === null ? def : fromJson(JSON.parse(raw));
      } catch {
        return def;
      }
    },
    set: (key: any, value: any) => {
      try {
        localStorage.setItem('os.store.' + String(key), JSON.stringify(toJson(value)));
      } catch {
        /* ignore */
      }
      return true;
    },
    remove: (key: any) => {
      localStorage.removeItem('os.store.' + String(key));
      return true;
    },
  };

  const clip = {
    read: () => (globalThis as any).__osClipboard ?? '',
    write: (text: any) => {
      const s = String(text ?? '');
      (globalThis as any).__osClipboard = s;
      // The system clipboard is a nicety; the in-memory value above is the
      // contract. A denied write (headless, no permission) must not surface as
      // an unhandled rejection in the console.
      try {
        navigator.clipboard?.writeText(s).catch(() => {});
      } catch {
        /* ignore */
      }
      return true;
    },
  };

  /**
   * Editing commands for whatever text field has focus. The menu bar used to
   * have no Edit menu because no layer knew which input was focused; this is
   * that layer. Everything here is a no-op (and reports false) when focus is
   * somewhere else, so the menu can dim itself honestly.
   *
   * Clicking a menu item moves focus to the menu button, so the last focused
   * field is remembered: that is the one a menu command should act on, the way
   * a Mac menu keeps working on the document while it is open.
   */
  const asField = (el: Element | null): HTMLInputElement | HTMLTextAreaElement | null => {
    if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return null;
    if (['checkbox', 'radio', 'file', 'button', 'submit'].includes((el as HTMLInputElement).type)) return null;
    return el as HTMLInputElement | HTMLTextAreaElement;
  };
  if (typeof document !== 'undefined' && !(globalThis as any).__osEditTracker) {
    (globalThis as any).__osEditTracker = true;
    document.addEventListener(
      'focusin',
      (e) => {
        const f = asField(e.target as Element);
        if (f) (globalThis as any).__osLastField = f;
      },
      true,
    );
  }
  const activeField = (): HTMLInputElement | HTMLTextAreaElement | null => {
    const now = asField(document.activeElement);
    if (now) return now;
    const last = (globalThis as any).__osLastField as HTMLElement | null;
    if (last && last.isConnected && asField(last)) return last as HTMLInputElement | HTMLTextAreaElement;
    return null;
  };
  const selectionOf = (el: HTMLInputElement | HTMLTextAreaElement) => {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    return { start, end, text: el.value.slice(start, end) };
  };
  const copySelection = () => {
    const el = activeField();
    if (!el) return false;
    const { text } = selectionOf(el);
    if (!text) return false;
    clip.write(text);
    return true;
  };

  const edit = {
    canEdit: () => !!activeField(),
    canCut: () => {
      const el = activeField();
      if (!el) return false;
      const { text } = selectionOf(el);
      return !!text && !el.readOnly && !el.disabled;
    },
    canPaste: () => {
      const el = activeField();
      return !!el && !el.readOnly && !el.disabled && String((globalThis as any).__osClipboard ?? '') !== '';
    },
    copy: () => copySelection(),
    cut: () => {
      const el = activeField();
      if (!el || el.readOnly || el.disabled) return false;
      const { start, end, text } = selectionOf(el);
      if (!text) return false;
      clip.write(text);
      el.focus();
      el.setRangeText('', start, end, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },
    paste: () => {
      const el = activeField();
      if (!el || el.readOnly || el.disabled) return false;
      const text = String((globalThis as any).__osClipboard ?? '');
      if (!text) return false;
      const { start, end } = selectionOf(el);
      el.focus();
      el.setRangeText(text, start, end, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },
    selectAll: () => {
      const el = activeField();
      if (!el) return false;
      el.select();
      return true;
    },
    undo: () => {
      const el = activeField();
      if (!el) return false;
      el.focus();
      return document.execCommand('undo');
    },
    redo: () => {
      const el = activeField();
      if (!el) return false;
      el.focus();
      return document.execCommand('redo');
    },
  };

  function cloudMap(s: CloudState): Map<string, any> {
    const m = new Map<string, any>();
    m.set('key', s.key);
    m.set('lastBackup', s.lastBackup);
    m.set('bytes', s.bytes);
    m.set('busy', s.busy);
    m.set('error', s.error);
    return m;
  }

  const finishCloud = (fn: any, s: CloudState) => {
    if (!isCallable(fn)) return;
    try {
      interp.callFunction(fn, [cloudMap(s)]);
    } catch (e) {
      console.error('[OSL:cloud]', e);
    }
  };

  const cloudApi = {
    state: () => cloudMap(cloud.state()),
    key: () => backupKey(),
    /** Rejects short keys; throws so the script can catch it. */
    setKey: (value: any) => {
      setBackupKey(String(value ?? ''));
      return cloudMap(cloud.state());
    },
    /** `onDone(state)` runs after the upload, success or not. */
    backup: (onDone: any = null) => {
      void cloud.backup().then((s) => finishCloud(onDone, s));
      return true;
    },
    /** `onDone(state)` runs after the download; the desktop then reloads. */
    restore: (onDone: any = null) => {
      void cloud.restore().then((s) => finishCloud(onDone, s));
      return true;
    },
  };

  const imports: Record<string, any> = {
    fs: new NativeObject('fs', fs),
    paths: new NativeObject('paths', paths),
    sys: new NativeObject('sys', sys),
    ui: new NativeObject('ui', ui),
    win: new NativeObject('win', win),
    time: new NativeObject('time', time),
    math: new NativeObject('math', math),
    json: new NativeObject('json', json),
    JSON: new NativeObject('JSON', json),
    i18n: new NativeObject('i18n', i18n),
    store: new NativeObject('store', store),
    cloud: new NativeObject('cloud', cloudApi),
    clip: new NativeObject('clip', clip),
    edit: new NativeObject('edit', edit),
    console: new NativeObject('console', {
      log: (...a: any[]) => host.print(a.map((x) => interp.toStr(x)).join(' ')),
      warn: (...a: any[]) => host.print(a.map((x) => interp.toStr(x)).join(' ')),
      error: (...a: any[]) => host.print(a.map((x) => interp.toStr(x)).join(' ')),
    }),
  };

  /* ------------------------------------------------------------- globals */

  const globals: Record<string, any> = {
    ...imports,
    args: host.args,

    /** Message catalogue lookup. `t("Files")`, or `t("{0} items", n)`. */
    t: (key: any, ...rest: any[]) => translate(String(key), ...rest),
    lang: () => getLang(),

    /* Typed error constructors — `raise ValueError("empty")`. */
    Error: (message: any = '') => new OslErrorValue('Error', String(message)),
    TypeError: (message: any = '') => new OslErrorValue('TypeError', String(message)),
    ValueError: (message: any = '') => new OslErrorValue('ValueError', String(message)),
    RangeError: (message: any = '') => new OslErrorValue('RangeError', String(message)),

    refresh: () => {
      host.refresh();
      return true;
    },
    print: (...args: any[]) => {
      host.print(args.map((a) => interp.toStr(a)).join(' '));
      return null;
    },
    len: (v: any) => {
      if (typeof v === 'string') return v.length;
      if (Array.isArray(v)) return v.length;
      if (v instanceof Map) return v.size;
      if (v instanceof NativeObject) return Object.keys(v.obj).length;
      if (v === null) return 0;
      throw new Error(`len() is not defined for ${interp.typeOf(v)}`);
    },
    range: (a: any, b: any = null, step: any = null) => {
      let start = 0;
      let end = Number(a);
      let inc = 1;
      if (b !== null) {
        start = Number(a);
        end = Number(b);
      }
      if (step !== null) inc = Number(step);
      if (inc === 0) throw new Error('range() step cannot be zero');
      const out: number[] = [];
      if (inc > 0) for (let i = start; i < end && out.length < 200000; i += inc) out.push(i);
      else for (let i = start; i > end && out.length < 200000; i += inc) out.push(i);
      return out;
    },
    str: (v: any) => interp.toStr(v),
    int: (v: any) => {
      const n = parseInt(String(v), 10);
      return Number.isFinite(n) ? n : 0;
    },
    float: (v: any) => {
      const n = parseFloat(String(v));
      return Number.isFinite(n) ? n : 0;
    },
    bool: (v: any) => interp.truthy(v),
    type: (v: any) => interp.typeOf(v),
    sum: (list: any[]) => (Array.isArray(list) ? list.reduce((a, b) => a + interp.num(b), 0) : 0),
    min: (...args: any[]) => {
      const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return arr.reduce((a: any, b: any) => (interp.num(b) < interp.num(a) ? b : a));
    },
    max: (...args: any[]) => {
      const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return arr.reduce((a: any, b: any) => (interp.num(b) > interp.num(a) ? b : a));
    },
    abs: (n: any) => Math.abs(Number(n)),
    round: (n: any, digits: any = 0) => {
      const f = Math.pow(10, Number(digits));
      return Math.round(Number(n) * f) / f;
    },
    sorted: (list: any, keyFn: any = null) => {
      const arr = [...interp.iterable(list)];
      arr.sort((a, b) => {
        const av = keyFn ? interp.callFunction(keyFn, [a]) : a;
        const bv = keyFn ? interp.callFunction(keyFn, [b]) : b;
        if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv);
        return Number(av) - Number(bv);
      });
      return arr;
    },
    reversed: (list: any) => [...interp.iterable(list)].reverse(),
    enumerate: (list: any) => interp.iterable(list).map((v, i) => [i, v]),
    zip: (...lists: any[]) => {
      const arrs = lists.map((l) => interp.iterable(l));
      const n = Math.min(...arrs.map((a) => a.length));
      return Array.from({ length: n }, (_, i) => arrs.map((a) => a[i]));
    },
    map: (fn: any, list: any) => interp.iterable(list).map((v, i) => interp.callFunction(fn, [v, i])),
    filter: (fn: any, list: any) => interp.iterable(list).filter((v, i) => interp.truthy(interp.callFunction(fn, [v, i]))),
    any: (list: any) => interp.iterable(list).some((v) => interp.truthy(v)),
    all: (list: any) => interp.iterable(list).every((v) => interp.truthy(v)),
    chr: (n: any) => String.fromCharCode(Number(n)),
    ord: (s: any) => String(s).charCodeAt(0),
    eval: (src: any) => interp.evalExpression(String(src), interp.globals),
    sleep: (_ms: any) => null,
    every: (ms: any, fn: any) => {
      host.every(Number(ms), fn);
      return true;
    },
    /** One-shot timer: `after(180, hidePreview)`. */
    after: (ms: any, fn: any) => {
      setTimeout(() => {
        if (!isCallable(fn)) return;
        try {
          interp.callFunction(fn, []);
        } catch (e) {
          console.error('[OSL:after]', e);
        }
      }, Number(ms));
      return true;
    },
    notify: (title: any, body: any, icon: any = 'info') => {
      host.kernel.notify(String(title), String(body), String(icon));
      return true;
    },
    open: (p: any) => {
      host.kernel.openPath(resolve(p));
      return true;
    },
    uuid: () => Math.random().toString(36).slice(2, 10),
  };

  // Wrap every plain function so the interpreter can call it.
  for (const [k, v] of Object.entries(globals)) {
    if (typeof v === 'function') globals[k] = new NativeFunction(k, v as any);
  }

  return globals;
}

export { isCallable };
