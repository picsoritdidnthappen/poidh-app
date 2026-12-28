import { NextResponse } from 'next/server';
import { z } from 'zod';
import { fundingMarkets, marketPath, sampleUsdc } from '@/utils/bountyFunding';

const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const native = '0x0000000000000000000000000000000000000000';
const wei = z.string().regex(/^[1-9]\d{0,35}$/);

const sample = z.object({
  network: z.enum(['base', 'arbitrum', 'mainnet']),
  amount: z.coerce
    .number()
    .refine((n) => sampleUsdc.some((size) => size === n)),
});

function unavailable() {
  return NextResponse.json(
    { error: 'Preview unavailable' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } }
  );
}

// Only nine fixed, address-free requests can reach Bitpont. Never forward a
// caller's URL, wallet, cookies, or arbitrary token pair.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const input = sample.safeParse({
    network: params.get('network'),
    amount: params.get('amount'),
  });
  if (!input.success)
    return NextResponse.json({ error: 'Invalid sample' }, { status: 400 });
  const { network, amount } = input.data;
  const destinationChain = `evm:${fundingMarkets[network].id}`;
  const units = String(amount * 1_000_000);
  try {
    const response = await fetch(
      'https://www.bitpont.com/api/v1/agent/bridge/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceChain: 'solana:mainnet',
          destinationChain,
          from: usdc,
          to: native,
          amount: units,
          slippageBps: 50,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
        next: { revalidate: 8 },
      }
    );
    if (!response.ok) return unavailable();

    const { data } = z
      .object({
        state: z.literal('available'),
        data: z.object({
          executable: z.literal(false),
          submitted: z.literal(false),
          source: z.object({
            chainId: z.literal('solana:mainnet'),
            address: z.literal(usdc),
            decimals: z.literal(6),
          }),
          destination: z.object({
            chainId: z.literal(destinationChain),
            address: z.literal(native),
            decimals: z.literal(18),
            isNative: z.literal(true),
          }),
          amount: z.literal(units),
          outAmount: wei,
          minOut: wei,
          reviewUrl: z.literal(marketPath(network)),
          fee: z.object({
            bps: z.literal(40),
            state: z.literal('quoted'),
            basis: z.literal('source-input'),
            sourceAsset: z.literal(usdc),
            expectedBaseUnits: z.literal(String(amount * 4000)),
          }),
          additionalSourceFee: z.null(),
          warning: z.null(),
          expiresAt: z.number().int(),
        }),
      })
      .parse(await response.json());
    const ttl = data.expiresAt - Date.now();
    if (
      ttl < 3000 ||
      ttl > 60000 ||
      BigInt(data.minOut) > BigInt(data.outAmount)
    )
      return unavailable();
    return NextResponse.json(
      { minOut: data.minOut, expiresAt: data.expiresAt },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return unavailable();
  }
}
