/**
 * Oriel System — boot entry point.
 */
import './styles/base.css';
import './styles/shell.css';
import './styles/apps.css';
import './styles/terminal.css';

import { Vfs } from './core/fs';
import { settings } from './core/settings';
import { cloud } from './core/cloud';
import { Kernel } from './core/kernel';
import { t } from './i18n';
import { installDockMagnify } from './ui/dock-magnify';
import { installDockDrag } from './ui/dock-drag';
import { installTaskbarDrag } from './ui/taskbar-drag';
import { installPreviewScroll } from './ui/preview-scroll';

async function main() {
  settings.load();
  const vfs = new Vfs();
  await vfs.init();
  cloud.bind(vfs, settings);

  const kernel = new Kernel(vfs, settings);
  const root = document.getElementById('root')!;
  await kernel.boot(root);

  settings.onChange(() => kernel.shellUi?.scheduleRefresh());
  installDockMagnify(root);
  installDockDrag(root, (order) => settings.set('dockPinned', order));
  installTaskbarDrag(root, (order) => settings.set('pinned', order));
  installPreviewScroll(root);

  const boot = document.getElementById('boot');
  if (boot) {
    boot.classList.add('done');
    setTimeout(() => boot.remove(), 700);
  }

  // expose for debugging and for the in-page test harness
  (window as any).OS = { kernel, vfs, settings };
  // `OS` stays as the historical alias — scripts and the docs use it.
  (window as any).Oriel = (window as any).OS;

  const brand = kernel.brand();
  const firstRun = !localStorage.getItem('os.seen');
  const lastVersion = localStorage.getItem('os.version');
  if (firstRun) {
    localStorage.setItem('os.seen', '1');
    setTimeout(() => kernel.open('notes', { path: '/home/user/Documents/welcome.md' }), 450);
    setTimeout(
      () => kernel.notify(t('Welcome to Oriel'), t('Press Ctrl+Space for the start menu, or open Terminal and run fastfetch.'), 'sparkles'),
      1500,
    );
  } else if (lastVersion && lastVersion !== brand.VERSION) {
    // The only honest source of an "update": the version recorded on the last
    // run, compared with the one on disk now. Nothing here talks to a network,
    // and saying "welcome back" on every reload just filled the notification
    // list with copies of itself.
    setTimeout(
      () =>
        kernel.notify(
          `${brand.FULL_NAME} ${brand.VERSION} (${brand.CODENAME})`,
          t('Updated from {0}.', lastVersion),
          'app-about',
        ),
      900,
    );
  }
  localStorage.setItem('os.version', brand.VERSION);
}

main().catch((err) => {
  console.error(err);
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = `
      <div class="fatal">
        <h1>Oriel failed to start</h1>
        <pre>${String(err?.stack ?? err?.message ?? err)}</pre>
      </div>`;
  }
  document.getElementById('boot')?.classList.add('done');
});
