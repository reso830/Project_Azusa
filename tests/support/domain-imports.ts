import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';
import { expect } from 'vitest';

export function expectPureDomainImports(target: string) {
  const files = target.endsWith('.ts')
    ? [target]
    : readdirSync(target, { recursive: true, encoding: 'utf8' })
        .filter((name) => /\.tsx?$/.test(name))
        .map((name) => posix.join(target, name.replaceAll('\\', '/')));
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const { fileName } of ts.preProcessFile(source, true, true)
      .importedFiles) {
      if (fileName === 'zod') continue;
      const path = fileName.startsWith('.')
        ? posix.join(posix.dirname(file), fileName)
        : posix.normalize(fileName.replace(/^@\//, 'src/'));
      expect(path, file).toMatch(/^src\/domain\//);
    }
  }
}
