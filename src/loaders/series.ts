import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import type { Loader } from 'astro/loaders';

const SERIES_DIR = './src/content/series';

async function listMarkdownFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function parseMarkdown(contents: string): { data: Record<string, unknown>; body: string } {
  const match = contents.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { data: {}, body: contents };
  }
  const loaded = yaml.load(match[1] ?? '');
  const data =
    loaded && typeof loaded === 'object' && !Array.isArray(loaded)
      ? (loaded as Record<string, unknown>)
      : {};
  return { data, body: match[2] ?? '' };
}

/** Load series markdown files. An empty directory is valid and produces no warning. */
export function seriesLoader(): Loader {
  return {
    name: 'series-loader',
    load: async ({ config, store, parseData, generateDigest, renderMarkdown, watcher }) => {
      const root = fileURLToPath(config.root);
      const dir = path.join(root, SERIES_DIR);

      const sync = async () => {
        store.clear();
        const files = await listMarkdownFiles(dir);
        for (const filePath of files) {
          const contents = await readFile(filePath, 'utf8');
          const { data, body } = parseMarkdown(contents);
          const id = path.basename(filePath, '.md');
          const parsedData = await parseData({ id, data, filePath });
          const rendered = await renderMarkdown(body, { fileURL: new URL(`file://${filePath}`) });
          store.set({
            id,
            data: parsedData,
            body,
            filePath: path.relative(root, filePath),
            digest: generateDigest(contents),
            rendered,
          });
        }
      };

      await sync();

      watcher?.add(dir);
      watcher?.on('change', (changed) => {
        if (changed.startsWith(dir)) void sync();
      });
      watcher?.on('add', (changed) => {
        if (changed.startsWith(dir)) void sync();
      });
      watcher?.on('unlink', (changed) => {
        if (changed.startsWith(dir)) void sync();
      });
    },
  };
}
