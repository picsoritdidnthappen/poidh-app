import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from '@testing-library/react';
import { getSenderKind } from '@/mcp/transactions';
import BountyFunding from '../BountyFunding';

jest.mock('@/mcp/transactions', () => ({ getSenderKind: jest.fn() }));
const kind = getSenderKind as jest.Mock;
const originalFetch = global.fetch;
const props = {
  network: 'base' as const,
  address: '0x00000000000000000000000000000000000000a1' as const,
  amount: '0.03',
  balance: BigInt('10000000000000000'),
  onRefresh: jest.fn(),
};
function openPreview() {
  fireEvent.click(screen.getByText('Preview funding from Solana USDC'));
  fireEvent.click(screen.getByText('Get estimate'));
}
beforeEach(() => {
  jest.clearAllMocks();
  kind.mockResolvedValue('eoa');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      minOut: '16000000000000000',
      expiresAt: Date.now() + 20000,
    }),
  });
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});
it.each(['0.01', '0.004', '0', '-1', 'NaN', '0.0100000000000000009', ''])(
  'hides for a funded or invalid reward %p',
  (amount) => {
    const { container } = render(<BountyFunding {...props} amount={amount} />);
    expect(container).toBeEmptyDOMElement();
  }
);
it('shows only the reward shortfall until requested and allows refreshing independently', () => {
  render(<BountyFunding {...props} />);
  expect(screen.getByText(/Short by 0.02 ETH on Base/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Refresh balance'));
  expect(props.onRefresh).toHaveBeenCalledTimes(1);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(kind).not.toHaveBeenCalled();
});
it('requests a sample and clears it on a size change', async () => {
  render(<BountyFunding {...props} />);
  openPreview();
  const link = await screen.findByText(/Review on Bitpont/);
  expect(link).toHaveAttribute(
    'href',
    'https://www.bitpont.com/bridge/solana/usdc/base/eth/'
  );
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByText(/0.10 USDC Bitpont fee/)).toBeInTheDocument();
  expect(screen.getByText(/falls short/)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith(
    '/api/bounty-funding?network=base&amount=25',
    { cache: 'no-store', signal: expect.any(AbortSignal) }
  );
  fireEvent.change(screen.getByLabelText('Example Solana USDC amount'), {
    target: { value: '100' },
  });
  expect(screen.queryByText(/Review on Bitpont/)).toBeNull();
});
it.each(['contract', 'unknown', 'eip7702'])(
  'keeps %s wallets out of checkout',
  async (sender) => {
    kind.mockResolvedValue(sender);
    render(<BountyFunding {...props} />);
    openPreview();
    await screen.findByText(/requires a verified/);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.queryByText(/Review on Bitpont/)).toBeNull();
  }
);
it('removes expired previews and their links', async () => {
  jest.useFakeTimers();
  render(<BountyFunding {...props} />);
  openPreview();
  await screen.findByText(/Review on Bitpont/);
  act(() => {
    jest.advanceTimersByTime(21000);
  });
  expect(screen.queryByText(/Review on Bitpont/)).toBeNull();
  expect(screen.getByText(/expired/)).toBeInTheDocument();
});
it('fails closed when the provider is unavailable', async () => {
  (global.fetch as jest.Mock).mockRejectedValue(new Error('failed'));
  render(<BountyFunding {...props} />);
  openPreview();
  await waitFor(() =>
    expect(screen.getByText(/No reliable estimate/)).toBeInTheDocument()
  );
  expect(screen.queryByText(/Review on Bitpont/)).toBeNull();
});

it('does not request a quote if the form closes during the sender check', async () => {
  let finish!: () => void;
  kind.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve('eoa');
      })
  );
  const { unmount } = render(<BountyFunding {...props} />);
  openPreview();
  unmount();
  await act(async () => finish());
  expect(global.fetch).not.toHaveBeenCalled();
});

it('cancels a stalled estimate and ignores its late result after retry', async () => {
  jest.useFakeTimers();
  let finish!: () => void;
  (global.fetch as jest.Mock).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ ok: false });
      })
  );
  render(<BountyFunding {...props} />);
  openPreview();
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  act(() => {
    jest.advanceTimersByTime(15000);
  });
  expect(screen.getByText('Get estimate')).toBeEnabled();
  expect((global.fetch as jest.Mock).mock.calls[0][1].signal.aborted).toBe(
    true
  );
  fireEvent.click(screen.getByText('Get estimate'));
  await screen.findByText(/Review on Bitpont/);
  await act(async () => finish());
  expect(screen.queryByText(/No reliable estimate/)).toBeNull();
  expect(screen.getByText(/Review on Bitpont/)).toBeInTheDocument();
});
