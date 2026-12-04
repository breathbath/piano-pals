// Loads the content files listed in content/index.txt (fetched uncached so edits show up right after a push) and parses them.
import { parseContent } from './dsl';
import type { Item, Skill } from './types';

export const content = { skills: [] as Skill[], errors: [] as string[], loaded: false };

export const allItems = (): Item[] => content.skills.flatMap((s) => s.items);
export const findItem = (id: string) => allItems().find((x) => x.id === id);
export const findSkill = (id: string) => content.skills.find((s) => s.id === id);
export const skillOf = (item: Item) => content.skills.find((s) => s.items.includes(item));

async function get(file: string): Promise<string> {
  const r = await fetch(`content/${file}?v=${__BUILD_ID__}`);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.text();
}

/** Merge parsed files: skills with the same id (in different files) are joined; ids must be unique across everything. */
export function mergeParsed(parts: { file: string; skills: Skill[]; errors: string[] }[]) {
  const skills: Skill[] = [], errors: string[] = [], seen = new Set<string>();
  for (const p of parts) {
    errors.push(...p.errors.map((e) => `${p.file} ${e}`));
    for (const sk of p.skills) {
      const same = sk.id ? skills.find((s) => s.id === sk.id) : undefined;
      if (same) same.items.push(...sk.items); else skills.push(sk);
    }
  }
  for (const sk of skills) for (const x of sk.items) { if (seen.has(x.id)) errors.push(`duplicate id "${x.id}"`); seen.add(x.id); }
  return { skills, errors };
}

export async function loadContent(onDone: () => void) {
  const parts: { file: string; skills: Skill[]; errors: string[] }[] = [], fatal: string[] = [];
  try {
    const files = (await get('index.txt')).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    for (const file of files) {
      try { parts.push({ file, ...parseContent(await get(file)) }); } catch (e) { fatal.push((e as Error).message); }
    }
  } catch (e) { fatal.push('Cannot load content: ' + (e as Error).message); }
  const m = mergeParsed(parts);
  content.skills = m.skills; content.errors = [...fatal, ...m.errors]; content.loaded = true;
  onDone();
}
