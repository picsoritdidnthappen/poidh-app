'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, UsersRound, X } from 'lucide-react';
import PatternAvatar from '@/components/global/PatternAvatar';

type Identity = { address: string; label: string; pfpUrl: string | null };
type Member = Identity & { transactions: number };
type Overview = {
  founder: Identity | null;
  stats: { totalRewardsPaid: number | null; activeRewards: number | null; bounties: number; completed: number; claims: number; transactions: number; members: number };
  members: Member[];
  topContributors: (Identity & { usd: number })[];
  topWinners: (Identity & { wins: number })[];
  contributorPricesAvailable: boolean;
};
type MemberPage = { items: Member[]; total: number; page: number; pageSize: number };
const CACHE_MS = 10 * 60 * 1000;
const number = (value: number) => value.toLocaleString('en-US');
const usd = (value: number | null) => value === null ? 'unavailable' : value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const PANEL = 'rounded-lg border border-white/20 bg-white/5 p-4';

async function fetchInfo<T>(params: URLSearchParams, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/album-info?${params.toString()}`, { signal });
  if (!response.ok) throw new Error('Unable to load album info');
  return response.json() as Promise<T>;
}

function Avatar({ person, size = 32 }: { person: Identity; size?: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className='relative inline-flex shrink-0 overflow-hidden rounded-full' style={{ width: size, height: size }}>
      {person.pfpUrl && !failed ? (
        <Image src={person.pfpUrl} alt='' width={size} height={size} unoptimized
          referrerPolicy='no-referrer' className='h-full w-full object-cover' onError={() => setFailed(true)} />
      ) : <PatternAvatar seed={person.address} size={size} />}
    </span>
  );
}

function Profile({ person, avatarOnly = false }: { person: Identity; avatarOnly?: boolean }) {
  return (
    <Link href={`/account/${encodeURIComponent(person.address)}`} prefetch={false}
      title={`${person.label} (${person.address})`} aria-label={avatarOnly ? `view ${person.label}'s profile` : undefined}
      className={`${avatarOnly ? 'inline-flex shrink-0' : 'flex w-full min-w-0'} items-center gap-2 rounded-full hover:opacity-80`}>
      <Avatar person={person} size={avatarOnly ? 32 : 28} />
      {!avatarOnly && <span className='min-w-0 flex-1 truncate text-sm'>{person.label}</span>}
    </Link>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <section className={PANEL}>{children}</section>;
}

function Ranking({ title, people, empty }: { title: string; people: { person: Identity; value: string }[]; empty: string }) {
  return (
    <Panel>
      <h2 className='mb-4 text-base font-semibold'>{title}</h2>
      {people.length ? <ol className='space-y-3'>
        {people.map(({ person, value }, index) => (
          <li key={person.address} className='flex min-w-0 items-center gap-2'>
            <span className='shrink-0 text-xs text-white/60'>{index + 1}.</span>
            <div className='min-w-0 flex-1 overflow-hidden'><Profile person={person} /></div>
            <span className='shrink-0 text-xs tabular-nums'>{value}</span>
          </li>
        ))}
      </ol> : <p className='text-sm text-white/60'>{empty}</p>}
    </Panel>
  );
}

function SidebarContent({ data, onMembers }: { data: Overview; onMembers: () => void }) {
  const stats = data.stats;
  const rows = [
    ['bounties', stats.bounties], ['completed', stats.completed], ['claims', stats.claims],
    ['transactions', stats.transactions], ['members', stats.members],
  ] as const;
  return (
    <div className='space-y-4'>
      <Panel>
        <h2 className='mb-4 text-base font-semibold'>album stats</h2>
        <div className='space-y-4'>
          <div title='Gross settled bounty value before fees, converted using the latest indexed prices'>
            <p className='text-sm text-white/70'>total rewards paid</p>
            <p className='mt-1 break-words text-2xl font-semibold tabular-nums'>{usd(stats.totalRewardsPaid)}</p>
          </div>
          <div title='Open and voting bounties, converted using the latest indexed prices'>
            <p className='text-sm text-white/70'>active rewards</p>
            <p className='mt-1 break-words text-xl font-semibold tabular-nums'>{usd(stats.activeRewards)}</p>
          </div>
        </div>
        <dl className='mt-4 space-y-2 border-t border-white/20 pt-4 text-sm'>
          {rows.map(([label, value]) => (
            <div key={label} className='flex items-center justify-between gap-3'>
              <dt className='text-white/70'>{label}</dt><dd className='tabular-nums'>{number(value)}</dd>
            </div>
          ))}
        </dl>
        <div className='mt-4 border-t border-white/20 pt-4'>
          <p className='mb-2 text-sm text-white/70' title='Creator of the earliest public indexed bounty in this album'>founder</p>
          {data.founder ? <Profile person={data.founder} /> : <p className='text-sm text-white/60'>no founder yet</p>}
        </div>
      </Panel>
      <Panel>
        <h2 className='mb-3 flex items-center gap-2 text-base font-semibold'><UsersRound size={19} className='text-poidhRed' /> community ({number(stats.members)})</h2>
        {data.members.length ? (
          <div className='grid grid-cols-6 justify-items-center gap-x-2 gap-y-3'>
            {data.members.map((person) => <Profile key={person.address} person={person} avatarOnly />)}
          </div>
        ) : <p className='text-sm text-white/60'>no members yet</p>}
        <button type='button' onClick={onMembers} className='mt-4 flex items-center gap-1 text-sm underline underline-offset-2 hover:no-underline'>
          view all members <ArrowRight size={16} className='text-poidhRed' />
        </button>
      </Panel>
      <Ranking title='💰 top contributors' people={data.topContributors.map((person) => ({ person, value: usd(person.usd) }))}
        empty={data.contributorPricesAvailable ? 'no contributions yet' : 'price data unavailable'} />
      <Ranking title='🏆 top winners' people={data.topWinners.map((person) => ({ person, value: `${number(person.wins)} ${person.wins === 1 ? 'win' : 'wins'}` }))}
        empty='no winners yet' />
    </div>
  );
}

