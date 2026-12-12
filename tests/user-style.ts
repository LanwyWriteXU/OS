/**
 * Exercises applyUserCss against a minimal DOM stub: injection order, reuse,
 * removal. The real thing cannot be clicked here, and this is all logic.
 */
const head: any = {
  children: [] as any[],
  appendChild(el: any) {
    const i = this.children.indexOf(el);
    if (i >= 0) this.children.splice(i, 1);
    el.parentNode = this;
    this.children.push(el);
    return el;
  },
};

function mkStyle() {
  return {
    id: '',
    textContent: '' as string | null,
    parentNode: null as any,
    attrs: {} as Record<string, string>,
    setAttribute(k: string, v: string) {
      this.attrs[k] = v;
    },
    remove() {
      const i = head.children.indexOf(this);
      if (i >= 0) head.children.splice(i, 1);
      this.parentNode = null;
    },
  };
}

(globalThis as any).document = {
  head,
  createElement: () => mkStyle(),
  getElementById: (id: string) => head.children.find((n: any) => n.id === id) ?? null,
};

import { applyUserCss } from '../src/ui/user-style';

let fails = 0;
const check = (label: string, cond: boolean) => {
  if (!cond) fails++;
  console.log(`${cond ? 'ok  ' : 'FAIL'}  ${label}`);
};

// 1. No file → nothing injected.
applyUserCss(() => null);
check('文件不存在时不注入', head.children.length === 0);

// 2. Content → one element, last in head.
applyUserCss(() => ':root { --radius: 2px; }');
check('有内容时注入一个 style', head.children.length === 1);
check('id 是 oriel-user-style', head.children[0].id === 'oriel-user-style');
check('内容写入', head.children[0].textContent === ':root { --radius: 2px; }');

// 3. Same content again → reused, not appended twice.
const first = head.children[0];
applyUserCss(() => ':root { --radius: 2px; }');
check('同内容不重复注入', head.children.length === 1 && head.children[0] === first);

// 4. Changed content → same element, new text, still last.
head.appendChild(mkStyle()); // pretend a system sheet got added after us
applyUserCss(() => 'body { --accent: red; }');
check('改内容复用同一元素', head.children.filter((n: any) => n.id === 'oriel-user-style').length === 1);
check('新内容生效', (head.children.find((n: any) => n.id === 'oriel-user-style') as any).textContent === 'body { --accent: red; }');
check('重新排到 head 末尾（压过后加的系统表）', head.children[head.children.length - 1].id === 'oriel-user-style');

// 5. File deleted → element removed, so the desktop reverts.
applyUserCss(() => null);
check('删除文件后撤销注入', head.children.length === 1); // only the fake system sheet
check('用户样式元素已移除', head.children.every((n: any) => n.id !== 'oriel-user-style'));

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`);
process.exit(fails === 0 ? 0 : 1);
