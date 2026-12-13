/**
 * The kernel: boots the shell, hosts applications, owns notifications and
 * implements the syscall surface exposed to OSL.
 */
import shellOml from '../system/shell.oml?raw';
import shellOsl from '../system/shell.osl?raw';
import dialogOml from '../system/dialog.oml?raw';
import menuOml from '../system/menu.oml?raw';
import markdownOsl from '../system/markdown.osl?raw';
import helloOml from '../apps/hello/hello.oml?raw';
import helloOsl from '../apps/hello/hello.osl?raw';
import docOslEn from '../docs/osl.md?raw';
import docOslZh from '../docs/osl.zh.md?raw';
import docOmlEn from '../docs/oml.md?raw';
import docOmlZh from '../docs/oml.zh.md?raw';
import docAppsEn from '../docs/apps.md?raw';
import docAppsZh from '../docs/apps.zh.md?raw';
import brandOsl from '../system/brand.osl?raw';
import { readWindowSpec } from './appspec';
import { parseBrand, type BrandInfo } from './brandfile';
import { BUILD } from './build';
import { Vfs, basename } from './fs';
import { SystemManifest, contentHash } from './manifest';
import { hostSources, hostSourceDirs, HOST_SOURCE_README } from './sources';
import { SettingsStore } from './settings';
import { WindowManager, type ManagedWindow } from './wm';
import { Overlays } from '../oml/overlay';
import { UiInstance } from '../oml/renderer';
import { Interpreter } from '../osl/interp';
import {
  backendKind,
  setBackendKind,
  frontEndKind,
  setFrontEndKind,
  registerOslFrontEnd,
  parseCached,
  tsFrontEnd,
  type FrontEnd,
} from '../osl/frontend';
import { createOslFrontEnd } from '../osl/boot-frontend';
import { installCompiler } from '../osl/compiler';
import { createBuiltins, formatTime } from '../osl/builtins';
import type { Host, KernelApi, WindowHandle, WindowInfo, AppInfo, UiBridge } from '../osl/host';
import { APPS, getApp, type AppDef } from '../apps/registry';
import { iconSvg, setIconSource, bundledIcons } from '../ui/icons';
import { applyUserCss, USER_CSS_PATH, USER_CSS_TEMPLATE } from '../ui/user-style';
import { t as tr, setCatalog, catalogJson, catalogFor, type Lang } from '../i18n';

interface AppInstance {
  win: ManagedWindow;
  interp: Interpreter;
  ui: UiInstance;
  timers: any[];
}

interface Notification {
  id: number;
  title: string;
  body: string;
  icon: string;
}

const RECENT_KEY = 'os.recent.v1';

/** Extensions the Image Viewer owns. Kept in sync with apps/viewer. */
const IMAGE_RE = /\.(png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)$/i;

const SAFE_KEY = 'os.shell.safe';

export class Kernel implements KernelApi {
  wm = new WindowManager();
  overlays!: Overlays;
  shellUi: UiInstance | null = null;
  shellInterp: Interpreter | null = null;
  shellHost!: Host;
  instances = new Map<number, AppInstance>();
  private notifs: Notification[] = [];
  /** Everything the system has raised, newest first, whether or not the
   *  banner is still on screen. Without this a notification that timed out
   *  five seconds after it appeared was simply gone — there was nowhere to
   *  look for it again. */
  private notifLog: (Notification & { at: number })[] = [];
  private notifSeq = 0;
  private logEntries: Array<{ id: number; time: number; level: string; message: string }> = [];
  private logSeq = 0;
  private recentList: Array<{ name: string; path: string }> = [];
  private bootTime = Date.now();
  private root!: HTMLElement;
  private lockEl: HTMLElement | null = null;
  private sysHost!: Host;
  private batteryState = {
    supported: false,
    level: 100,
    charging: false,
    chargingTime: -1,
    dischargingTime: -1,
  };
  private online = true;
  private audioCtx: AudioContext | null = null;
  /** Metadata loaded from /etc/apps.json (name, icon, size, hidden). */
  private appMeta = new Map<string, any>();
  /** Apps declared only in /etc/apps.json and living in the VFS. */
  private extraApps: AppDef[] = [];
  /** Icons read from /usr/share/icons, cached until the file system changes. */
  private iconCache = new Map<string, string | null>();
  /** Parsed /usr/share/os/brand.osl, recomputed when the VFS changes. */
  private brandCache?: BrandInfo;
  /** What the current bundle ships for each system-owned path. */
  private shippedFiles = new Map<string, string>();
  /** Tracks the system-owned files that live in the VFS (see manifest.ts). */
  private manifest!: SystemManifest;
  /** Real IndexedDB quota/usage, read once at boot (bytes). */
  private storageQuota = { supported: false, usage: 0, quota: 0 };

