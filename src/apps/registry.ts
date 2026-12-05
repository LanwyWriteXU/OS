/**
 * Application registry. Each app is a pair of files: an OML interface and an
 * OSL script. The kernel mounts them into a window.
 */
import filesOml from './files/files.oml?raw';
import filesOsl from './files/files.osl?raw';
import editorOml from './editor/editor.oml?raw';
import editorOsl from './editor/editor.osl?raw';
import terminalOml from './terminal/terminal.oml?raw';
import terminalOsl from './terminal/terminal.osl?raw';
import settingsOml from './settings/settings.oml?raw';
import settingsOsl from './settings/settings.osl?raw';
import aboutOml from './about/about.oml?raw';
import aboutOsl from './about/about.osl?raw';
import calculatorOml from './calculator/calculator.oml?raw';
import calculatorOsl from './calculator/calculator.osl?raw';
import notesOml from './notes/notes.oml?raw';
import notesOsl from './notes/notes.osl?raw';
import calendarOml from './calendar/calendar.oml?raw';
import calendarOsl from './calendar/calendar.osl?raw';
import monitorOml from './monitor/monitor.oml?raw';
import monitorOsl from './monitor/monitor.osl?raw';
import ideOml from './ide/ide.oml?raw';
import ideOsl from './ide/ide.osl?raw';
import tasksOml from './tasks/tasks.oml?raw';
import tasksOsl from './tasks/tasks.osl?raw';
import clockOml from './clock/clock.oml?raw';
import clockOsl from './clock/clock.osl?raw';
import previewOml from './preview/preview.oml?raw';
import previewOsl from './preview/preview.osl?raw';
import viewerOml from './viewer/viewer.oml?raw';
import viewerOsl from './viewer/viewer.osl?raw';
import docsOml from './docs/docs.oml?raw';
import docsOsl from './docs/docs.osl?raw';
import logsOml from './logs/logs.oml?raw';
import logsOsl from './logs/logs.osl?raw';
import runOml from './run/run.oml?raw';
import runOsl from './run/run.osl?raw';

export interface AppDef {
  id: string;
  name: string;
  icon: string;
  oml: string;
  osl: string;
  /** Hidden from the launcher, dock and taskbar defaults (e.g. Run). */
  hidden?: boolean;
}

export const APPS: AppDef[] = [
  { id: 'files', name: 'File Manager', icon: 'app-files', oml: filesOml, osl: filesOsl },
  { id: 'terminal', name: 'Terminal', icon: 'app-terminal', oml: terminalOml, osl: terminalOsl },
  { id: 'editor', name: 'Editor', icon: 'app-editor', oml: editorOml, osl: editorOsl, hidden: true },
  { id: 'ide', name: 'IDE', icon: 'app-ide', oml: ideOml, osl: ideOsl },
  { id: 'notes', name: 'Notes', icon: 'app-notes', oml: notesOml, osl: notesOsl },
  { id: 'tasks', name: 'Tasks', icon: 'app-tasks', oml: tasksOml, osl: tasksOsl },
  { id: 'calendar', name: 'Calendar', icon: 'app-calendar', oml: calendarOml, osl: calendarOsl },
  { id: 'clock', name: 'Clock', icon: 'app-clock', oml: clockOml, osl: clockOsl },
  { id: 'preview', name: 'Preview', icon: 'app-preview', oml: previewOml, osl: previewOsl, hidden: true },
  { id: 'viewer', name: 'Image Viewer', icon: 'app-image', oml: viewerOml, osl: viewerOsl },
  { id: 'docs', name: 'Language Docs', icon: 'app-docs', oml: docsOml, osl: docsOsl },
  { id: 'monitor', name: 'Monitor', icon: 'app-monitor', oml: monitorOml, osl: monitorOsl },
  { id: 'logs', name: 'Logs', icon: 'app-logs', oml: logsOml, osl: logsOsl },
  { id: 'settings', name: 'Settings', icon: 'app-settings', oml: settingsOml, osl: settingsOsl },
  { id: 'calculator', name: 'Calculator', icon: 'app-calc', oml: calculatorOml, osl: calculatorOsl },
  { id: 'about', name: 'About', icon: 'app-about', oml: aboutOml, osl: aboutOsl },
  { id: 'run', name: 'Run', icon: 'command', oml: runOml, osl: runOsl, hidden: true },
];

export function getApp(id: string): AppDef | undefined {
  return APPS.find((a) => a.id === id);
}
