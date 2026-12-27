import { resolve4, resolve6 } from 'node:dns/promises';
import type { OperatorFile } from '../../src/features/operator/contract';

/** Same limit as Admin uploads (src/features/media/upload.ts). */
const MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024;
/** Base64 grows by a third, and MCP messages over 4 MB are refused. */
const MAX_BASE64_BYTES = 2.5 * 1024 * 1024;
const MAX_ADDRESS_LENGTH = 2000;
const MAX_NAME_LENGTH = 100;
const MAX_REDIRECTS = 3;
const TIME_LIMIT_MS = 15_000;

const REDIRECT_STATUSES = [301, 302, 303, 307, 308];
/** Names that only mean something inside a private network. */
const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.onion'];

/** The message is written for the assistant: it says which rule failed. */
export class ImageSourceError extends Error {
  override name = 'ImageSourceError';
}

export interface DownloadDeps {
  fetch: (address: string, init: RequestInit) => Promise<Response>;
  /** Every IPv4 and IPv6 address a name points to. */
  resolve: (hostname: string) => Promise<string[]>;
}

const defaultDeps: DownloadDeps = {
  // Wrapped because Workers refuse a global fetch called as another object's method.
  fetch: (address, init) => fetch(address, init),
  resolve: async (hostname) => {
    // Many names have only one kind of address, so one lookup may fail.
    const lookups = await Promise.allSettled([resolve4(hostname), resolve6(hostname)]);
    const answers = lookups.flatMap((lookup) =>
      lookup.status === 'fulfilled' ? lookup.value : [],
    );
    // Unlike Node, Workers also list the aliases (CNAMEs) on the way to the
    // addresses, written with a final dot. Most image hosts use one.
    return answers.filter((answer) => !answer.endsWith('.'));
  },
};

/**
 * Download an image from an address the assistant supplied.
 *
 * The address may come from instructions planted in something the assistant
 * read, so it is treated as hostile: it must not reach a private network, and
 * nothing the other server says is repeated back.
 */
export async function downloadImage(
  address: string,
  deps: DownloadDeps = defaultDeps,
): Promise<OperatorFile> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ImageSourceError('The image took longer than 15 seconds to download.'));
      controller.abort();
    }, TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([download(address, deps, controller.signal), timeUp]);
  } catch (err) {
    if (err instanceof ImageSourceError) throw err;
    // The original error can carry details of the other server, so drop it.
    throw new ImageSourceError('The image could not be downloaded from that address.');
  } finally {
    clearTimeout(timer);
  }
}

/** Decode an image sent as plain base64 or as a data: URL. */
export function decodeImage(base64: string, filename = ''): OperatorFile {
  let text = base64.replace(/\s+/g, '');
  if (/^data:/i.test(text)) {
    const comma = text.indexOf(',');
    if (!/;base64$/i.test(text.slice(0, Math.max(comma, 0)))) {
      throw new ImageSourceError('A data: URL must contain base64.');
    }
    text = text.slice(comma + 1);
  }

  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const size = Math.floor((text.length * 3) / 4) - padding;
  if (size > MAX_BASE64_BYTES) {
    throw new ImageSourceError(
      'An image sent as base64 must be 2.5 MB or smaller. Pass a url for a bigger one.',
    );
  }

  // Buffer decodes natively. Doing it a character at a time would use up most of the
  // 10 ms of CPU that Cloudflare's free plan allows. It skips characters that are not
  // base64, so a short result means the text was not valid.
  const bytes = new Uint8Array(Buffer.from(text, 'base64'));
  if (bytes.byteLength !== size) throw new ImageSourceError('The image is not valid base64.');
  return { name: cleanName(filename), type: imageType(bytes), bytes: bytes.buffer };
}

async function download(
  address: string,
  deps: DownloadDeps,
  signal: AbortSignal,
): Promise<OperatorFile> {
  let next = address;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const url = checkAddress(next);
    await checkHostIsPublic(url, deps);

    const response = await deps.fetch(url.href, {
      // Followed by hand, so every new address gets the same checks.
      redirect: 'manual',
      headers: { Accept: 'image/jpeg, image/png, image/webp, image/gif' },
      signal,
    });

    const location = response.headers.get('location');
    if (REDIRECT_STATUSES.includes(response.status) && location) {
      discardBody(response);
      next = resolveRedirect(location, url);
      continue;
    }
    if (response.status !== 200) {
      discardBody(response);
      throw new ImageSourceError('The address did not return an image: only status 200 counts.');
    }

    const bytes = await readBody(response);
    return {
      name: cleanName(lastPathPart(url)),
      type: imageType(bytes),
      bytes: bytes.buffer,
    };
  }
  throw new ImageSourceError('The address redirects more than 3 times. Use the final address.');
}

function resolveRedirect(location: string, from: URL): string {
  try {
    return new URL(location, from).href;
  } catch {
    throw new ImageSourceError('The address redirects to an address that is not valid.');
  }
}

/** The checks that need no network. */
function checkAddress(address: string): URL {
  if (address.length > MAX_ADDRESS_LENGTH) {
    throw new ImageSourceError('The image address must be 2,000 characters or shorter.');
  }
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new ImageSourceError('The image address is not a valid web address.');
  }
  if (url.protocol !== 'https:') {
    throw new ImageSourceError('The image address must start with https://.');
  }
  if (url.port !== '') {
    throw new ImageSourceError('The image address must use the default https port.');
  }
  if (url.username !== '' || url.password !== '') {
    throw new ImageSourceError('The image address must not contain a user name or password.');
  }

  // new URL() has already lower-cased the name and turned forms such as
  // 2130706433 and 0x7f.1 into dotted IPv4.
  const host = hostWithoutFinalDot(url);
  if (host.startsWith('[') || parseIPv4(host)) {
    throw new ImageSourceError('The image address must use a domain name, not an IP address.');
  }
  const labels = host.split('.');
  if (
    labels.length < 2 ||
    labels.includes('') ||
    PRIVATE_SUFFIXES.some((suffix) => `.${host}`.endsWith(suffix))
  ) {
    throw new ImageSourceError('The image address must use a public domain name.');
  }
  return url;
}

