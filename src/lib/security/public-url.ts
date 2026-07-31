import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost"];

export function isPrivateIp(address: string): boolean {
  const normalized = address.toLowerCase().split("%")[0];
  const secondHextet = normalized.startsWith("2001:")
    ? Number.parseInt(normalized.split(":")[1] || "0", 16)
    : Number.NaN;
  const reserved2001 =
    normalized.startsWith("2001:") &&
    (secondHextet <= 0x01ff || secondHextet === 0x0db8);
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) return isPrivateIp(normalized.slice(7));
  if (
    normalized.startsWith("64:ff9b:") ||
    normalized.startsWith("100:") ||
    reserved2001 ||
    normalized.startsWith("2002:") ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("ff")
  ) return true;

  if (isIP(normalized) !== 4) return false;
  const [a, b, c] = normalized.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

export async function resolvePublicHttpTarget(rawUrl: string): Promise<{
  url: URL;
  httpAgent: http.Agent;
  httpsAgent: https.Agent;
}> {
  const url = new URL(rawUrl);
  if (!(["http:", "https:"] as string[]).includes(url.protocol)) {
    throw new Error("Only HTTP(S) website URLs are allowed");
  }
  if (url.username || url.password) throw new Error("Website URLs cannot contain credentials");

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    hostname === "localhost" ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new Error("Private website hosts are not allowed");
  }

  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("Private website addresses are not allowed");
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) as 4 | 6 }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error("Website host does not resolve to a public address");
  }

  const pinnedLookup = ((
    _hostname: string,
    options: number | { family?: number; all?: boolean },
    callback: (...args: unknown[]) => void,
  ) => {
    const family = typeof options === "number" ? options : options?.family;
    const candidates = family ? addresses.filter((entry) => entry.family === family) : addresses;
    const selected = candidates[0] ?? addresses[0]!;
    if (typeof options === "object" && options?.all) callback(null, candidates.length ? candidates : addresses);
    else callback(null, selected.address, selected.family);
  }) as never;

  return {
    url,
    httpAgent: new http.Agent({ lookup: pinnedLookup }),
    httpsAgent: new https.Agent({ lookup: pinnedLookup }),
  };
}

/** Rejects credentials, non-HTTP schemes and hosts resolving to private networks. */
export async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  return (await resolvePublicHttpTarget(rawUrl)).url;
}
