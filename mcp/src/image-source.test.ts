import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve4, resolve6 } from 'node:dns/promises';
import { decodeImage, downloadImage, ImageSourceError } from './image-source';

vi.mock('node:dns/promises', () => ({ resolve4: vi.fn(), resolve6: vi.fn() }));

const MB = 1024 * 1024;
const PUBLIC = ['93.184.215.14'];
const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const PNG = ascii('\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\xff\x00');
const JPEG = ascii('\xff\xd8\xff\xe0\x00\x10JFIF');
const GIF = ascii('GIF89a\x01\x00\x01\x00');
const WEBP = ascii('RIFF\x10\x00\x00\x00WEBPVP8 ');
const HTML = ascii('<!doctype html><script>alert(1)</script>');
const SVG = ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const IMAGES: [string, Uint8Array<ArrayBuffer>][] = [
  ['image/png', PNG],
  ['image/jpeg', JPEG],
  ['image/gif', GIF],
  ['image/webp', WEBP],
];
const NOT_IMAGES: [string, Uint8Array<ArrayBuffer>][] = [
  ['HTML', HTML],
  ['SVG', SVG],
  ['an empty file', new Uint8Array()],
  ['a RIFF file that is not WebP', ascii('RIFF\x10\x00\x00\x00WAVEfmt ')],
];

const ok = (body: BodyInit | null = PNG, headers: Record<string, string> = {}) =>
  new Response(body, { headers });
const redirect = (location: string, status = 302) =>
  new Response('moved', { status, headers: { location } });

/** Answers each request in turn; `names` overrides what a name points to. */
function network(responses: Response[] = [ok()], names: Record<string, string[]> = {}) {
  const queue = [...responses];
  return {
    fetch: vi.fn(async (_address: string, _init: RequestInit) => queue.shift()!),
    resolve: vi.fn(async (hostname: string) => names[hostname] ?? PUBLIC),
  };
}

async function refusal(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => null,
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(ImageSourceError);
  return (error as Error).message;
}

/** A body of 1 MB pieces that records how much was asked for. */
function pieces(count: number) {
  const state = { sent: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.sent === count) return controller.close();
      const piece = new Uint8Array(MB);
      if (state.sent === 0) piece.set(PNG);
      state.sent++;
      controller.enqueue(piece);
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { state, body };
}

describe('downloadImage: a good address', () => {
  it.each(IMAGES)('returns the exact bytes of %s', async (type, bytes) => {
    const deps = network([ok(bytes)]);
    const file = await downloadImage('https://shop.example.com/a/red%20mug.png?w=2', deps);
    expect(file.type).toBe(type);
    expect(file.name).toBe('red mug.png');
    expect(new Uint8Array(file.bytes)).toEqual(bytes);
  });

  it('sends only an Accept header, and follows redirects by hand', async () => {
    const deps = network();
    await downloadImage('https://shop.example.com/a.png', deps);
    const [address, init] = deps.fetch.mock.calls[0];
    expect(address).toBe('https://shop.example.com/a.png');
    expect(Object.keys(init).sort()).toEqual(['headers', 'redirect', 'signal']);
    expect(Object.keys(init.headers!)).toEqual(['Accept']);
    expect(init.redirect).toBe('manual');
  });

  it('accepts the default port and a final dot', async () => {
    const deps = network();
    await downloadImage('https://shop.example.com.:443/a.png', deps);
    expect(deps.resolve).toHaveBeenCalledWith('shop.example.com');
  });

  it.each([
    ['https://e.com/', 'image'],
    ['https://e.com/a%2F..%5Cb%00%0A.png', 'a..b.png'],
    ['https://e.com/%E2%80%AEgnp.exe', 'gnp.exe'],
    ['https://e.com/bad%ZZ.png', 'bad%ZZ.png'],
    [`https://e.com/${'x'.repeat(150)}`, 'x'.repeat(100)],
    [`https://e.com/${'x'.repeat(99)}%F0%9F%98%80`, 'x'.repeat(99)],
  ])('names %s', async (address, name) => {
    expect((await downloadImage(address, network())).name).toBe(name);
  });
});

