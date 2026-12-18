import Voting from '@/components/bounty/Voting';
import VotingActivityConnected from '@/components/bounty/VotingActivityConnected';
import { Claim } from '@/utils/types';
import ClaimItem from './ClaimItem';

export default function ClaimList({
  claims,
  votingClaim,
}: {
  claims: Claim[];
  votingClaim: Claim | null;
}) {
  const isVotingOrAcceptedBounty =
    !!votingClaim || claims.some((claim) => claim.isAccepted);

  return (
    <>
      {votingClaim && (
        <div className='votingStarted w-full min-w-0 px-4 py-4 flex flex-col lg:grid lg:grid-cols-2 lg:gap-x-5 xl:gap-x-6 lg:px-0 lg:items-stretch lg:pt-9'>
          {/* Keep the claim's reaction controls in their own row below both panels. */}
          <div className='min-w-0 mt-5 lg:contents'>
            <ClaimItem
              claim={{
                ...votingClaim,
                isVotingOrAcceptedBounty,
              }}
            />
          </div>
          <div className='min-w-0 lg:col-start-2 lg:row-start-1 lg:flex'>
            <Voting
              bountyId={votingClaim.bountyId}
              isAcceptedBounty={votingClaim.isAccepted || claims.some((claim) => claim.isAccepted)}
              votingClaim={votingClaim}
            />
          </div>
          <div className='w-full min-w-0 lg:col-span-2'>
            <VotingActivityConnected bountyId={votingClaim.bountyId} />
          </div>
        </div>
      )}

      <div className='w-full min-w-0 py-12 flex flex-col gap-12 lg:grid lg:grid-cols-2 lg:gap-5 xl:gap-6 lg:py-6'>
        {votingClaim && claims.length > 1 && (
          <p className='lg:col-span-2'>other claims</p>
        )}
        {claims
          .filter((claim) => claim.id !== votingClaim?.id)
          .map((claim) => (
            <div
              key={`${claim.chainId}-${claim.id}`}
              className='min-w-0 otherClaims'
            >
              <ClaimItem claim={{ ...claim, isVotingOrAcceptedBounty }} />
            </div>
          ))}
      </div>
    </>
  );
}

export function ClaimItemSkeleton() {
  return (
    <div className='p-[2px] relative border-white/10 border-2 rounded-xl animate-pulse'>
      <div className='w-full aspect-square bg-white/10 rounded-[8px]' />

      <div className='p-3'>
        <div className='flex flex-col'>
          <div className='flex items-center h-6'>
            <div className='h-4 w-[60%] rounded bg-white/10' />
          </div>

          <div className='h-20 pt-1 space-y-2'>
            <div className='h-3 w-full rounded bg-white/10' />
            <div className='h-3 w-[80%] rounded bg-white/10' />
          </div>
        </div>

        <div className='mt-2 py-2 flex flex-row items-center justify-between border-t border-dashed border-white/20'>
          <div className='h-5 w-12 rounded bg-white/10' />
          <div className='h-5 w-32 rounded bg-white/10' />
        </div>

        <div className='flex items-center h-6'>
          <div className='h-4 w-24 rounded bg-white/10' />
        </div>
      </div>
    </div>
  );
}

export function ClaimListSkeleton({ count }: { count: number }) {
  return (
    <div className='w-full min-w-0 py-12 flex flex-col gap-12 lg:grid lg:grid-cols-2 lg:gap-5 xl:gap-6 lg:py-6'>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className='min-w-0'>
          <ClaimItemSkeleton />
        </div>
      ))}
    </div>
  );
}
