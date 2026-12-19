import abi from '@/constant/abi/abi';
import { useChainInfo } from '@/hooks/useChainInfo';
import { usePoidhWallet } from '@/hooks/usePoidhWallet';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { toastError } from '@/utils/errors';
import { formatEther, parseEther } from 'viem';
import { useAccount, useBalance, useWriteContract } from 'wagmi';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { trpc, trpcClient } from '@/trpc/client';
import { useAtomValue, useSetAtom } from 'jotai';
import { setLoadingAtom, pollingChainIdAtom } from '@/store/loading';
import { cn, formatAmountShort } from '@/utils/utils';
import JoinBountySuccessModal from './JoinBountySuccessModal';
import { DEGEN_MIN_AMOUNT, ETH_MIN_AMOUNT } from '@/utils/constants';
import { CloseIcon } from '@/components/global/Icons';

export default function FormJoinBounty({
  id,
  onChainId,
  currentAmount,
  open,
  onClose,
}: {
  id: number;
  onChainId: number;
  currentAmount: string;
  open: boolean;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState<string>('');
  const [showSuccess, setShowSuccess] = useState(false);
  const utils = trpc.useUtils();

  const account = useAccount();
  const writeContract = useWriteContract({});
  const chain = useChainInfo();
  const { data: balance } = useBalance({
    address: account.address,
    chainId: chain.id,
  });
  const { prepareWallet, validatePoidhTx } = usePoidhWallet();
  const setLoading = useSetAtom(setLoadingAtom);
  const setPollingChainId = useSetAtom(pollingChainIdAtom);
  const pollingChainId = useAtomValue(pollingChainIdAtom);

  const { data: quote } = trpc.web3.fetchPrice.useQuery(
    { currency: chain.currency },
    { enabled: open, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  // Derive the estimate from the current input and cached quote, so a quote
  // update never leaves a stale USD estimate in the form.
  const hasPrice = typeof quote === 'number' && Number.isFinite(quote) && quote > 0;
  const price = typeof quote === 'number' && hasPrice ? quote : 0;
  const enteredAmount = Number(amount);
  const usdPerToken = Number.isFinite(enteredAmount) && enteredAmount > 0 &&
    hasPrice && Number.isFinite(enteredAmount * price)
    ? enteredAmount * price
    : null;

  const currentReward = Number(formatEther(BigInt(currentAmount)));
  let newReward = currentReward + enteredAmount;
  try {
    // Use the actual wei sum to avoid double rounding near a cent boundary.
    if (amount && enteredAmount > 0) {
      newReward = Number(formatEther(BigInt(currentAmount) + parseEther(amount)));
    }
  } catch {
    // Keep incomplete inputs editable; the transaction handler is unchanged.
    newReward = NaN;
  }
  const totalUsd = usdPerToken !== null && Number.isFinite(newReward * price)
    ? (newReward * price).toFixed(2)
    : null;

  const bountyMutation = useMutation({
    mutationFn: async () => {
      await prepareWallet(chain.id);
      const { address, contractAddress } = await validatePoidhTx(chain);

      setLoading({ isLoading: true, status: 'Waiting for approval' });
      setPollingChainId(chain.id);

      await writeContract.writeContractAsync({
        abi,
        address: contractAddress,
        value: BigInt(parseEther(amount)),
        functionName: 'joinOpenBounty',
        args: [BigInt(onChainId)],
        chainId: chain.id,
      });

      for (let i = 0; i < 60; i++) {
        setLoading({ isLoading: true, status: `Indexing ${i}s...` });
        const participant = await trpcClient.bounties.isJoined.query({
          bountyId: Number(id),
          chainId: pollingChainId ?? chain.id,
          participantAddress: address,
        });
        if (participant) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }

      throw new Error('Failed to join bounty');
    },
    onSuccess: () => {
      setShowSuccess(true);
    },
    onError: (error) => {
      toastError('Failed to join bounty', error);
      setAmount('');
    },
    onSettled: () => {
      setPollingChainId(null);
      setLoading({ isLoading: false, status: '' });
    },
  });

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    if (raw.split(/[.,]/)[0].length > 20) return;

    setAmount(raw);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={() => {
          onClose();
          setAmount('');
        }}
        className='relative z-50'
      >
        <div className='fixed inset-0 bg-black/30 flex items-center justify-center p-4'>
          <DialogPanel className='w-full max-w-xs rounded-lg p-6 bg-poidhBlue/90 dark:bg-[#132b47] border border-[#D1ECFF] text-white relative'>
            <button
              onClick={() => {
                onClose();
                setAmount('');
              }}
              className='absolute top-4 right-4 text-white/80 hover:text-white transition-colors'
            >
              <CloseIcon size={12} />
            </button>
            <div className='flex flex-col items-start w-full'>
              <DialogTitle className='text-base mb-2 font-family-geist'>
                boost this bounty 📈
              </DialogTitle>
              <p className='text-sm text-white/80 mb-4'>
                increase the reward to help this bounty get completed
              </p>
              <div className='w-full rounded-md border border-[#D1ECFF]/40 bg-white/10 p-3 mb-4 text-sm space-y-2'>
                <p>
                  • funds aren’t locked — you can withdraw anytime before a
                  winner is proposed
                </p>
                <p>
                  • once a winner is proposed, you will have 48 hours to approve
                  or veto the claim{' '}
                  <span className='text-white/70'>
                    (voting power proportional to funds added)
                  </span>
                </p>
              </div>
              <div className='relative w-full'>
                <input
                  type='number'
                  step='any'
                  value={amount}
                  onChange={handleAmountChange}
                  placeholder={`amount in ${chain.currency}`}
                  className='border bg-transparent border-[#D1ECFF] py-2 px-2 rounded-md w-full pr-28 placeholder:text-slate-400 whitespace-nowrap'
                />
                {usdPerToken !== null && (
                  <span className='absolute right-4 top-1/2 -translate-y-1/2 text-gray-300 font-semibold pointer-events-none max-w-[120px] truncate text-right'>
                    (${usdPerToken.toFixed(2)})
                  </span>
                )}
              </div>
              <div className='min-h-[0.75rem] mb-1.5'>
                {account.address && balance && (
                  <p className='text-xs text-white/50 font-mono mt-1'>
                    balance:{' '}
                    {Number(parseFloat(formatEther(balance.value)).toFixed(4))}{' '}
                    {balance.symbol.toLowerCase()}
                  </p>
                )}
              </div>
              {amount && Number(amount) > 0 && Number.isFinite(newReward) && (
                <div className='w-full mb-2 space-y-0.5'>
                  <div className='flex items-center justify-between text-[13px] leading-tight font-mono'>
                    <span className='text-white/60'>current reward:</span>
                    <span className='text-right min-w-[110px] text-white/60 font-normal'>
                      {formatAmountShort({
                        amount: currentReward,
                        precision: 5,
                      })}{' '}
                      {chain.currency.toLowerCase()}
                    </span>
                  </div>
                  <div className='flex items-center justify-between text-[13px] leading-tight font-mono'>
                    <span className='text-white/60'>your contribution:</span>
                    <span className='text-right min-w-[110px] text-white/60 font-normal'>
                      +
                      {formatAmountShort({
                        amount: enteredAmount,
                        precision: 5,
                      })}{' '}
                      {chain.currency.toLowerCase()}
                    </span>
                  </div>
                  <div className='flex items-center justify-between text-[13px] leading-tight font-mono mt-1'>
                    <span className='text-white/60'>new total:</span>
                    <span className='text-right min-w-[110px] text-white/60 font-normal'>
                      {formatAmountShort({
                        amount: newReward,
                        precision: 5,
                      })}{' '}
                      {chain.currency.toLowerCase()}
                      {totalUsd !== null && (
                        <span className='ml-1'>
                          (
                          <span className='font-bold text-white'>
                            $
                            {totalUsd}
                          </span>
                          )
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>
            <button
              disabled={!amount}
              onClick={() => {
                if (account.address) {
                  const minValue =
                    chain.currency === 'degen'
                      ? DEGEN_MIN_AMOUNT
                      : ETH_MIN_AMOUNT;

                  if (Number(amount) < minValue) {
                    toast.error(
                      `minimum amount is ${minValue} ${chain.currency.toUpperCase()}`
                    );
                    return;
                  }

                  onClose();
                  bountyMutation.mutate();
                } else {
                  toast.error('Please connect wallet to continue');
                }
              }}
              className={cn(
                'w-full relative group',
                !amount && 'opacity-50 cursor-not-allowed'
              )}
            >
              <div className='absolute inset-0 bg-[#cf5d5d] rounded-md transform translate-y-[2px]'></div>
              <div className='relative bg-poidhRed text-white py-2 px-3 rounded-md  transition-all text-sm duration-75 group-hover:-translate-y-[1px] group-active:translate-y-[2px] flex items-center justify-center gap-1.5 border-2 border-t-[#ff6e6e] border-l-[#ff6e6e] border-r-[#cf5d5d] border-b-[#cf5d5d]'>
                <span className='drop-shadow-[1px_1px_0px_rgba(0,0,0,0.5)] tracking-wide'>
                  boost bounty
                </span>
              </div>
            </button>
          </DialogPanel>
        </div>
      </Dialog>
      <JoinBountySuccessModal
        open={showSuccess}
        onClose={() => {
          setShowSuccess(false);
          setAmount('');
          utils.bounties.participations.refetch();
        }}
        joinedAmount={amount}
        bountyId={id}
      />
    </>
  );
}