/**
 * Refuse a name if any of its addresses is private.
 *
 * Cloudflare's network also refuses private addresses in production, but local
 * `wrangler dev` does not, so there this check is the only one. A name can also
 * change between this check and the download, and only that network protection
 * covers that.
 */
async function checkHostIsPublic(url: URL, deps: DownloadDeps): Promise<void> {
  let addresses: string[];
  try {
    addresses = await deps.resolve(hostWithoutFinalDot(url));
  } catch {
    addresses = [];
  }
  if (addresses.length === 0) {
    throw new ImageSourceError('The domain name in the image address could not be found.');
  }
  if (!addresses.every(isPublicAddress)) {
    throw new ImageSourceError('The image address must lead to a public website.');
  }
}

function hostWithoutFinalDot(url: URL): string {
  return url.hostname.replace(/\.$/, '');
}

/** First address and prefix length of each IPv4 range that is not public. */
const PRIVATE_IPV4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

/** False for anything that cannot be parsed, so an odd answer is refused. */
function isPublicAddress(address: string): boolean {
  const v4 = parseIPv4(address);
  if (v4) {
    return !PRIVATE_IPV4.some(([start, prefix]) => {
      const size = 2 ** (32 - prefix);
      return Math.floor(toNumber(v4) / size) === Math.floor(toNumber(parseIPv4(start)!) / size);
    });
  }

  const v6 = parseIPv6(address);
  if (!v6) return false;
  const [first, second] = v6;
  // Only 2000::/3 is public. That alone rules out loopback, link-local,
  // unique-local, IPv4-mapped and NAT64 addresses.
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && second < 0x0200) return false; // 2001::/23, special uses
  if (first === 0x2001 && second === 0x0db8) return false; // 2001:db8::/32, documentation
  if (first === 0x2002) return false; // 2002::/16, wraps an IPv4 address
  if (first === 0x3fff && second < 0x1000) return false; // 3fff::/20, documentation
  return true;
}

function toNumber(parts: number[]): number {
  return parts.reduce((total, part) => total * 256 + part, 0);
}

/** The four numbers of a dotted IPv4 address, or null. */
function parseIPv4(text: string): number[] | null {
  const parts = text.split('.');
  if (parts.length !== 4 || !parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part))) return null;
  const numbers = parts.map(Number);
  return numbers.every((number) => number <= 255) ? numbers : null;
}

/** The eight 16-bit groups of an IPv6 address, or null. */
function parseIPv6(text: string): number[] | null {
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = parseIPv6Groups(halves[0], halves.length === 1);
  if (halves.length === 1) return head?.length === 8 ? head : null;
  const tail = parseIPv6Groups(halves[1], true);
  // "::" stands for at least one group of zeros.
  if (!head || !tail || head.length + tail.length > 7) return null;
  return [...head, ...Array<number>(8 - head.length - tail.length).fill(0), ...tail];
}

function parseIPv6Groups(text: string, mayEndInIPv4: boolean): number[] | null {
  if (text === '') return [];
  const parts = text.split(':');
  const groups: number[] = [];
  for (const [index, part] of parts.entries()) {
    const v4 = mayEndInIPv4 && index === parts.length - 1 ? parseIPv4(part) : null;
    if (v4) groups.push(v4[0] * 256 + v4[1], v4[2] * 256 + v4[3]);
    else if (/^[0-9a-f]{1,4}$/i.test(part)) groups.push(parseInt(part, 16));
    else return null;
  }
  return groups;
}

/** Read at most 5 MB. The server's own length is a hint, so count as well. */
async function readBody(response: Response): Promise<Uint8Array<ArrayBuffer>> {
  const tooBig = () => new ImageSourceError('The image must be 5 MB or smaller.');
  if (Number(response.headers.get('content-length')) > MAX_DOWNLOAD_BYTES) {
    discardBody(response);
    throw tooBig();
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_DOWNLOAD_BYTES) {
      reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Close a response nobody will read. Not awaited: the other server could stall it. */
function discardBody(response: Response): void {
  response.body?.cancel().catch(() => {});
}

/**
 * Decide the type from the first bytes. A header or file name can claim
 * anything, and the store serves these files from its own address, where an SVG
 * or HTML file could run scripts.
 */
function imageType(bytes: Uint8Array): string {
  const start = String.fromCharCode(...bytes.subarray(0, 12));
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (start.startsWith('GIF87a') || start.startsWith('GIF89a')) return 'image/gif';
  if (start.startsWith('RIFF') && start.slice(8) === 'WEBP') return 'image/webp';
  throw new ImageSourceError('The file must be a JPEG, PNG, WebP or GIF image.');
}

function lastPathPart(url: URL): string {
  const part = url.pathname.split('/').pop() ?? '';
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function cleanName(name: string): string {
  return (
    name
      // \p{C} also covers invisible characters that can reverse the text around them.
      .replace(/[\p{C}/\\]/gu, '')
      .trim()
      .slice(0, MAX_NAME_LENGTH)
      // The cut can split an emoji in two; drop the broken half.
      .replace(/\p{Cs}$/u, '') || 'image'
  );
}
