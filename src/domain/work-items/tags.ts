export function normalizeTagName(raw: string): string | null {
  const name = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-|-$/g, '');
  return name.length <= 48 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)
    ? name
    : null;
}
