import { createHash, randomUUID } from 'node:crypto';
import { open, mkdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import {
  parsePack,
  validatePack,
  inspectChange,
  compareTemplates,
  MAX_PACK_BYTES,
} from '../src/pack.mjs';
import { TEMPLATES } from '../src/optimizer.mjs';
import { resolveTemplate, parseConfig } from '../src/config.mjs';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const decode = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const fileName = 'team-state.json';

export async function readBounded(file, size, optional = false) {
  let handle;
  try {
    handle = await open(file, 'r');
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > size) throw new Error('Expected a file within the size limit.');
    // A file can grow between stat and read. Never allocate beyond the limit.
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length, null);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length !== stat.size) throw new Error('File changed while reading. Retry.');
    return bytes.subarray(0, length);
  } catch (e) {
    if (optional && e.code === 'ENOENT') return null;
    throw e;
  } finally {
    await handle?.close();
  }
}
export async function readPack(file, expected) {
  const bytes = await readBounded(file, MAX_PACK_BYTES);
  const sha256 = digest(bytes);
  if (expected !== undefined && sha256 !== expected.toLowerCase())
    throw new Error('Pack checksum mismatch.');
  return { pack: parsePack(decode(bytes)), sha256 };
}
export async function readState(directory) {
  const bytes = await readBounded(join(directory, fileName), MAX_PACK_BYTES * 3, true);
  if (!bytes) return { current: null, previous: null, revision: 'empty' };
  try {
    const data = JSON.parse(decode(bytes));
    if (data.format !== 1 || !Object.hasOwn(data, 'previous')) throw new Error();
    const snapshot = (value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      const { pack, selected, language, sha256, payloadDigest } = value;
      const clean = pack === null ? null : validatePack(pack);
      if (!clean && (sha256 !== undefined || payloadDigest !== undefined)) throw new Error();
      if (clean && (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256))) throw new Error();
      if (clean && digest(JSON.stringify(clean)) !== payloadDigest) throw new Error();
      if (
        selected != null &&
        (typeof selected !== 'string' ||
          (!Object.hasOwn(TEMPLATES, selected) &&
            !clean?.templates.some((t) => 'team/' + t.id === selected)))
      )
        throw new Error();
      if (language != null && !['zh', 'en'].includes(language)) throw new Error();
      return { pack: clean, selected, language, sha256, payloadDigest };
    };
    return {
      current: snapshot(data.current),
      previous: data.previous === null ? null : snapshot(data.previous),
      revision: digest(bytes),
    };
  } catch {
    throw new Error('Cannot read team-state.json. Preserve the file and restore a verified backup.');
  }
}
export function resolveActive(config, current) {
  const base = resolveTemplate(config);
  const language = current?.language || base.language;
  const key = current?.selected;
  if (!key) return { ...base, language };
  if (Object.hasOwn(TEMPLATES, key)) return { name: key, language, template: key, warning: null };
  const item = current.pack.templates.find((t) => 'team/' + t.id === key);
  return {
    name: key,
    template: 'task',
    language,
    instruction: (language === 'en' && item.instructionEn) || item.instruction,
    warning: null,
  };
}
const summary = (snapshot) =>
  snapshot && {
    id: snapshot.pack?.id,
    name: snapshot.pack?.name,
    version: snapshot.pack?.version,
    sha256: snapshot.sha256,
    selected: snapshot.selected ?? null,
    language: snapshot.language ?? null,
  };
export async function describe(directory, configFile) {
  const state = await readState(directory);
  const bytes = await readBounded(configFile, MAX_PACK_BYTES * 3, true);
  const { config, warning } = parseConfig(bytes ? decode(bytes) : '{}');
  const active = resolveActive(config, state.current);
  const lang = active.language;
  const items = Object.entries(TEMPLATES).map(([id, t]) => ({
    id,
    name: lang === 'zh' ? t.label : t.en,
  }));
  for (const t of state.current?.pack?.templates ?? [])
    items.push({ id: 'team/' + t.id, name: (lang === 'en' && t.nameEn) || t.name });
  return {
    current: summary(state.current),
    previous: summary(state.previous),
    revision: state.revision,
    items,
    language: lang,
    active: active.name,
    warning: warning || active.warning,
  };
}

async function commit(directory, old, current, previous) {
  await mkdir(directory, { recursive: true });
  const path = join(directory, fileName);
  const lock = path + '.lock';
  const temp = path + '.' + randomUUID() + '.tmp';
  const fd = await open(lock, 'wx', 0o600);
  try {
    if ((await readState(directory)).revision !== old.revision)
      throw new Error('Team settings changed. Review again.');
    const output = await open(temp, 'wx', 0o600);
    try {
      await output.writeFile(JSON.stringify({ format: 1, current, previous }) + '\n');
      await output.sync();
    } finally {
      await output.close();
    }
    await rename(temp, path);
  } finally {
    await fd.close();
    await unlink(lock);
    await unlink(temp).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
    });
  }
}

export async function update(directory, action, options = {}) {
  const state = await readState(directory);
  if (options.revision !== undefined && state.revision !== options.revision)
    throw new Error('Settings changed since preview.');
  const old = state.current || { pack: null, selected: null, language: null };
  let next = { ...old };
  let previous = state.previous;
  let change = action;
  if (action === 'preview' || action === 'apply') {
    const { pack, sha256 } = await readPack(options.file, options.sha256);
    change = inspectChange(old.pack, pack);
    if (action === 'preview')
      return {
        change: change === 'unchanged' && old.sha256 !== sha256 ? 'refresh' : change,
        revision: state.revision,
        sha256,
        id: pack.id,
        name: pack.name,
        version: pack.version,
        before: summary(old),
        rows: compareTemplates(old.pack, pack),
      };
    if (!options.sha256) throw new Error('Review the pack and supply --sha256 before applying.');
    if (change === 'replace' && !options.replace)
      throw new Error('Different pack ID. Confirm with --replace.');
    if (options.activate !== undefined && !pack.templates.some((item) => item.id === options.activate))
      throw new Error('Unknown template ID.');
    const selected = options.activate ? 'team/' + options.activate : null;
    if (change === 'unchanged') {
      // A re-serialized pack can have identical instructions but a new approved
      // byte digest. Record the new source without evicting rollback history.
      if (sha256 !== old.sha256) {
        next.sha256 = sha256;
        change = 'refresh';
      }
      if (selected && selected !== old.selected) {
        next.selected = selected;
        change = 'select';
      }
      if (change === 'unchanged') return { change, current: summary(old) };
    } else {
      previous = old;
      // Activation is explicit, even after a pack upgrade.
      next = {
        pack,
        sha256,
        payloadDigest: digest(JSON.stringify(pack)),
        language: old.language,
        selected: selected ?? (old.selected?.startsWith('team/') ? null : old.selected),
      };
    }
  } else if (action === 'rollback') {
    if (!previous) throw new Error('No previous team snapshot.');
    next = previous;
    previous = null;
  } else if (action === 'select') {
    const key = options.template;
    if (
      key !== 'default' &&
      !Object.hasOwn(TEMPLATES, key) &&
      !old.pack?.templates.some((t) => key === 'team/' + t.id)
    )
      throw new Error('Unknown template.');
    next.selected = key === 'default' ? null : key;
  } else if (action === 'language') {
    if (!['zh', 'en', 'default'].includes(options.language))
      throw new Error('Expected zh, en or default.');
    next.language = options.language === 'default' ? null : options.language;
  } else throw new Error('Unknown team action.');
  await commit(directory, state, next, previous);
  return { change, current: summary(next), previous: summary(previous) };
}
