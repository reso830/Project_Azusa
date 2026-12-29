import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';
import { parsers } from 'prettier/plugins/markdown';
import type { ParserOptions } from 'prettier';

const glossaryDecision =
  'docs/architecture/decisions/0008-glossary-and-contextual-help.md';
const workItemDecision =
  'docs/architecture/decisions/0009-work-item-management.md';
const backlogDecision = 'docs/architecture/decisions/0010-team-backlog.md';
const boardDecision =
  'docs/architecture/decisions/0011-team-pi-board-allocation.md';
const dependencyDecision =
  'docs/architecture/decisions/0012-dependencies-delivery-flow.md';
const briefDecision = 'docs/architecture/decisions/0013-team-pi-brief.md';
const documents = [
  'README.md',
  'docs/REPO_MAP.md',
  'CHANGELOG.md',
  'docs/architecture/overview.md',
  'docs/architecture/domain-model.md',
  'docs/architecture/data-dictionary.md',
  'docs/architecture/decisions/0001-local-first-nextjs-pglite-foundation.md',
  'docs/architecture/decisions/0002-organization-cadence-and-holiday-seeding.md',
  'docs/architecture/decisions/0003-work-categories-and-allocation.md',
  'docs/architecture/decisions/0004-capacity-engine-and-planner.md',
  'docs/architecture/decisions/0005-team-calendar-and-availability.md',
  'docs/architecture/decisions/0007-project-feature-registry.md',
  glossaryDecision,
  workItemDecision,
  backlogDecision,
  boardDecision,
  dependencyDecision,
  briefDecision,
  'docs/operations/database-and-recovery.md',
];
const registryDocuments = [
  'docs/REPO_MAP.md',
  'CHANGELOG.md',
  'docs/architecture/overview.md',
  'docs/architecture/domain-model.md',
  'docs/architecture/data-dictionary.md',
  'docs/architecture/decisions/0007-project-feature-registry.md',
  'docs/operations/database-and-recovery.md',
  'docs/features/006-project-feature-registry.md',
  'docs/feature-roadmap.md',
];
const read = (file: string) => readFile(path.resolve(file), 'utf8');

it.each(documents)(
  '%s contains substantive documentation without placeholders',
  async (file) => {
    const content = await read(file);
    expect(content.trim().length).toBeGreaterThan(100);
    expect(content).not.toMatch(/\b(?:TBD|TODO)\b|to be defined/i);
    expect(content).not.toContain('\uFFFD');
  },
);

type MarkdownNode = {
  type: string;
  url?: string;
  children?: MarkdownNode[];
};
function descendants(node: MarkdownNode): MarkdownNode[] {
  return [node, ...(node.children ?? []).flatMap(descendants)];
}

