import { useEffect, useRef, useState } from 'react';
import { formatEther, parseEther } from 'viem';
import { getSenderKind } from '@/mcp/transactions';
import { ETH_MIN_AMOUNT } from '@/utils/constants';
import {
  FundingNetwork,
  fundingMarkets,
  marketPath,
  sampleUsdc,
} from '@/utils/bountyFunding';

type Props = {
  network: FundingNetwork;
  address: `0x${string}`;
  amount: string;
  balance: bigint;
  onRefresh: () => void;
};

type Preview = { minOut: string; expiresAt: number };

export default function BountyFunding({
  network,
  address,
  amount,
  balance,
  onRefresh,
}: Props) {
  const [size, setSize] = useState<number>(sampleUsdc[0]);
  const [quote, setQuote] = useState<Preview>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const market = fundingMarkets[network];
  const cancelPreview = useRef<(() => void) | null>(null);

  // The form remounts this preview when the account or reward changes.
  useEffect(() => () => cancelPreview.current?.(), []);

  useEffect(() => {
    if (!quote) return;
    const timeout = setTimeout(() => {
      setQuote(undefined);
      setError('Estimate expired. Preview again for a new rate.');
    }, quote.expiresAt - Date.now());
    return () => clearTimeout(timeout);
  }, [quote]);

  if (
    !/^(?:\d+\.?\d*|\.\d+)$/.test(amount) ||
    (amount.split('.')[1]?.length ?? 0) > 18 ||
    amount.length > 39 ||
    Number(amount) < ETH_MIN_AMOUNT
  )
    return null;
  const missing = parseEther(amount.replace(/^\./, '0.')) - balance;
  if (missing <= 0n) return null;

  async function preview() {
    if (cancelPreview.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => {
      controller.abort();
      cancelPreview.current = null;
      setLoading(false);
      setError('Estimate timed out. Try again.');
    }, 15000);
    cancelPreview.current = () => {
      clearTimeout(timeout);
      controller.abort();
    };

    setLoading(true);
    setError('');
    setQuote(undefined);
    try {
      const sender = await getSenderKind(network, address);
      if (signal.aborted) return;
      if (sender !== 'eoa') {
        setError('Funding preview requires a verified standard wallet.');
        return;
      }
      const result = await fetch(
        `/api/bounty-funding?network=${network}&amount=${size}`,
        { cache: 'no-store', signal }
      );
      if (!result.ok) throw new Error();
      const data: Preview = await result.json();
      if (
        !Number.isSafeInteger(data.expiresAt) ||
        data.expiresAt <= Date.now() ||
        data.expiresAt > Date.now() + 60000 ||
        typeof data.minOut !== 'string' ||
        !/^[1-9]\d{0,35}$/.test(data.minOut)
      )
        throw new Error();
      if (!signal.aborted) setQuote(data);
    } catch {
      if (!signal.aborted)
        setError('No reliable estimate available. Try again later.');
    } finally {
      clearTimeout(timeout);
      if (!signal.aborted) {
        cancelPreview.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <div className='mt-2 space-y-2 text-xs normal-case text-white/80'>
      <p>
        Short by {formatEther(missing)} ETH on {market.name}, plus gas.{' '}
        <button type='button' className='underline' onClick={onRefresh}>
          Refresh balance
        </button>
      </p>
      <details>
        <summary className='cursor-pointer text-white'>
          Preview funding from Solana USDC
        </summary>
        <p className='my-2'>
          Bitpont charges 0.40% of the input. Other fees and gas apply. Choose
          an example amount.
        </p>
        <div className='flex flex-wrap gap-2'>
          <select
            aria-label='Example Solana USDC amount'
            className='rounded bg-slate-800 p-2 text-white'
            value={size}
            disabled={loading}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setError('');
              setQuote(undefined);
            }}
          >
            {sampleUsdc.map((n) => (
              <option key={n} value={n}>
                {n} USDC
              </option>
            ))}
          </select>
          <button
            type='button'
            className='rounded bg-white/10 px-3 py-2 text-white'
            disabled={loading}
            onClick={preview}
          >
            {loading ? 'Checking…' : 'Get estimate'}
          </button>
        </div>
        <div className='mt-2 space-y-2' aria-live='polite'>
          {error}
          {quote && (
            <>
              <p>
                Estimated minimum on {market.name}:{' '}
                {formatEther(BigInt(quote.minOut))} ETH. Includes a{' '}
                {(size * 0.004).toFixed(2)} USDC Bitpont fee.
              </p>
              {BigInt(quote.minOut) < missing && (
                <p>This example falls short of your reward.</p>
              )}
              <p>
                Re-enter your amount on Bitpont. Verify your connected address
                as the recipient, network and final quote before signing.
              </p>
              <a
                className='inline-block text-white underline'
                target='_blank'
                rel='noopener noreferrer'
                href={`https://www.bitpont.com${marketPath(network)}`}
                onClick={(e) => {
                  if (Date.now() >= quote.expiresAt) e.preventDefault();
                }}
              >
                Review on Bitpont (new tab)
              </a>
            </>
          )}
        </div>
      </details>
    </div>
  );
}
