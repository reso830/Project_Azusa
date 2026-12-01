export function makeLibrarySourceKey(date: string, name: string) {
  return `${date}|${name.trim().toLowerCase()}`;
}
