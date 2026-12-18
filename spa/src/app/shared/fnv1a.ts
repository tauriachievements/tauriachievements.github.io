export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function characterHash(realm: string, name: string): number {
  return fnv1a(`${realm}/${name.toLowerCase()}`);
}