describe('downloadImage: refused before any request', () => {
  it.each([
    ['http://e.com/a.png', /https:\/\//],
    ['ftp://e.com/a.png', /https:\/\//],
    ['file:///etc/passwd', /https:\/\//],
    ['data:image/png;base64,AAAA', /https:\/\//],
    ['not an address', /not a valid/],
    ['', /not a valid/],
    ['https://e.com:8443/a.png', /default https port/],
    ['https://e.com:80/a.png', /default https port/],
    ['https://user@e.com/a.png', /user name or password/],
    ['https://:secret@e.com/a.png', /user name or password/],
    [`https://e.com/${'a'.repeat(1987)}`, /2,000 characters/],
    ['https://93.184.215.14/a.png', /IP address/],
    ['https://127.0.0.1/', /IP address/],
    ['https://127.0.0.1./', /IP address/],
    ['https://2130706433/', /IP address/],
    ['https://0x7f.1/', /IP address/],
    ['https://0177.0.0.1/', /IP address/],
    ['https://[::1]/', /IP address/],
    ['https://[2606:4700::1111]/', /IP address/],
    ['https://[::ffff:127.0.0.1]/', /IP address/],
    ['https://intranet/', /public domain name/],
    ['https://intranet./', /public domain name/],
    ['https://e..com/', /public domain name/],
    ...['localhost', 'app.localhost', 'nas.local', 'metadata.google.internal', 'pc.lan'].flatMap(
      suffixCases,
    ),
    ...['router.home.arpa', 'home.arpa', 'shop.onion'].flatMap(suffixCases),
  ] as [string, RegExp][])('refuses %s', async (address, rule) => {
    const deps = network();
    expect(await refusal(downloadImage(address, deps))).toMatch(rule);
    expect(deps.resolve).not.toHaveBeenCalled();
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  function suffixCases(host: string): [string, RegExp][] {
    return [host, `${host}.`, host.toUpperCase()].map((form) => [
      `https://${form}/a.png`,
      /public domain name/,
    ]);
  }

  it('accepts an address of exactly 2,000 characters', async () => {
    const address = `https://e.com/${'a'.repeat(1986)}`;
    expect(address).toHaveLength(2000);
    await expect(downloadImage(address, network())).resolves.toBeDefined();
  });
});

describe('downloadImage: where the name points', () => {
  it.each([
    ...['0.0.0.0', '0.255.255.255', '10.0.0.1', '10.255.255.255', '100.64.0.0', '100.127.255.255'],
    ...['127.0.0.1', '127.255.255.255', '169.254.169.254', '172.16.0.0', '172.31.255.255'],
    ...['192.0.0.1', '192.0.2.1', '192.88.99.1', '192.168.0.1', '192.168.255.255', '198.18.0.0'],
    ...['198.19.255.255', '198.51.100.1', '203.0.113.1', '224.0.0.1', '239.255.255.255'],
    ...['240.0.0.1', '255.255.255.255'],
    ...['::', '::1', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:8.8.8.8'],
    ...['::ffff:7f00:1', '::127.0.0.1', '64:ff9b::7f00:1', '64:ff9b:1::1', '4000::1', '1fff::1'],
    ...['2001::1', '2001:1ff::1', '2001:db8::1', '2001:0DB8:0:0:0:0:0:1', '2002:7f00:1::'],
    ...['3fff::1', '3fff:fff::1'],
    // Not addresses at all.
    ...['', 'nonsense', '1.2.3', '1.2.3.4.5', '1.2.3.256', '01.2.3.4', '8.8.8.8 ', '2606:4700'],
    ...['2606::1::2', '2606:47000::1', '2606:4700::1%eth0', '1:2:3:4:5:6:7:8:9', '2606:1.2.3.4::1'],
    ...['2606:1:2:3:4:5:6::7:8', ':2606::1', '2606:::1'],
  ])('refuses a name that points to "%s"', async (answer) => {
    // A public address beside it must not help.
    const deps = network([ok()], { 'e.com': [...PUBLIC, answer] });
    const message = await refusal(downloadImage('https://e.com/a.png', deps));
    expect(message).toBe('The image address must lead to a public website.');
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ...['1.1.1.1', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '172.15.255.255'],
    ...['172.32.0.0', '192.0.1.1', '198.17.255.255', '198.20.0.0', '223.255.255.255'],
    ...['2606:4700::1111', '2001:200::1', '2001:4860:4860::8888', '2003::1', '3fff:1000::1'],
    ...['2606:4700:0:0:0:0:0:1', '2606:4700::1.2.3.4', '2a00::'],
  ])('allows a name that points to %s', async (answer) => {
    const deps = network([ok()], { 'e.com': [answer] });
    await expect(downloadImage('https://e.com/a.png', deps)).resolves.toBeDefined();
  });

  it('refuses a name that points nowhere, or whose lookup fails', async () => {
    const nowhere = network([ok()], { 'e.com': [] });
    expect(await refusal(downloadImage('https://e.com/', nowhere))).toMatch(/could not be found/);
    const failing = network();
    failing.resolve.mockRejectedValue(new Error('secret detail'));
    const message = await refusal(downloadImage('https://e.com/', failing));
    expect(message).toMatch(/could not be found/);
    expect(message).not.toContain('secret');
    expect(nowhere.fetch).not.toHaveBeenCalled();
    expect(failing.fetch).not.toHaveBeenCalled();
  });
});

describe('downloadImage: the built-in lookup', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ok()));
    vi.mocked(resolve4).mockResolvedValue(PUBLIC);
    vi.mocked(resolve6).mockRejectedValue(new Error('no data'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is content when only one kind of address exists', async () => {
    await expect(downloadImage('https://e.com/a.png')).resolves.toBeDefined();
  });

  it('checks IPv6 answers as well', async () => {
    vi.mocked(resolve6).mockResolvedValue(['::1']);
    expect(await refusal(downloadImage('https://e.com/a.png'))).toMatch(/public website/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('skips the aliases Workers list, but not the addresses behind them', async () => {
    vi.mocked(resolve4).mockResolvedValue(['cdn.example.net.', ...PUBLIC]);
    await expect(downloadImage('https://e.com/a.png')).resolves.toBeDefined();
    vi.mocked(resolve4).mockResolvedValue(['cdn.example.net.', '10.0.0.1']);
    expect(await refusal(downloadImage('https://e.com/a.png'))).toMatch(/public website/);
    vi.mocked(resolve4).mockResolvedValue(['cdn.example.net.']);
    expect(await refusal(downloadImage('https://e.com/a.png'))).toMatch(/could not be found/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refuses when both lookups fail', async () => {
    vi.mocked(resolve4).mockRejectedValue(new Error('no data'));
    expect(await refusal(downloadImage('https://e.com/a.png'))).toMatch(/could not be found/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('downloadImage: redirects', () => {
  it('follows three, relative ones included, and names the file after the last', async () => {
    const deps = network([
      redirect('/b/two', 301),
      redirect('three?x=1', 307),
      redirect('//cdn.example.net/final.png', 308),
      ok(),
    ]);
    const file = await downloadImage('https://e.com/one', deps);
    expect(file.name).toBe('final.png');
    expect(deps.fetch.mock.calls.map(([address]) => address)).toEqual([
      'https://e.com/one',
      'https://e.com/b/two',
      'https://e.com/b/three?x=1',
      'https://cdn.example.net/final.png',
    ]);
    expect(deps.resolve).toHaveBeenCalledTimes(4);
  });

  it('refuses a fourth', async () => {
    const deps = network([1, 2, 3, 4].map((n) => redirect(`/${n}`)));
    expect(await refusal(downloadImage('https://e.com/', deps))).toMatch(/more than 3 times/);
    expect(deps.fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['https://inside.example.com/a.png', /public website/],
    ['http://e.com/a.png', /https:\/\//],
    ['https://169.254.169.254/latest', /IP address/],
    ['https://localhost/', /public domain name/],
    ['https://e.com:8080/', /default https port/],
    ['https://me:pw@e.com/', /user name or password/],
    [`/${'a'.repeat(2000)}`, /2,000 characters/],
    ['https://[', /not valid/],
  ])('refuses one to %s', async (location, rule) => {
    const deps = network([redirect(location), ok()], { 'inside.example.com': ['10.0.0.5'] });
    const message = await refusal(downloadImage('https://e.com/a.png', deps));
    expect(message).toMatch(rule);
    expect(message).not.toContain('10.0.0.5');
    expect(message).not.toContain('inside');
    expect(deps.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('downloadImage: the response', () => {
  it.each([201, 206, 302, 304, 401, 404, 500])('refuses status %i', async (status) => {
    const body = status === 304 ? null : 'secret detail';
    const deps = network([new Response(body, { status, statusText: 'secret' })]);
    const message = await refusal(downloadImage('https://e.com/a.png', deps));
    expect(message).toMatch(/only status 200/);
    expect(message).not.toContain('secret');
  });

  it('trusts the bytes over the header', async () => {
    const png = network([ok(PNG, { 'content-type': 'text/html' })]);
    expect((await downloadImage('https://e.com/a.html', png)).type).toBe('image/png');
    const html = network([ok(HTML, { 'content-type': 'image/png' })]);
    expect(await refusal(downloadImage('https://e.com/a.png', html))).toMatch(/JPEG, PNG/);
  });

  it.each(NOT_IMAGES)('refuses %s', async (_label, bytes) => {
    const message = await refusal(downloadImage('https://e.com/a.png', network([ok(bytes)])));
    expect(message).toMatch(/JPEG, PNG, WebP or GIF/);
  });

  it('refuses a response with no body', async () => {
    expect(await refusal(downloadImage('https://e.com/', network([ok(null)])))).toMatch(/JPEG/);
  });

  it('refuses a large Content-Length without reading the body', async () => {
    const { state, body } = pieces(6);
    const response = ok(body, { 'content-length': String(5 * MB + 1) });
    const read = vi.spyOn(body, 'getReader');
    expect(await refusal(downloadImage('https://e.com/', network([response])))).toMatch(/5 MB/);
    expect(read).not.toHaveBeenCalled();
    expect(state.cancelled).toBe(true);
  });

  it.each([
    ['a Content-Length that is too small', { 'content-length': '10' }],
    ['no Content-Length', {}],
  ])('stops a long body with %s', async (_label, headers) => {
    const { state, body } = pieces(100);
    const deps = network([ok(body, headers as Record<string, string>)]);
    expect(await refusal(downloadImage('https://e.com/', deps))).toMatch(/5 MB/);
    expect(state.cancelled).toBe(true);
    // The stream may have one more piece ready than was read.
    expect(state.sent).toBeLessThanOrEqual(7);
  });

  it('accepts exactly 5 MB', async () => {
    const file = await downloadImage('https://e.com/', network([ok(pieces(5).body)]));
    expect(file.bytes.byteLength).toBe(5 * MB);
  });

  it('hides the details of a failed request', async () => {
    const deps = network();
    deps.fetch.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5'));
    const message = await refusal(downloadImage('https://e.com/', deps));
    expect(message).toBe('The image could not be downloaded from that address.');
  });
});

describe('downloadImage: the time limit', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const never = () => new Promise<never>(() => {});

  it('covers a hanging lookup, request and body, and aborts the request', async () => {
    const lookup = network();
    lookup.resolve.mockImplementation(never);
    const request = network();
    request.fetch.mockImplementation(never);
    const body = network([ok(new ReadableStream({ start: (c) => c.enqueue(PNG) }))]);

    for (const deps of [lookup, request, body]) {
      const settled = vi.fn();
      const message = refusal(downloadImage('https://e.com/', deps)).finally(settled);
      await vi.advanceTimersByTimeAsync(14_999);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(await message).toMatch(/15 seconds/);
    }
    expect(lookup.fetch).not.toHaveBeenCalled();
    expect(request.fetch.mock.calls[0][1].signal!.aborted).toBe(true);
    expect(body.fetch.mock.calls[0][1].signal!.aborted).toBe(true);
  });

  it('is shared by all redirects', async () => {
    const deps = network();
    deps.fetch.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return redirect('/again');
    });
    const message = refusal(downloadImage('https://e.com/', deps));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await message).toMatch(/15 seconds/);
    expect(deps.fetch).toHaveBeenCalledTimes(3);
  });

  it('leaves no timer behind', async () => {
    await downloadImage('https://e.com/', network());
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('decodeImage', () => {
  const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

  it.each(IMAGES)('returns the exact bytes of %s', (type, bytes) => {
    const file = decodeImage(encode(bytes), 'mug.png');
    expect(file).toMatchObject({ name: 'mug.png', type });
    expect(new Uint8Array(file.bytes)).toEqual(bytes);
  });

  it('accepts a data: URL and ignores whitespace and the type it claims', () => {
    const wrapped = encode(PNG).replace(/(.{8})/g, '$1\r\n ');
    const file = decodeImage(` data:text/html;charset=utf-8;BASE64,${wrapped}`);
    expect(file).toMatchObject({ name: 'image', type: 'image/png' });
    expect(new Uint8Array(file.bytes)).toEqual(PNG);
  });

  it('cleans the file name', () => {
    expect(decodeImage(encode(PNG), '../a\\b\n.png').name).toBe('..ab.png');
  });

  it.each(NOT_IMAGES)('refuses %s', (_label, bytes) => {
    expect(() => decodeImage(encode(bytes))).toThrow(/JPEG, PNG, WebP or GIF/);
  });

  it.each([
    ['%%%%', /not valid base64/],
    ['iVBORw0KGgo=====', /not valid base64/],
    ['data:image/svg+xml,<svg/>', /must contain base64/],
    ['data:image/png;base64', /must contain base64/],
  ])('refuses %s', (text, rule) => {
    expect(() => decodeImage(text)).toThrow(ImageSourceError);
    expect(() => decodeImage(text)).toThrow(rule);
  });

  it('accepts exactly 2.5 MB and refuses one byte more before decoding', () => {
    const image = new Uint8Array(2.5 * MB + 1);
    image.set(PNG);
    expect(decodeImage(encode(image.subarray(0, -1))).bytes.byteLength).toBe(2.5 * MB);
    const decode = vi.spyOn(globalThis, 'atob');
    expect(() => decodeImage(encode(image))).toThrow(/2\.5 MB or smaller\. Pass a url/);
    expect(decode).not.toHaveBeenCalled();
    decode.mockRestore();
  });
});