  constructor(public vfs: Vfs, public settings: SettingsStore) {
    this.manifest = new SystemManifest(vfs);
    this.loadRecent();
    this.overlays = new Overlays(this.makeSystemHost());
    // Icons are ordinary files: /usr/share/icons/<name>.svg wins over the
    // bundled copy, so the whole icon set is editable from the file manager.
    setIconSource((name) => this.resolveIcon(name));
    this.vfs.onChange(() => {
      this.iconCache.clear();
      this.brandCache = undefined;
      // Cheap and idempotent: a lookup plus a text compare. Editing
      // /usr/share/user.css from any editor lands here and repaints the shell.
      this.refreshUserStyle();
      for (const inst of this.instances.values()) inst.ui.scheduleRefresh();
    });
    this.wm.onChange = () => {
      this.shellUi?.scheduleRefresh();
      // Windows that were hidden while a change arrived paint now.
      for (const inst of this.instances.values()) inst.ui.resume();
    };
    // Same for a tab that was in the background when the change happened.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      this.shellUi?.scheduleRefresh();
      for (const inst of this.instances.values()) inst.ui.resume();
    });
    // Re-render every open window when a setting changes (theme, language…).
    this.settings.onChange(() => {
      for (const inst of this.instances.values()) inst.ui.scheduleRefresh();
      this.shellUi?.scheduleRefresh();
    });
    this.wm.minimizeResolver = (w) => {
      const root = this.root;
      const layer = this.wm.layer?.getBoundingClientRect();
      // `w.rect` is measured inside the window layer, while the target below
      // is measured against the viewport; without this offset the ghost lands
      // a menu-bar too low.
      const offset = (box: DOMRect) => ({
        x: box.left + box.width / 2 - (layer?.left ?? 0),
        y: box.top + box.height / 2 - (layer?.top ?? 0),
      });

      // A window that is already minimised has its own thumbnail button.
      // Scoped to `.dock-min`: the app's launcher button carries the same
      // data-win while the window is open, and matching that one was why
      // windows flew to the app icon instead of the thumbnail slot.
      const own = root?.querySelector(`.dock-min[data-win="${w.id}"]`) as HTMLElement | null;
      if (own) {
        const box = own.getBoundingClientRect();
        if (box.width) return offset(box);
      }

      // Minimised windows collapse into their app's own button, so that is
      // where the window belongs. (Probing for a thumbnail slot here would be
      // measuring a slot that is never created.)
      // Taskbar (Windows style) or an app with no dock entry.
      const fallback =
        (root?.querySelector(`[data-app="${w.appId}"]`) as HTMLElement | null) ??
        (root?.querySelector(`[data-win="${w.id}"]`) as HTMLElement | null);
      const box = fallback?.getBoundingClientRect();
      return box && box.width ? offset(box) : null;
    };
    this.initBattery();
    this.initStorage();
    this.online = typeof navigator === 'undefined' ? true : navigator.onLine;
    window.addEventListener('online', () => {
      this.online = true;
      this.shellUi?.scheduleRefresh();
    });
    window.addEventListener('offline', () => {
      this.online = false;
      this.shellUi?.scheduleRefresh();
    });
  }

  /**
   * Re-reads `/usr/share/user.css` into a `<style>` at the end of `<head>`.
   *
   * Called at boot and on every VFS change. A malformed sheet cannot break the
   * desktop — CSS fails by rule, and the shipped sheets underneath stay intact
   * (see `ui/user-style.ts`), which is what makes it safe to let this file hold
   * arbitrary rules without a validation gate.
   */
  private refreshUserStyle() {
    applyUserCss((p) => (this.vfs.exists(p) && !this.vfs.isDir(p) ? this.vfs.read(p) : null));
  }

  /* -------------------------------------------------------------- sensors */

  private initBattery() {
    const nav = navigator as any;
    if (typeof nav.getBattery !== 'function') return;
    nav
      .getBattery()
      .then((battery: any) => {
        const sync = () => {
          this.batteryState = {
            supported: true,
            level: Math.round(Number(battery.level) * 100),
            charging: !!battery.charging,
            chargingTime: Number(battery.chargingTime ?? -1),
            dischargingTime: Number(battery.dischargingTime ?? -1),
          };
          this.shellUi?.scheduleRefresh();
        };
        sync();
        for (const ev of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
          battery.addEventListener?.(ev, sync);
        }
      })
      .catch(() => {
        /* Battery Status API unavailable — keep the conservative defaults. */
      });
  }

  battery() {
    return { ...this.batteryState };
  }

  network(): boolean {
    return this.online;
  }

  private initStorage() {
    const nav = navigator as any;
    if (typeof nav.storage?.estimate !== 'function') return;
    nav.storage
      .estimate()
      .then((est: any) => {
        this.storageQuota = {
          supported: true,
          usage: Number(est.usage ?? 0),
          quota: Number(est.quota ?? 0),
        };
        this.shellUi?.scheduleRefresh();
      })
      .catch(() => {
        /* Storage Manager unavailable. */
      });
  }

  /** Real IndexedDB quota/usage: { supported, usage, quota } in bytes. */
  storage(): { supported: boolean; usage: number; quota: number } {
    return { ...this.storageQuota };
  }

  volume(): number {
    return this.settings.get('muted') ? 0 : this.settings.get('volume');
  }

  setVolume(level: number) {
    const v = Math.max(0, Math.min(100, Math.round(level)));
    this.settings.patch({ volume: v, muted: v === 0 ? true : false });
  }

  toggleMute(): boolean {
    const muted = !this.settings.get('muted');
    this.settings.patch({ muted });
    return muted;
  }

  /** Short two-tone chime whose loudness follows the system volume. */
  chime(kind: 'notice' | 'error' = 'notice') {
    const vol = this.volume();
    if (vol <= 0) return;
    try {
      const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return;
      this.audioCtx ??= new Ctor();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') void ctx.resume();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime((vol / 100) * 0.06, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      gain.connect(ctx.destination);
      const base = kind === 'error' ? 392 : 660;
      for (const [i, freq] of [base, base * 1.5].entries()) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.connect(gain);
        osc.start(now + i * 0.09);
        osc.stop(now + 0.3 + i * 0.09);
      }
    } catch {
      /* audio is a nicety; never let it break a notification */
    }
  }

  /* --------------------------------------------------------------- boot */

  async boot(root: HTMLElement) {
    this.root = root;
    this.seedSystemFiles();
    this.refreshUserStyle();
    this.loadCatalogs();
    this.loadAppRegistry();

    // Shortcuts and file drop are window-level listeners: install them before
    // the shell mounts, so a broken shell.oml can never leave the desktop
    // without Ctrl+Alt+T and the other escape hatches.
    this.installShortcuts();
    this.installFileDrop();

    // The shell is editable too: /usr/share/os/shell.osl overrides the bundle.
    const custom = {
      osl: this.vfs.exists('/usr/share/os/shell.osl') ? this.vfs.read('/usr/share/os/shell.osl') : shellOsl,
      oml: this.vfs.exists('/usr/share/os/shell.oml') ? this.vfs.read('/usr/share/os/shell.oml') : shellOml,
    };
    const builtin = { osl: shellOsl, oml: shellOml };
    const fingerprint = contentHash(`${custom.osl}\0${custom.oml}`).toString(36);
    // Remember the exact sources that failed: once the user edits them the
    // fingerprint changes, and the next boot tries the custom shell again.
    const stored = localStorage.getItem(SAFE_KEY);
    // A record for different sources is stale: the user has since repaired or
    // re-edited them, so drop it instead of keeping a permanent safe-mode mark.
    if (stored && stored !== fingerprint) localStorage.removeItem(SAFE_KEY);
    const knownBad = stored === fingerprint;

    const attempts: Array<{ src: { osl: string; oml: string }; label: string }> = [];
    if (knownBad) {
      this.log('warn', 'shell: 上次自定制挂载失败，本次直接使用出厂版本');
    } else if (custom.osl !== builtin.osl || custom.oml !== builtin.oml) {
      attempts.push({ src: custom, label: 'custom' });
    }
    attempts.push({ src: builtin, label: 'builtin' });

    let fellBack = false;
    for (const [i, attempt] of attempts.entries()) {
      try {
        this.bootShell(root, attempt.src);
        if (attempt.label === 'custom') {
          localStorage.removeItem(SAFE_KEY);
        } else if (i > 0) {
          fellBack = true;
        }
        break;
      } catch (e: any) {
        console.error(`[shell] ${attempt.label} mount failed`, e);
        this.log('error', `shell ${attempt.label}: ${e?.message ?? e}`);
        localStorage.setItem(SAFE_KEY, fingerprint);
        root.innerHTML = '';
        if (i === attempts.length - 1) {
          root.innerHTML =
            `<div class="fatal">Failed to mount the shell: ${escapeHtml(String(e?.message ?? e))}</div>`;
          return;
        }
      }
    }

    if (fellBack) {
      this.notify(
        'Shell',
        '自定制的 shell 挂载失败，已回退到出厂版本。修好 /usr/share/os/shell.oml 后刷新即可。',
        'alert',
      );
    }

    const layer = root.querySelector('#window-layer') as HTMLElement | null;
    if (layer) this.wm.attach(layer);
    this.log('system', `boot ${this.version()}`);
  }

  /**
   * Builds one shell runtime and mounts it into `root`.
   *
   * Everything is local to the attempt: a failed mount throws before any of it
   * is published on `this`, so the fallback starts from a clean interpreter
   * instead of inheriting the half-executed environment.
   */
  private bootShell(root: HTMLElement, src: { osl: string; oml: string }) {
    const interp = new Interpreter();
    const host = this.makeSystemHost();
    host.appId = 'shell';
    host.refresh = () => this.shellUi?.scheduleRefresh();
    const timers: any[] = [];
    host.every = (ms: number, fn: any) => {
      const id = setInterval(() => {
        try {
          interp.callFunction(fn, []);
        } catch (e) {
          console.error('[OSL:shell:every]', e);
        }
      }, ms);
      timers.push(id);
    };
    host.print = (s: string) => console.log('[OSL:shell]', s);

    const builtins = createBuiltins(interp, host);
    for (const [k, v] of Object.entries(builtins)) interp.globals.define(k, v);
    interp.loader = (p: string) => (this.vfs.exists(p) && !this.vfs.isDir(p) ? this.vfs.read(p) : null);
    interp.modulePath = '/home/user';

    try {
      interp.run(src.osl, interp.globals);

      const ui = new UiInstance(root, interp, host);
      ui.onBeforeRefresh = () => {
        try {
          interp.callByName('onRefresh');
        } catch (e) {
          console.error('[OSL:shell:onRefresh]', e);
        }
      };
      ui.mount(src.oml, interp.globals);

      this.shellInterp = interp;
      this.shellHost = host;
      this.shellUi = ui;
    } catch (e) {
      for (const t of timers) clearInterval(t);
      root.innerHTML = '';
      throw e;
    }
  }

  private installFileDrop() {
    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    });
    window.addEventListener('drop', (e) => {
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;
      e.preventDefault();
      for (const file of Array.from(files)) {
        this.importFile(file);
      }
    });
  }

  private importFile(file: File) {
    const name = file.name || 'drop.bin';
    const target = `/home/user/Downloads/${name}`;
    const isText = /\.(txt|md|osl|oml|json|log|csv|tsv|html|css|js|ts|sh|py|xml|yml|yaml)$/i.test(name);
    const finish = (content: string) => {
      this.vfs.write(target, content);
      this.notify(tr('Imported'), `${name} → ~/Downloads`, 'download');
    };
    if (isText && file.size < 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => finish(String(reader.result ?? ''));
      reader.onerror = () => this.notify(tr('Import failed'), name, 'alert');
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => finish(String(reader.result ?? ''));
      reader.onerror = () => this.notify(tr('Import failed'), name, 'alert');
      reader.readAsDataURL(file);
    }
  }

  /* ------------------------------------------------------------ windows */

  /** Bundled application or one installed into /usr/share/apps by the user. */
  appDef(appId: string): AppDef | undefined {
    return getApp(appId) ?? this.extraApps.find((a) => a.id === appId);
  }

  open(appId: string, rawArgs?: Record<string, any> | Map<string, any>) {
    const app = this.appDef(appId);
    if (!app) {
      this.notify(this.brand().NAME, `Unknown application: ${appId}`, 'alert');
      return;
    }
    const meta = this.metaFor(app);
    // The app's own <Window> declares its geometry; install a copy first so the
    // user's edited OML is what decides the size. apps.json still wins.
    const src = this.appSources(app);
    const spec = readWindowSpec(src.omlSrc);
    const win = this.wm.open({
      appId: app.id,
      title: tr(meta.name),
      icon: meta.icon,
      width: meta.width ?? spec.width ?? 720,
      height: meta.height ?? spec.height ?? 480,
      minWidth: meta.minWidth ?? spec.minWidth ?? 320,
      minHeight: meta.minHeight ?? spec.minHeight ?? 240,
    });

    const args = new Map<string, any>();
    if (rawArgs instanceof Map) for (const [k, v] of rawArgs) args.set(k, v);
    else if (rawArgs) for (const [k, v] of Object.entries(rawArgs)) args.set(k, v);

    // Anything opened with a file path counts as a recent document, whichever
    // app renders it (Notes and the IDE never went through `openPath`, so the
    // start menu's "Recent" list used to stay empty).
    const openedPath = args.get('path');
    if (typeof openedPath === 'string' && openedPath.startsWith('/')) this.touchRecent(openedPath);

    const interp = new Interpreter();
    let ui: UiInstance;
    const timers: any[] = [];

    const host: Host = {
      vfs: this.vfs,
      settings: this.settings,
      kernel: this,
      window: this.makeWindowHandle(win),
      appId: app.id,
      args,
      ui: this.uiBridge(),
      refresh: () => ui?.scheduleRefresh(),
      every: (ms: number, fn: any) => {
        const id = setInterval(() => {
          try {
            interp.callFunction(fn, []);
          } catch (e) {
            console.error(`[OSL:${app.id}:every]`, e);
          }
        }, ms);
        timers.push(id);
      },
      print: (s: string) => console.log(`[OSL:${app.id}]`, s),
      cwd: () => '/home/user',
    };

    const builtins = createBuiltins(interp, host);
    for (const [k, v] of Object.entries(builtins)) interp.globals.define(k, v);
    interp.print = (s: string) => console.log(`[OSL:${app.id}]`, s);
    interp.loader = (p: string) => (this.vfs.exists(p) && !this.vfs.isDir(p) ? this.vfs.read(p) : null);
    interp.modulePath = String(args.get('path') ?? '/home/user');

    ui = new UiInstance(win.body, interp, host);
    const inst: AppInstance = { win, interp, ui, timers };
    this.instances.set(win.id, inst);
    // Apps read win.size() on refresh, so a resize must repaint them:
    // that is what makes responsive layouts (basic ⇄ scientific) work.
    const resizeObserver = new ResizeObserver(() => ui.scheduleRefresh());
    resizeObserver.observe(win.el);
    win.onClose = () => {
      resizeObserver.disconnect();
      this.instances.delete(win.id);
      for (const t of timers) clearInterval(t);
      this.log('app', `close ${app.id}`);
    };
    this.log('app', `open ${app.id}`);

    const { oslSrc, omlSrc } = src;
    try {
      interp.run(oslSrc, interp.globals);
    } catch (e: any) {
      console.error(`[OSL:${app.id}]`, e);
      this.showAppError(win, e);
    }

    ui.onBeforeRefresh = () => {
      if (!interp.globals.has('onRefresh')) return;
      try {
        interp.callByName('onRefresh');
      } catch (e) {
        ui.reportError(e, 'onRefresh');
      }
    };

    try {
      ui.mount(omlSrc, interp.globals);
    } catch (e: any) {
      console.error(`[OML:${app.id}]`, e);
      this.showAppError(win, e);
    }

    this.shellUi?.scheduleRefresh();
  }

  private showAppError(win: ManagedWindow, err: any) {
    this.log('error', String(err?.message ?? err));
    const box = document.createElement('div');
    box.className = 'app-error';
    box.innerHTML = `<b>Script error</b><pre>${escapeHtml(String(err?.stack ?? err?.message ?? err))}</pre>`;
    win.body.prepend(box);
  }

  windows(): WindowInfo[] {
    return this.wm.list();
  }

  focusWindow(id: number) {
    this.wm.focus(id);
  }

  minimizeWindow(id: number) {
    const w = this.wm.get(id);
    if (w) this.wm.minimize(w);
  }

  closeWindow(id: number) {
    const w = this.wm.get(id);
    if (w) this.wm.close(w);
  }

  minimizeAll() {
    this.wm.minimizeAll();
  }

  apps(): AppInfo[] {
    return [...APPS, ...this.extraApps].filter((a) => !this.metaFor(a).hidden).map((a) => {
      const meta = this.metaFor(a);
      return { id: a.id, name: tr(meta.name), icon: meta.icon };
    });
  }

  /**
   * Menu bar slots an app defines with `fn menus():` in its OSL. The app owns
   * the content; the shell only decides where the slots land in the bar. Null
   * means the app has nothing to say and the standard items stand alone.
   */
  appMenus(appId: string): Map<string, any> | null {
    const inst = this.instanceForApp(appId);
    if (!inst || !inst.interp.globals.has('menus')) return null;
    try {
      const m = inst.interp.callByName('menus');
      return m instanceof Map ? m : null;
    } catch (e: any) {
      this.log('error', `menus() in ${appId}: ${String(e?.message ?? e)}`);
      return null;
    }
  }

  /** Dispatch a menu click back into the app that declared it. */
  runAppMenu(appId: string, actionId: string): boolean {
    const inst = this.instanceForApp(appId);
    if (!inst || !inst.interp.globals.has('menuAction')) return false;
    try {
      inst.interp.callByName('menuAction', [actionId]);
      return true;
    } catch (e: any) {
      this.log('error', `menuAction("${actionId}") in ${appId}: ${String(e?.message ?? e)}`);
      return false;
    }
  }

  /** Prefer the focused window; otherwise the most recently opened one. */
  private instanceForApp(appId: string): AppInstance | null {
    const all = [...this.instances.values()].filter((i) => i.win.appId === appId);
    if (!all.length) return null;
    return all.find((i) => i.win.id === this.wm.activeId) ?? all[all.length - 1];
  }

  /** Merged static app definition + /etc/apps.json overrides. */
  private metaFor(app: AppDef) {
    const m = this.appMeta.get(app.id) ?? {};
    return {
      name: typeof m.name === 'string' && m.name ? m.name : app.name,
      icon: typeof m.icon === 'string' && m.icon ? m.icon : app.icon,
      // Geometry is declared by the app's own <Window> element; apps.json
      // can override it per install. Both are optional here.
      width: Number(m.width) > 0 ? Number(m.width) : undefined,
      height: Number(m.height) > 0 ? Number(m.height) : undefined,
      minWidth: Number(m.minWidth) > 0 ? Number(m.minWidth) : undefined,
      minHeight: Number(m.minHeight) > 0 ? Number(m.minHeight) : undefined,
      hidden: m.hidden === undefined ? !!app.hidden : !!m.hidden,
    };
  }

  /**
   * The source pair the kernel will run: the editable copy in the VFS when it
   * exists, else the bundled string. Installed (and manifest-synced) first, so
   * a user edit in Files is never shadowed by the bundle.
   */
  /** Installs a system-owned file and remembers the shipped copy for compare. */
  private installSystem(path: string, content: string) {
    this.shippedFiles.set(path, content);
    return this.manifest.install(path, content);
  }

  private appSources(app: AppDef) {
    const oslPath = `/usr/share/apps/${app.id}/${app.id}.osl`;
    const omlPath = `/usr/share/apps/${app.id}/${app.id}.oml`;
    const synced = [
      this.installSystem(oslPath, app.osl),
      this.installSystem(omlPath, app.oml),
    ];
    if (synced.includes('updated') || synced.includes('created')) this.manifest.save();
    return {
      oslSrc: this.vfs.exists(oslPath) ? this.vfs.read(oslPath) : app.osl,
      omlSrc: this.vfs.exists(omlPath) ? this.vfs.read(omlPath) : app.oml,
    };
  }

  /**
   * /usr/share/icons/<name>.svg when the file system provides one, else null
   * so the bundled copy is used. Cached until the VFS changes.
   */
  private resolveIcon(name: string): string | null {
    const key = String(name ?? '');
    if (!key) return null;
    if (this.iconCache.has(key)) return this.iconCache.get(key) ?? null;
    let svg: string | null = null;
    try {
      const p = `/usr/share/icons/${key}.svg`;
      if (this.vfs.exists(p) && !this.vfs.isDir(p)) svg = this.vfs.read(p);
    } catch {
      svg = null;
    }
    this.iconCache.set(key, svg);
    return svg;
  }

  /** Reads /etc/apps.json, the editable application registry. */
  private loadAppRegistry() {
    this.appMeta.clear();
    this.extraApps = [];
    const p = '/etc/apps.json';
    if (!this.vfs.exists(p)) return;
    try {
      const data = JSON.parse(this.vfs.read(p));
      const list = Array.isArray(data) ? data : data?.apps;
      if (!Array.isArray(list)) return;
      // v1 copied the bundle's width/height/minWidth/minHeight into every entry,
      // so a stale /etc/apps.json silently pinned window sizes and masked every
      // change to registry.ts. v2 keeps only the fields a user really edits;
      // sizes fall back to the bundle unless an entry overrides them.
      if (!Array.isArray(data) && Number(data?.version ?? 1) < 2) {
        let changed = false;
        for (const entry of list) {
          if (!entry || !getApp(entry.id)) continue;
          for (const k of ['width', 'height', 'minWidth', 'minHeight']) {
            if (k in entry) {
              delete entry[k];
              changed = true;
            }
          }
        }
        if (changed) {
          data.version = 2;
          this.vfs.write(p, JSON.stringify(data, null, 2));
          this.log('info', 'apps.json: dropped bundled window sizes (they follow the build now)');
        }
      }
      for (const entry of list) {
        if (!entry || typeof entry.id !== 'string') continue;
        this.appMeta.set(entry.id, entry);
        // An entry that is not part of the bundle is a user-installed app: it
        // lives in /usr/share/apps/<id>/ and is loaded straight from the VFS.
        if (getApp(entry.id)) continue;
        const oslPath = `/usr/share/apps/${entry.id}/${entry.id}.osl`;
        const omlPath = `/usr/share/apps/${entry.id}/${entry.id}.oml`;
        if (!this.vfs.exists(oslPath) || !this.vfs.exists(omlPath)) {
          this.log('error', `apps.json: ${entry.id} has no source files`);
          continue;
        }
        this.extraApps.push({
          id: entry.id,
          name: typeof entry.name === 'string' && entry.name ? entry.name : entry.id,
          icon: typeof entry.icon === 'string' && entry.icon ? entry.icon : 'app-about',
          osl: this.vfs.read(oslPath),
          oml: this.vfs.read(omlPath),
        });
      }
    } catch (e: any) {
      this.log('error', `apps.json: ${e?.message ?? e}`);
    }
  }

  /** OSL `sys.reloadApps()`: re-reads the registry and repaints the shell. */
  reloadApps() {
    this.loadAppRegistry();
    this.iconCache.clear();
    for (const inst of this.instances.values()) inst.ui.scheduleRefresh();
    this.shellUi?.scheduleRefresh();
    return true;
  }

  /* --------------------------------------------------------------- script */

  /**
   * Runs OSL source in a throw-away interpreter and captures its output.
   * Used by the IDE's Run button and by tooling that needs a sandboxed run.
   *
   * `backend` pins the parse backend for this run only. Parsing happens up front
   * so its cost can be reported; `run()` then hits the AST cache, so the source
   * is not parsed twice.
   */
  runScript(source: string, path = '/home/user/unnamed.osl', backend?: string) {
    const lines: string[] = [];
    const fe = this.resolveFrontEnd(backend);
    const t0 = performance.now();
    try {
      // Warm the cache and time the front end in isolation. A parse error is
      // re-thrown by run() below with its usual decoration, so swallow it here.
      if (fe) parseCached(fe, source);
    } catch {
      /* reported by run() */
    }
    const parseMs = performance.now() - t0;

    const interp = new Interpreter({}, fe ? { frontEnd: fe } : {});
    const base = this.makeSystemHost();
    const host: Host = { ...base, print: (s: string) => lines.push(String(s)) };
    const builtins = createBuiltins(interp, host);
    for (const [k, v] of Object.entries(builtins)) interp.globals.define(k, v);
    interp.print = (s: string) => lines.push(String(s));
    // Scripts may import modules from the virtual file system.
    interp.loader = (p: string) => (this.vfs.exists(p) && !this.vfs.isDir(p) ? this.vfs.read(p) : null);
    const name = fe === this.oslFrontEnd ? 'osl' : 'ts';
    try {
      interp.run(source, interp.globals, path);
      return { ok: true, output: lines.join('\n'), error: '', parseMs, frontEnd: name };
    } catch (e: any) {
      const error = String(e?.message ?? e);
      this.log('error', error.split('\n')[0]);
      return { ok: false, output: lines.join('\n'), error, parseMs, frontEnd: name };
    }
  }

  /**
   * Picks the backend for one run. An explicit `"osl"` builds the self-hosted
   * parser on demand; anything else falls back to the session default.
   */
  private resolveFrontEnd(backend?: string): FrontEnd | null {
    if (backend === 'osl') {
      this.setFrontEnd('osl');
      return this.oslFrontEnd;
    }
    if (backend === 'ts') {
      return tsFrontEnd;
    }
    return frontEndKind() === 'osl' ? this.oslFrontEnd : null;
  }

  /* ------------------------------------------------------------- front end */

  /** The built OSL parser, once someone has asked for it. */
  private oslFrontEnd: FrontEnd | null = null;

  /** Parse backend newly created interpreters use: `"ts"` or `"osl"`. */
  frontEnd(): string {
    return frontEndKind();
  }

  /**
   * Switches the parse backend for everything built from now on.
   *
   * Building the OSL one is lazy and one-off: it boots `self/parser.osl` out of
   * the VFS, so an edit to that file is picked up next boot. Any failure — a
   * mistyped parser, a missing lexer — leaves the session on the host parser and
   * logs the reason, because a desktop that refuses to open windows is a worse
   * outcome than one that parses with the boring backend.
   */
  setFrontEnd(kind: string): string {
    if (kind !== 'osl') return setFrontEndKind('ts');
    if (!this.oslFrontEnd) {
      try {
        this.oslFrontEnd = createOslFrontEnd({
          path: '/usr/share/os/lib/self/parser.osl',
          loader: (p) => (this.vfs.exists(p) && !this.vfs.isDir(p) ? this.vfs.read(p) : null),
        });
        registerOslFrontEnd(this.oslFrontEnd);
      } catch (e: any) {
        this.log('error', `OSL 前端启动失败：${String(e?.message ?? e).split('\n')[0]}`);
        return setFrontEndKind('ts');
      }
    }
    return setFrontEndKind('osl');
  }

  /* ------------------------------------------------------------- backend */

  /** 执行后端：`"interp"` 逐节点解释，`"compile"` 先编成 JS。 */
  backend(): string {
    return backendKind();
  }

  /**
   * 切换执行后端，只影响之后新建的解释器。
   *
   * 编译后端是 C1 的产物：语义靠 tests/compiler.ts 的差分测试保证，
   * 默认不开。切过去以后现有窗口还按解释执行，刷新页面就回到默认。
   */
  setBackend(kind: string): string {
    if (kind !== 'compile') return setBackendKind('interp');
    installCompiler();
    return setBackendKind('compile');
  }

  /* --------------------------------------------------------------- logging */

  log(level: string, message: string) {
    this.logEntries.push({ id: ++this.logSeq, time: Date.now(), level, message: String(message) });
    if (this.logEntries.length > 400) this.logEntries.splice(0, this.logEntries.length - 400);
  }

  logs(limit = 200) {
    return this.logEntries.slice(-Math.max(1, limit));
  }

  clearLogs() {
    this.logEntries = [];
  }

  /* ------------------------------------------------------- notifications */

  notify(title: string, body: string, icon = 'info') {
    this.log('notice', `${title}: ${body}`);
    if (!this.settings.get('notifications')) return;
    const id = ++this.notifSeq;
    this.notifs.push({ id, title, body, icon });
    if (this.notifs.length > 4) this.notifs.shift();
    this.notifLog.unshift({ id, title, body, icon, at: Date.now() });
    if (this.notifLog.length > 60) this.notifLog.length = 60;
    this.chime(icon === 'alert' || icon === 'error' ? 'error' : 'notice');
    this.shellUi?.scheduleRefresh();
    setTimeout(() => this.dismissNotification(id), 5600);
  }

  notifications() {
    return this.notifs.map((n) => ({ ...n }));
  }

  /** Newest first; `at` lets the shell show when it arrived. */
  notificationHistory() {
    return this.notifLog.map((n) => ({ ...n }));
  }

  /** Removes one entry from the history as well as its banner. */
  deleteNotification(id: number) {
    const before = this.notifLog.length;
    this.notifLog = this.notifLog.filter((n) => n.id !== id);
    this.notifs = this.notifs.filter((n) => n.id !== id);
    if (this.notifLog.length !== before) this.shellUi?.scheduleRefresh();
  }

  clearNotificationHistory() {
    this.notifLog = [];
    this.notifs = [];
    this.shellUi?.scheduleRefresh();
  }

  dismissNotification(id: number) {
    const before = this.notifs.length;
    this.notifs = this.notifs.filter((n) => n.id !== id);
    if (this.notifs.length !== before) this.shellUi?.scheduleRefresh();
  }

  /* -------------------------------------------------------------- recent */

  private loadRecent() {
    try {
      this.recentList = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    } catch {
      this.recentList = [];
    }
  }

  touchRecent(path: string) {
    this.recentList = this.recentList.filter((r) => r.path !== path);
    this.recentList.unshift({ name: basename(path), path });
    this.recentList = this.recentList.slice(0, 8);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(this.recentList));
    } catch {
      /* ignore */
    }
    this.shellUi?.scheduleRefresh();
  }

  recent() {
    return [...this.recentList];
  }

  openPath(path: string) {
    if (!this.vfs.exists(path)) {
      this.notify(this.brand().NAME, `No such file: ${path}`, 'alert');
      return;
    }
    if (this.vfs.isDir(path)) {
      this.open('files', { path });
      return;
    }
    // A .desktop file is a shortcut: its content is an application id.
    if (/\.desktop$/i.test(path)) {
      const appId = this.vfs.read(path).trim();
      if (this.appDef(appId)) {
        this.open(appId);
        return;
      }
      this.notify(this.brand().NAME, `Broken shortcut: ${path}`, 'alert');
      return;
    }
    this.touchRecent(path);
    // Images get the dedicated viewer; everything else opens as text.
    if (IMAGE_RE.test(path)) {
      const args: Record<string, any> = { path };
      // Source SVGs live as text, so hand the viewer a properly encoded data
      // URL instead of making it build one by hand.
      if (/\.svg$/i.test(path)) {
        const raw = this.vfs.read(path);
        if (raw && !/^data:/i.test(raw)) {
          args.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(raw);
        }
      }
      this.open('viewer', args);
      return;
    }
    this.open('notes', { path });
  }

  /* --------------------------------------------------------------- system */

  uptime() {
    return Date.now() - this.bootTime;
  }

  /** Identity of this install, read from /usr/share/os/brand.osl. */
  brand(): BrandInfo {
    if (this.brandCache) return this.brandCache;
    const source = this.vfs.exists('/usr/share/os/brand.osl')
      ? this.vfs.read('/usr/share/os/brand.osl')
      : brandOsl;
    this.brandCache = parseBrand(source);
    return this.brandCache;
  }

  version() {
    const b = this.brand();
    return `${b.VERSION} (${b.CODENAME})`;
  }

  /** The copy this bundle ships for a system file ('' when it is not ours). */
  shippedFile(path: string): string {
    return this.shippedFiles.get(path) ?? '';
  }

  /**
   * State of a system-owned file:
   *  - ''               not a system file
   *  - 'missing'        deleted
   *  - 'stock'          identical to the shipped copy
   *  - 'edited'         user changed it, bundle unchanged
   *  - 'outdated'       untouched, but the bundle has a newer copy
   *  - 'edited-outdated' both sides changed
   */
  systemFileState(path: string): string {
    const shipped = this.shippedFiles.get(path);
    if (shipped === undefined) return '';
    if (!this.vfs.exists(path) || this.vfs.isDir(path)) return 'missing';
    const current = this.vfs.read(path);
    if (current === shipped) return 'stock';
    const recorded = this.manifest.recordedHash(path);
    const bundleIsNewer = recorded !== undefined && recorded !== contentHash(shipped);
    if (recorded !== undefined && recorded === contentHash(current)) return bundleIsNewer ? 'outdated' : 'stock';
    return bundleIsNewer ? 'edited-outdated' : 'edited';
  }

  /** Replaces a file with the shipped copy, on the user's explicit request. */
  restoreSystemFile(path: string): boolean {
    const shipped = this.shippedFiles.get(path);
    if (shipped === undefined) return false;
    this.manifest.adopt(path, shipped);
    for (const inst of this.instances.values()) inst.ui.scheduleRefresh();
    return true;
  }

  /**
   * Build number: the seed epoch this install was mirrored from. Comparable to
   * a Windows release tag (22H2) — it moves whenever the shipped system
   * sources change, so two "1.1 (Origin)" installs can still be told apart.
   */
  build() {
    try {
      const id = this.vfs.read('/etc/apps-seed').trim();
      return id || '0';
    } catch {
      return '0';
    }
  }

  lock() {
    if (this.lockEl) return;
    const el = document.createElement('div');
    el.className = 'lock-screen';
    // Reuse the desktop wallpaper behind a frosted veil, like Windows/macOS.
    const shell = document.querySelector('.shell') as HTMLElement | null;
    const bg = shell ? getComputedStyle(shell).backgroundImage : '';
    if (bg && bg !== 'none') {
      el.style.backgroundImage = bg;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
    }
    const veil = document.createElement('div');
    veil.className = 'lock-veil';
    const time = document.createElement('div');
    time.className = 'lock-time';
    const date = document.createElement('div');
    date.className = 'lock-date';
    const user = document.createElement('div');
    user.className = 'lock-user';
    const avatar = document.createElement('div');
    avatar.className = 'lock-avatar';
    avatar.textContent = String(this.settings.get('user') ?? 'origin').slice(0, 1).toUpperCase();
    const name = document.createElement('div');
    name.className = 'lock-name';
    name.textContent = this.settings.get('user') ?? 'origin';
    user.append(avatar, name);
    const hint = document.createElement('div');
    hint.className = 'lock-hint';
    hint.textContent = 'Click anywhere or press any key to unlock';
    el.append(veil, time, date, user, hint);
    document.body.appendChild(el);
    this.lockEl = el;

    const update = () => {
      time.textContent = formatTime(Date.now(), this.settings.get('clock24') ? 'HH:mm' : 'hh:mm');
      date.textContent = formatTime(Date.now(), 'dddd, MMMM d');
    };
    update();
    const timer = setInterval(update, 1000);

    const unlock = () => {
      clearInterval(timer);
      el.remove();
      this.lockEl = null;
      document.removeEventListener('keydown', unlock);
      el.removeEventListener('click', unlock);
    };
    setTimeout(() => {
      document.addEventListener('keydown', unlock);
      el.addEventListener('click', unlock);
    }, 250);
  }

  power(mode: string) {
    const el = document.createElement('div');
    el.className = 'lock-screen';
    el.innerHTML = `
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
        <circle cx="31" cy="33" r="16" stroke="#5aa9ff" stroke-width="6"/>
        <circle cx="46" cy="18" r="5" fill="#8b7cff"/>
      </svg>
      <div style="font-size:15px;letter-spacing:.1em;color:#8b98b8">${mode === 'off' ? 'SHUTTING DOWN' : 'RESTARTING'}</div>
      <div style="font-size:11px;color:#4d5a75">${mode === 'off' ? 'Click to power on again' : 'Back in a moment…'}</div>
    `;
    document.body.appendChild(el);
    if (mode === 'off') {
      setTimeout(() => {
        el.addEventListener('click', () => location.reload());
      }, 1400);
    } else {
      setTimeout(() => location.reload(), 1500);
    }
  }

  factoryReset() {
    void this.vfs.reset().then(() => {
      this.notify(this.brand().NAME, 'File system restored to factory defaults.', 'check');
      setTimeout(() => location.reload(), 900);
    });
  }

  /* ---------------------------------------------------------------- hosts */

  private uiBridge(): UiBridge {
    return {
      alert: (message, title) => this.overlays.alert(message, title ?? this.brand().NAME),
      confirm: (message, onOk, title) => this.overlays.confirm(message, onOk, title),
      prompt: (title, value, onOk) => this.overlays.prompt(title, value, onOk),
      toast: (message, icon) => this.notify(this.brand().NAME, message, icon ?? 'check'),
      menu: (items, onPick, x, y, keep) => this.overlays.menu(items, onPick, x, y, keep),
      // Wallpaper / avatar picking runs through the OS file browser instead of
      // the browser's native file dialog.
      chooseImage: (onPick) => this.overlays.pickImage(onPick),
    };
  }

  /**
   * Mirrors the system sources into the VFS so Files can browse them:
   * app sources, the shell itself, dialogs and the language catalogues.
   */
  private seedSystemFiles() {
    const marker = '/etc/apps-seed';
    // Which build seeded this install. Informational: freshness is decided per
    // file by the manifest, so this value never authorises an overwrite.
    this.manifest.load();
    for (const d of [
      '/usr',
      '/usr/share',
      '/usr/share/applications',
      '/usr/share/apps',
      '/usr/share/os',
      '/usr/share/os/lib',
      '/usr/share/i18n',
      '/usr/share/icons',
    ]) {
      this.vfs.mkdir(d, true, true);
    }
    for (const app of APPS) {
      const dir = `/usr/share/apps/${app.id}`;
      this.vfs.mkdir(dir, true, true);
      this.installSystem(`${dir}/${app.id}.osl`, app.osl);
      this.installSystem(`${dir}/${app.id}.oml`, app.oml);
      // app.json is metadata the user may tune, so it is created once.
      if (!this.vfs.exists(`${dir}/app.json`)) this.vfs.write(
        `${dir}/app.json`,
        JSON.stringify(
          {
            id: app.id,
            name: app.name,
            icon: app.icon,
            hidden: !!app.hidden,
          },
          null,
          2,
        ),
      );
      this.installSystem(`/usr/share/applications/${app.id}.desktop`, `${app.id}\n`);
    }
    // The editable app registry. Kept if it already exists so user edits survive.
    if (!this.vfs.exists('/etc/apps.json')) {
      this.vfs.write(
        '/etc/apps.json',
        JSON.stringify(
          {
            version: 2,
            note: 'Application registry. name/icon/hidden (and width/height for apps you add) can be overridden; call sys.reloadApps() after editing.',
            apps: APPS.map((a) => ({
              id: a.id,
              name: a.name,
              icon: a.icon,
              hidden: !!a.hidden,
            })),
          },
          null,
          2,
        ),
      );
    }
    this.installSystem(
      '/usr/share/apps/README.md',
      `# System applications\n\nEvery built-in app lives here as a pair of files:\n\n- \`<app>.oml\` — the interface, described in OML\n- \`<app>.osl\` — the behaviour, written in OSL\n\nLaunch entries live in \`/usr/share/applications/*.desktop\`.\nThe kernel runs these copies, so an edit here changes the running app after\na refresh; the manifest in \`/etc/system-manifest.json\` keeps your edits safe\nacross upgrades.\n`,
    );
    // The shell is just another pair of OSL/OML files.
    this.installSystem('/usr/share/os/shell.osl', shellOsl);
    this.installSystem('/usr/share/os/shell.oml', shellOml);
    this.installSystem('/usr/share/os/dialog.oml', dialogOml);
    this.installSystem('/usr/share/os/menu.oml', menuOml);
    // The Markdown reader is a library, not an app: Notes, Preview and the
    // manual all import this one file.
    this.installSystem('/usr/share/os/lib/markdown.osl', markdownOsl);
    // The bootstrap front end: lexer.osl and parser.osl are ordinary OSL
    // programs, so they belong with the system content — editable, and a
    // refresh picks up an edit. The read-only mirror in /usr/src holds a copy
    // too; this is the one the kernel can actually run.
    const selfDir = '/usr/share/os/lib/self';
    this.vfs.mkdir(selfDir, true, true);
    for (const f of hostSources()) {
      if (!f.path.startsWith('/usr/src/osl/self/')) continue;
      const rel = f.path.slice('/usr/src/osl/self/'.length);
      if (rel.includes('/')) continue;
      this.installSystem(`${selfDir}/${rel}`, f.content);
    }
    // The identity file: name, version and codename in one editable place.
    this.installSystem('/usr/share/os/brand.osl', brandOsl);
    this.installSystem(
      '/usr/share/os/README.md',
      `# System sources\n\n- \`shell.osl\` / \`shell.oml\` — the desktop, taskbar and dock\n- \`dialog.oml\` / \`menu.oml\` — dialogs and context menus\n- \`lib/markdown.osl\` — the Markdown reader shared by Notes, Preview and Docs\n- \`/usr/share/apps/<id>/\` — one folder per application\n- \`/usr/share/icons/*.svg\` — every icon, editable and overridable\n- \`/usr/share/i18n/*.json\` — UI translations\n\nUse \`i18n.reload()\` in OSL to re-read the catalogues after editing them.\n\n## Upgrading\n\nThe kernel installs these files and records their hashes in\n\`/etc/system-manifest.json\`. On boot an untouched file is refreshed from\nthe bundle, while a file you edited is left alone — so local changes survive\nan upgrade. Delete a file to get the shipped copy back.\n`,
    );
    // The user's own stylesheet. Loaded after every shipped sheet, so an
    // override wins on equal specificity without `!important` and without
    // editing files the bundle owns. Deleting it reverts to stock.
    this.installSystem(USER_CSS_PATH, USER_CSS_TEMPLATE);
    // Never clobber translations a user may have edited by hand.
    for (const lang of ['en', 'zh'] as Lang[]) {
      const p = `/usr/share/i18n/${lang}.json`;
      if (!this.vfs.exists(p)) this.vfs.write(p, catalogJson(lang));
    }
    // The icon set itself: every glyph is a normal SVG file, editable in Files
    // and overridable per install. Like the app sources it is owned by the
    // system, so a seed-version bump refreshes it.
    for (const [name, svg] of Object.entries(bundledIcons())) {
      this.installSystem(`/usr/share/icons/${name}.svg`, svg);
    }
    // 1.1.9 briefly mirrored the stylesheets here; an OS that only interprets
    // OSL/OML has no use for them, so drop the folder again.
    if (this.vfs.exists('/usr/share/os/styles')) this.vfs.remove('/usr/share/os/styles');
    this.installSystem(
      '/usr/share/icons/README.md',
      '# Icons\n\n' +
        'Every icon is an SVG named after its icon id. `iconSvg()` prefers this\n' +
        'folder over the copy built into the bundle, so editing a file here\n' +
        'changes the icon everywhere after a refresh.\n\n' +
        '## Binding an icon to an application\n\n' +
        '1. Drop `my-icon.svg` into this folder.\n' +
        '2. Set `"icon": "my-icon"` for the app in `/etc/apps.json`\n' +
        '   (or in `/usr/share/apps/<id>/app.json`).\n' +
        '3. Run `sys.reloadApps()` in a script, or reload the page.\n\n' +
        'The same id works anywhere an icon name is accepted: desktop shortcuts,\n' +
        'notifications, window titles, `.desktop` entries.\n',
    );
    // The language reference: plain markdown, editable from Files and read by
    // the Language Docs app.
    this.vfs.mkdir('/usr/share/doc', true, true);
    const docs: Array<[string, string]> = [
      ['osl.md', docOslEn],
      ['osl.zh.md', docOslZh],
      ['oml.md', docOmlEn],
      ['oml.zh.md', docOmlZh],
      ['apps.md', docAppsEn],
      ['apps.zh.md', docAppsZh],
    ];
    for (const [name, text] of docs) this.installSystem(`/usr/share/doc/${name}`, text);

    // A copy-me template for user applications (see /usr/share/doc/apps.md).
    this.vfs.mkdir('/usr/share/apps/hello', true, true);
    this.installSystem('/usr/share/apps/hello/hello.osl', helloOsl);
    this.installSystem('/usr/share/apps/hello/hello.oml', helloOml);
    if (!this.vfs.exists('/usr/share/apps/hello/app.json')) this.vfs.write(
      '/usr/share/apps/hello/app.json',
      JSON.stringify(
        { id: 'hello', name: 'Hello', icon: 'sparkles' },
        null,
        2,
      ),
    );
    this.installSystem('/usr/share/applications/hello.desktop', 'hello\n');
    this.ensureDemoApp();

    // The host layer: the TypeScript and CSS that run the desktop, mirrored
    // for reading. Surfaced last so the running system content is in place
    // first; nothing here is interpreted at runtime.
    this.seedHostSources();

    this.manifest.save();
    this.vfs.write(marker, BUILD);
  }

  /**
   * Mirrors `src/` into `/usr/src` so the part of the system that is not
   * written in OSL/OML is still browsable from inside the system.
   *
   * Read-only by nature, not by permission: TypeScript and CSS are compiled
   * into the bundle before boot, so there is no interpreter that could pick up
   * an edit. See `sources.ts` and `/usr/src/README.md`.
   */
  private seedHostSources() {
    const files = hostSources();
    this.vfs.mkdir('/usr/src', true, true);
    for (const dir of hostSourceDirs(files)) this.vfs.mkdir(dir, true, true);
    for (const file of files) this.installSystem(file.path, file.content);
    this.installSystem('/usr/src/README.md', HOST_SOURCE_README);
  }

  /**
   * /etc/apps.json survives upgrades, so an install created before the tutorial
   * app existed needs the entry appended once. Anything unparsable is left
   * untouched.
   */
  private ensureDemoApp() {
    const p = '/etc/apps.json';
    if (!this.vfs.exists(p)) return;
    try {
      const data = JSON.parse(this.vfs.read(p));
      const list: any[] = Array.isArray(data) ? data : data?.apps;
      if (!Array.isArray(list)) return;
      if (list.some((e) => e && e.id === 'hello')) return;
      list.push({
        id: 'hello',
        name: 'Hello',
        icon: 'sparkles',
        width: 560,
        height: 470,
        minWidth: 420,
        minHeight: 360,
      });
      this.vfs.write(p, JSON.stringify(Array.isArray(data) ? list : { ...data, apps: list }, null, 2));
    } catch {
      /* a hand-edited registry that does not parse is left alone */
    }
  }

  /** Loads /usr/share/i18n/*.json over the bundled catalogues. */
  private loadCatalogs() {
    for (const lang of ['en', 'zh'] as Lang[]) {
      const p = `/usr/share/i18n/${lang}.json`;
      if (!this.vfs.exists(p)) continue;
      try {
        const data = JSON.parse(this.vfs.read(p));
        // Merge over the bundled catalogue: installs created before a new key
        // was added still get the new translation instead of the raw English id.
        if (data && typeof data === 'object' && !Array.isArray(data)) setCatalog(lang, { ...catalogFor(lang), ...data });
      } catch (e: any) {
        this.log('error', `i18n ${lang}: ${e?.message ?? e}`);
      }
    }
  }

  /** OSL `i18n.reload()`: re-reads the VFS catalogues and repaints the UI. */
  reloadI18n() {
    this.loadCatalogs();
    for (const inst of this.instances.values()) inst.ui.scheduleRefresh();
    this.shellUi?.scheduleRefresh();
    return true;
  }

  private makeWindowHandle(win: ManagedWindow): WindowHandle {
    return {
      id: win.id,
      setTitle: (t) => this.wm.setTitle(win, t),
      close: () => this.wm.close(win),
      minimize: () => this.wm.minimize(win),
      maximize: () => this.wm.maximize(win),
      restore: () => this.wm.restore(win),
      toggleMax: () => this.wm.toggleMax(win),
      setSize: (w, h) => this.wm.setSize(win, w, h),
      move: (x, y) => this.wm.move(win, x, y),
      center: () => this.wm.center(win),
      toggleFullscreen: () => this.wm.toggleFullscreen(win),
      isFullscreen: () => win.fullscreen,
      isMaximized: () => win.maximized,
      // Read the element, not the stored rect: maximised and full-screen
      // windows are laid out with CSS (position: fixed), so `win.rect` still
      // holds the pre-maximise size and responsive apps never see the change.
      size: () => {
        const r = win.el.getBoundingClientRect();
        return { width: Math.round(r.width), height: Math.round(r.height) };
      },
    };
  }

  private makeSystemHost(): Host {
    const dummy: WindowHandle = {
      id: 0,
      setTitle: () => {},
      close: () => {},
      minimize: () => {},
      maximize: () => {},
      restore: () => {},
      toggleMax: () => {},
      setSize: () => {},
      move: () => {},
      center: () => {},
      toggleFullscreen: () => {},
      isFullscreen: () => false,
      isMaximized: () => false,
      size: () => ({ width: 0, height: 0 }),
    };
    const host: Host = {
      vfs: this.vfs,
      settings: this.settings,
      kernel: this,
      window: dummy,
      appId: 'system',
      args: new Map(),
      ui: {
        alert: (m, t) => this.overlays.alert(m, t),
        confirm: (m, cb, t) => this.overlays.confirm(m, cb, t),
        prompt: (t, v, cb) => this.overlays.prompt(t, v, cb),
        toast: (m, i) => this.notify(this.brand().NAME, m, i),
        menu: (items, cb, x, y, keep) => this.overlays.menu(items, cb, x, y, keep),
        chooseImage: (onPick) => this.uiBridge().chooseImage(onPick),
      },
      refresh: () => {},
      every: () => {},
      print: (s) => console.log('[OSL:system]', s),
      cwd: () => '/home/user',
    };
    this.sysHost = host;
    return host;
  }

  /* ------------------------------------------------------------ shortcuts */

  private installShortcuts() {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      const mod = e.metaKey || e.ctrlKey;

      if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        this.cycleWithSwitcher(e.shiftKey);
        return;
      }
      if (e.altKey && e.key === 'F4') {
        e.preventDefault();
        if (this.wm.activeId) this.closeWindow(this.wm.activeId);
        return;
      }
      if (mod && e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        this.open('terminal');
        return;
      }
      if (mod && e.altKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        this.open('ide');
        return;
      }
      if (e.altKey && e.key === 'F2') {
        e.preventDefault();
        this.open('run');
        return;
      }
      if (mod && e.code === 'Space' && !typing) {
        e.preventDefault();
        this.toggleStart();
        return;
      }
      if (mod && !e.shiftKey && (e.key === 'm' || e.key === 'M') && !typing) {
        e.preventDefault();
        if (this.wm.activeId) this.minimizeWindow(this.wm.activeId);
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        this.open('settings');
        return;
      }
      if (mod && !e.shiftKey && (e.key === 'w' || e.key === 'W') && !typing) {
        e.preventDefault();
        if (this.wm.activeId) this.closeWindow(this.wm.activeId);
        return;
      }
      if (e.key === 'Escape') {
        try {
          this.shellInterp?.callByName('closeMenus');
        } catch {
          /* ignore */
        }
        this.wm.exitFullscreenActive();
      }
    });

    window.addEventListener('resize', () => this.shellUi?.scheduleRefresh());
  }

  /* -------------------------------------------------- alt-tab switcher */

  private switcherEl: HTMLElement | null = null;
  private switcherList: ManagedWindow[] = [];
  private switcherIndex = 0;

  /** Alt+Tab: hold Alt to browse, release to commit (Windows/macOS style). */
  private cycleWithSwitcher(back: boolean) {
    const visible = this.wm.windows.filter((w) => !w.minimized);
    if (visible.length < 2) {
      this.wm.cycle(back);
      return;
    }
    if (!this.switcherEl) {
      this.switcherList = visible;
      const idx = visible.findIndex((w) => w.id === this.wm.activeId);
      const step = back ? -1 : 1;
      this.switcherIndex = (idx + step + visible.length) % visible.length;
      this.mountSwitcher();
      window.addEventListener('keyup', this.onSwitcherKeyUp);
      return;
    }
    const step = (back ? -1 : 1) * 1;
    this.switcherIndex = (this.switcherIndex + step + this.switcherList.length) % this.switcherList.length;
    this.paintSwitcher();
  }

  private onSwitcherKeyUp = (e: KeyboardEvent) => {
    if (!this.switcherEl) return;
    if (e.key === 'Alt' || e.key === 'Meta') this.commitSwitcher();
  };

  private mountSwitcher() {
    const el = document.createElement('div');
    el.className = 'switcher';
    el.innerHTML = this.switcherList
      .map((w, i) => {
        const title = (w.title || 'Window').replace(/&/g, '&amp;').replace(/</g, '&lt;');
        return `<div class="sw-item${i === this.switcherIndex ? ' active' : ''}" data-i="${i}">
          ${iconSvg(w.icon || 'app-about')}<span>${title}</span></div>`;
      })
      .join('');
    el.addEventListener('mousedown', (ev) => {
      const item = (ev.target as HTMLElement).closest('.sw-item') as HTMLElement | null;
      if (item) this.switcherIndex = Number(item.dataset.i);
      this.commitSwitcher();
    });
    document.body.appendChild(el);
    this.switcherEl = el;
  }

  private paintSwitcher() {
    if (!this.switcherEl) return;
    const items = this.switcherEl.querySelectorAll('.sw-item');
    items.forEach((n, i) => n.classList.toggle('active', i === this.switcherIndex));
  }

  private commitSwitcher() {
    const target = this.switcherList[this.switcherIndex];
    window.removeEventListener('keyup', this.onSwitcherKeyUp);
    this.switcherEl?.remove();
    this.switcherEl = null;
    this.switcherList = [];
    if (target) this.wm.focus(target);
  }

  private toggleStart() {
    try {
      this.shellInterp?.callByName('toggleStart');
    } catch (e) {
      console.error(e);
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function appIcon(name: string): string {
  return iconSvg(name);
}
