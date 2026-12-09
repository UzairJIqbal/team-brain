const KEY_BYTES = 32;
// "tb_live_" plus four characters, e.g. "tb_live_9fK2", is enough to tell keys apart.
const PREFIX_LENGTH = 12;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Call only from an action: queries and mutations use seeded randomness.
export function generateRawKey(): { rawKey: string; keyPrefix: string } {
  const bytes = new Uint8Array(KEY_BYTES);
  crypto.getRandomValues(bytes);
  const rawKey = `tb_live_${toBase64Url(bytes)}`;
  return { rawKey, keyPrefix: rawKey.slice(0, PREFIX_LENGTH) };
}

export async function hashKey(rawKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawKey));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
