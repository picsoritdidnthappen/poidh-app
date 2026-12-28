/** @jest-environment node */

// Jest 27 lacks the fetch globals (same setup as bounty-drafts).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const undici = require('next/dist/compiled/undici');
Object.assign(globalThis, {
  Headers: undici.Headers,
  Request: undici.Request,
  Response: undici.Response,
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { GET } = require('../route') as typeof import('../route');
const fetchQuote = jest.fn();
const originalFetch = global.fetch;
const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const native = '0x0000000000000000000000000000000000000000';
function respond(overrides = {}, id = 8453, slug = 'base', amount = 25) {
  const data = {
    source: { chainId: 'solana:mainnet', address: usdc, decimals: 6 },
    destination: {
      chainId: 'evm:' + id,
      address: native,
      decimals: 18,
      isNative: true,
    },
    fee: {
      bps: 40,
      state: 'quoted',
      basis: 'source-input',
      sourceAsset: usdc,
      expectedBaseUnits: String(amount * 4000),
    },
    amount: String(amount * 1000000),
    outAmount: '10010',
    minOut: '10000',
    warning: null,
    additionalSourceFee: null,
    reviewUrl: `/bridge/solana/usdc/${slug}/eth/`,
    submitted: false,
    executable: false,
    expiresAt: Date.now() + 20000,
    ...overrides,
  };
  fetchQuote.mockResolvedValue({
    ok: true,
    json: async () => ({ state: 'available', data }),
  });
  return data;
}
function request(network = 'base', amount = 25) {
  return GET(
    new Request(
      `https://poidh.xyz/api/bounty-funding?network=${network}&amount=${amount}`,
      { headers: { cookie: 'private' } }
    )
  );
}

beforeEach(() => {
  global.fetch = fetchQuote;
  fetchQuote.mockReset();
});
afterAll(() => {
  global.fetch = originalFetch;
});
it.each([
  ['mainnet', 1, 'ethereum'],
  ['arbitrum', 42161, 'arbitrum'],
  ['base', 8453, 'base'],
] as const)(
  'quotes Solana USDC for %s without forwarding wallet or headers',
  async (network, id, slug) => {
    for (const size of [25, 100, 250]) {
      const { expiresAt } = respond({}, id, slug, size);
      const res = await request(network, size);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ minOut: '10000', expiresAt });
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const [url, init] =
        fetchQuote.mock.calls[fetchQuote.mock.calls.length - 1];
      expect(url).toBe('https://www.bitpont.com/api/v1/agent/bridge/quote');
      expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
      expect(JSON.parse(init.body)).toEqual({
        sourceChain: 'solana:mainnet',
        destinationChain: 'evm:' + id,
        from: usdc,
        to: native,
        amount: String(size * 1000000),
        slippageBps: 50,
      });
    }
  }
);
it('rejects unknown markets and amounts locally', async () => {
  expect((await request('degen')).status).toBe(400);
  expect((await request('base', 22)).status).toBe(400);
  expect(fetchQuote).not.toHaveBeenCalled();
});
it.each([
  { warning: 'high loss' },
  { submitted: true },
  { executable: true },
  { expiresAt: 0 },
  { minOut: '10011' },
  { minOut: '0' },
  { amount: '250' },
  { destination: { address: native } },
  { source: {} },
  { fee: { bps: 50 } },
  { reviewUrl: 'https://example.org/' },
  { additionalSourceFee: {} },
])('withholds unsafe or mismatched quotes %p', async (bad) => {
  respond(bad);
  expect((await request()).status).toBe(503);
});
it('does not expose failed upstream responses', async () => {
  fetchQuote.mockRejectedValue(new Error('timeout'));
  expect((await request()).status).toBe(503);
});
