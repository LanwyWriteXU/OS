/**
 * SystemManifest 验收：升级策略必须是"用户改动永远优先"。
 *
 * 运行：
 *   ./node_modules/.bin/esbuild tests/manifest.ts --bundle --platform=node \
 *     --format=cjs --outfile=.tmp/manifest.cjs
 *   node .tmp/manifest.cjs
 *
 * 失败时进程退出码为 1。
 */
import { SystemManifest } from '../src/core/manifest';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) fails++;
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? '  ' + extra : ''}`);
};

/** The four VFS calls SystemManifest actually makes. */
class FakeVfs {
  files = new Map<string, string>();
  exists(p: string) {
    return this.files.has(p);
  }
  read(p: string) {
    const v = this.files.get(p);
    if (v === undefined) throw new Error(`ENOENT ${p}`);
    return v;
  }
  write(p: string, content: string) {
    this.files.set(p, content);
  }
}

const MANIFEST = '/etc/system-manifest.json';
const FILE = '/usr/share/os/shell.osl';

// 1. missing -> created
{
  const vfs = new FakeVfs();
  const m = new SystemManifest(vfs as any);
  m.load();
  ok('missing file is created', m.install(FILE, 'v1') === 'created');
  ok('content written', vfs.read(FILE) === 'v1');
}

// 2. identical -> same, no rewrite
{
  const vfs = new FakeVfs();
  const m = new SystemManifest(vfs as any);
  m.load();
  m.install(FILE, 'v1');
  ok('identical content is a no-op', m.install(FILE, 'v1') === 'same');
}

// 3. untouched file follows a new build
{
  const vfs = new FakeVfs();
  const m = new SystemManifest(vfs as any);
  m.load();
  m.install(FILE, 'v1');
  ok('untouched file upgrades', m.install(FILE, 'v2') === 'updated');
  ok('upgrade wrote the new build', vfs.read(FILE) === 'v2');
}

// 4. a hand edit survives, even when the shipped content changes
{
  const vfs = new FakeVfs();
  const m = new SystemManifest(vfs as any);
  m.load();
  m.install(FILE, 'v1');
  vfs.write(FILE, 'v1 + my tweak'); // user edit: manifest hash is untouched
  ok('edited file is kept', m.install(FILE, 'v2') === 'kept');
  ok('edit survived', vfs.read(FILE) === 'v1 + my tweak');
  ok('kept file still rejects later builds', m.install(FILE, 'v3') === 'kept');
}

// 5. hash is recorded again when the user restores the shipped copy
{
  const vfs = new FakeVfs();
  const m = new SystemManifest(vfs as any);
  m.load();
  m.install(FILE, 'v1');
  vfs.write(FILE, 'v1 + my tweak');
  m.install(FILE, 'v2');
  vfs.write(FILE, 'v2'); // user deletes their edit / restores the file
  ok('restored copy is recognised', m.install(FILE, 'v2') === 'same');
  ok('and upgrades again later', m.install(FILE, 'v3') === 'updated');
}

// 6. corrupt manifest: untouched files heal, edits stay
{
  const vfs = new FakeVfs();
  vfs.write(FILE, 'v1');
  vfs.write(MANIFEST, '{ this is not json');
  const m = new SystemManifest(vfs as any);
  m.load();
  ok('corrupt manifest does not lose content', m.install(FILE, 'v1') === 'same');
  vfs.write(FILE, 'v1 + my tweak');
  ok('edited file is still kept', m.install(FILE, 'v2') === 'kept');
}

// 7. a saved manifest round-trips through the VFS
{
  const vfs = new FakeVfs();
  const a = new SystemManifest(vfs as any);
  a.load();
  a.install(FILE, 'v1');
  a.save();
  const b = new SystemManifest(vfs as any);
  b.load();
  ok('manifest reloads its hashes', b.install(FILE, 'v2') === 'updated');
}

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`);
if (fails) process.exit(1);