function MembersDirectory({ album }: { album: string }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ['album-info-members', album, page, search],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ album, view: 'members', page: String(page) });
      if (search) params.set('q', search);
      return fetchInfo<MemberPage>(params, signal);
    },
    staleTime: CACHE_MS, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
  });
  const data = query.data;
  return (
    <div className='space-y-4'>
      <p className='text-sm text-white/70'>Members have at least 3 qualifying onchain transactions in this album.</p>
      <form className='flex gap-2' onSubmit={(event) => { event.preventDefault(); setPage(0); setSearch(input.trim().toLowerCase()); }}>
        <input aria-label='search by name or wallet address' placeholder='name or wallet address' value={input} maxLength={100}
          onChange={(event) => setInput(event.target.value)} className='min-w-0 flex-1 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/50' />
        <button type='submit' className='rounded-lg border border-white/30 px-3 text-sm hover:bg-white/10'>search</button>
      </form>
      {query.isPending ? <p className='py-6 text-center text-sm text-white/60'>loading members...</p> : query.isError || !data ? (
        <button type='button' className='text-sm underline' onClick={() => query.refetch()}>unable to load members — retry</button>
      ) : <>
        <p className='text-sm text-white/60'>{number(data.total)} {data.total === 1 ? 'member' : 'members'}</p>
        <ul className='divide-y divide-white/15'>
          {data.items.map((person) => (
            <li key={person.address} className='flex min-w-0 items-center justify-between gap-3 py-3'>
              <Profile person={person} /><span className='shrink-0 text-xs tabular-nums text-white/70'>{number(person.transactions)} txs</span>
            </li>
          ))}
        </ul>
        {data.total === 0 && <p className='text-sm text-white/60'>no matching members</p>}
        {(page > 0 || (page + 1) * data.pageSize < data.total) && <div className='flex items-center justify-between gap-2 text-sm'>
          <button type='button' disabled={page === 0} onClick={() => setPage((p) => p - 1)} className='flex items-center gap-1 disabled:opacity-40'><ArrowLeft size={16} /> previous</button>
          <span className='text-xs text-white/60'>page {page + 1}</span>
          <button type='button' disabled={(page + 1) * data.pageSize >= data.total} onClick={() => setPage((p) => p + 1)} className='flex items-center gap-1 disabled:opacity-40'>next <ArrowRight size={16} /></button>
        </div>}
      </>}
    </div>
  );
}

export default function AlbumSidebar({ album, infoOpen, onInfoClose }: { album: string; infoOpen: boolean; onInfoClose: () => void }) {
  const normalizedAlbum = album.toLowerCase();
  const [desktop, setDesktop] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const modalOpen = infoOpen || membersOpen;
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const element = dialog.current;
    if (modalOpen && element && !element.open) element.showModal();
    if (!modalOpen && element?.open) element.close();
  }, [modalOpen]);
  const query = useQuery({
    queryKey: ['album-info', normalizedAlbum],
    queryFn: ({ signal }) => fetchInfo<Overview>(new URLSearchParams({ album: normalizedAlbum }), signal),
    enabled: desktop || infoOpen,
    staleTime: CACHE_MS, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
  });
  const close = () => { setMembersOpen(false); onInfoClose(); };
  const renderInfo = () => query.isPending ? (
    <div className={`${PANEL} animate-pulse text-sm text-white/60`}>loading album info...</div>
  ) : query.isError || !query.data ? (
    <div className={PANEL}><p className='mb-3 text-sm text-white/70'>unable to load album info</p><button type='button' className='text-sm underline' onClick={() => query.refetch()}>retry</button></div>
  ) : <SidebarContent data={query.data} onMembers={() => setMembersOpen(true)} />;
  return (
    <>
      <aside aria-label='album info' className='hidden min-w-0 xl:block'>
        {desktop && renderInfo()}
      </aside>
      <dialog ref={dialog} aria-labelledby='album-info-title'
        onCancel={(event) => { event.preventDefault(); close(); }}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        className='fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-[20px] border border-[#D1ECFF] bg-poidhBlue p-0 text-white shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm dark:bg-[#132b47]'>
        {modalOpen && <div className='p-5'>
          <div className='mb-5 flex items-center justify-between gap-3'>
            <div className='flex min-w-0 items-center gap-2'>
              {membersOpen && infoOpen && <button type='button' aria-label='back to album info' onClick={() => setMembersOpen(false)}><ArrowLeft size={20} className='text-poidhRed' /></button>}
              <h2 id='album-info-title' className='truncate text-lg font-semibold'>{membersOpen ? 'community members' : 'album info'}</h2>
            </div>
            <button type='button' aria-label='close album info' onClick={close} className='shrink-0 p-1 hover:opacity-75'><X size={22} /></button>
          </div>
          {membersOpen ? <MembersDirectory album={normalizedAlbum} /> : renderInfo()}
        </div>}
      </dialog>
    </>
  );
}