async function localLinkTargets(file: string, content: string) {
  const ast: MarkdownNode = await parsers.markdown.parse(
    content,
    {} as ParserOptions,
  );
  const linked = new Set<string>();
  for (const { url } of descendants(ast)) {
    if (!url || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(url)) continue;
    const relative = decodeURIComponent(url.split(/[?#]/)[0] ?? '');
    const resolved = relative
      ? path.resolve(path.dirname(file), relative)
      : path.resolve(file);
    await expect(
      stat(resolved),
      `Broken link in ${file}: ${url}`,
    ).resolves.toBeDefined();
    linked.add(resolved);
  }
  return linked;
}

it('resolves local README links and points readers to the documentation collections', async () => {
  const linked = await localLinkTargets('README.md', await read('README.md'));
  for (const target of [
    'CHANGELOG.md',
    'LICENSE',
    'docs/REPO_MAP.md',
    'docs/architecture/decisions',
    'docs/features',
    'docs/feature-roadmap.md',
    'docs/handoffs',
    'docs/operations/database-and-recovery.md',
    'specs',
  ]) {
    expect(linked.has(path.resolve(target)), `README omits ${target}`).toBe(
      true,
    );
  }
});

it('keeps published documentation free of placeholders', async () => {
  async function collect(dir: string) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await collect(file);
      else if (entry.name.endsWith('.md'))
        expect(await read(file), file).not.toMatch(
          /\b(?:TBD|TODO)\b|to be defined/i,
        );
    }
  }
  await collect('docs');
});

it.each(registryDocuments)(
  '%s uses current registry terminology and valid local links',
  async (file) => {
    const content = await read(file);
    expect(content).not.toMatch(/\bEEv[123]\b/);
    await localLinkTargets(file, content);
  },
);

it('resolves local links in the Glossary decision and specification package', async () => {
  const root = 'specs/022-glossary-contextual-help';
  await localLinkTargets(glossaryDecision, await read(glossaryDecision));
  for (const entry of await readdir(root, { recursive: true })) {
    if (!entry.endsWith('.md')) continue;
    const file = path.join(root, entry);
    await localLinkTargets(file, await read(file));
  }
});

it('resolves local links in the work-item, backlog, board, dependency and brief decisions and repository map', async () => {
  for (const file of [
    workItemDecision,
    backlogDecision,
    boardDecision,
    dependencyDecision,
    briefDecision,
    'docs/REPO_MAP.md',
  ]) {
    await localLinkTargets(file, await read(file));
  }
});

it('retains the twenty-two-feature roadmap across five milestones without accepting later features', async () => {
  const features: { id: string; milestone: string; checked: string }[] = [];
  let milestone = '';
  for (const line of (await read('docs/feature-roadmap.md')).split(/\r?\n/)) {
    const heading = /^# (M[0-4])\b/.exec(line);
    if (heading) milestone = heading[1]!;
    const feature = /^- \[([ xX])\] \*\*(F\d{3})\b/.exec(line);
    if (feature)
      features.push({ id: feature[2]!, milestone, checked: feature[1]! });
  }
  const expected = Array.from({ length: 19 }, (_, index) => {
    const n = index + 1;
    return {
      id: `F${String(n).padStart(3, '0')}`,
      milestone:
        n <= 5 ? 'M0' : n <= 12 ? 'M1' : n <= 15 ? 'M2' : n <= 18 ? 'M3' : 'M4',
    };
  });
  expected.splice(
    5,
    1,
    { id: 'F020', milestone: 'M1' },
    { id: 'F021', milestone: 'M1' },
    { id: 'F006', milestone: 'M1' },
    { id: 'F022', milestone: 'M1' },
  );
  expect(features.map(({ id, milestone }) => ({ id, milestone }))).toEqual(
    expected,
  );
  expect(
    features
      .filter(({ checked }) => checked.toLowerCase() === 'x')
      .map(({ id }) => id),
  ).toEqual([
    'F001',
    'F002',
    'F003',
    'F004',
    'F005',
    'F020',
    'F021',
    'F006',
    'F022',
    'F007',
    'F008',
    'F009',
    'F010',
    'F011',
  ]);
});

it('keeps application release metadata synchronized', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const lock = JSON.parse(await read('package-lock.json'));
  expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect([lock.version, lock.packages[''].version]).toEqual([
    pkg.version,
    pkg.version,
  ]);
  expect(await read('CHANGELOG.md')).toContain(`## [${pkg.version}] - `);
  for (const file of [
    'README.md',
    'docs/REPO_MAP.md',
    'docs/architecture/overview.md',
    'docs/architecture/data-dictionary.md',
    'docs/operations/database-and-recovery.md',
  ]) {
    expect(await read(file), file).toContain(pkg.version);
  }
  const { APP_VERSION } = await import('../../src/persistence/version');
  expect(APP_VERSION).toBe(pkg.version);
});

it('documents the supported runtime, environment overrides, and all seven quality gates', async () => {
  const content = await read('README.md');
  const pkg = JSON.parse(await read('package.json'));
  expect(content).toContain(pkg.engines.node);
  for (const script of [
    'lint',
    'format:check',
    'typecheck',
    'test:run',
    'build',
    'test:visual',
    'test:e2e',
  ]) {
    expect(pkg.scripts[script]).toBeTypeOf('string');
    expect(content).toContain(`npm run ${script}`);
  }
  for (const variable of [
    'AZUSA_DB_DIR',
    'AZUSA_BACKUP_DIR',
    'AZUSA_ACTOR_ID',
    'AZUSA_NEXT_DIST_DIR',
    'NEXT_TELEMETRY_DISABLED',
  ])
    expect(content).toContain(variable);
});
