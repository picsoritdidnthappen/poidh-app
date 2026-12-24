'use client';

import { useEffect, useRef, useState } from 'react';
import { useAccount } from 'wagmi';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import DisplayAddress from '@/components/global/DisplayAddress';
import { useTheme } from '@/context/ThemeContext';

export default function NftsPage() {
  const { theme } = useTheme();
  const { address, connector } = useAccount();
  const { openConnectModal } = useConnectModal();
  const connect = useRef(openConnectModal);
  const host = useRef(null);
  const client = useRef(null);
  const [profiles, setProfiles] = useState([]);

  useEffect(() => { connect.current = openConnectModal; }, [openConnectModal]);
  useEffect(() => {
    const market = mountMarket(host.current, () => connect.current?.(), setProfiles);
    client.current = market;
    return () => { market.dispose(); client.current = null; };
  }, []);

  useEffect(() => {
    const market = client.current;
    let current = true;
    market.setWallet(null, null);
    if (address && connector) {
      Promise.resolve().then(() => connector.getProvider()).then(provider => {
        if (current && provider?.request) market.setWallet(address.toLowerCase(), provider);
      }).catch(() => { if (current) market.unavailable(); });
    }
    return () => { current = false; };
  }, [address, connector]);

  return (
    <main className="max-w-7xl mx-auto min-h-screen px-3 sm:px-8 pt-8 pb-24 font-mono text-white">
      <h1 className="text-3xl font-bold mb-2">NFT marketplace</h1>
      <p className="text-sm mb-1">Trade winning v3 claims on Ethereum, Base and Arbitrum.</p>
      <p className="text-sm text-white/80 mb-6">v1 and reissued v2 NFTs coming soon.</p>
      <div ref={host} data-theme={theme}>
        {/* Light DOM keeps the app's Tailwind styles and tRPC context available. */}
        {profiles.map(({ slot, address }) => (
          <span key={slot} slot={slot} className="inline-flex items-center min-w-0 max-w-full">
            <DisplayAddress
              address={address}
              pfpSize={20}
              showPfpIfExists
              showFallbackPfp
              showLoadingSkeleton
              linkToProfile={false}
            />
          </span>
        ))}
      </div>
    </main>
  );
}

/*
 Adapted from https://github.com/hungraw/proofmart
MIT License

Copyright (c) 2026 Nguyễn Tuấn Hưng

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
function mountMarket(host, connectWallet, setProfiles) {
  // Isolate the vendored selectors from poidh's layout, wallet dialogs and navigation.
  const root = host.shadowRoot || host.attachShadow({mode:"open"});
  const shell = document.createElement("div");
  shell.className = "market";
  const style = document.createElement("style");
  style.textContent = `*{box-sizing:border-box;margin:0}
:host([data-theme=dark]){color-scheme:dark;--bg:#0d1b2e;--bar:#132b47;--fg:#fff;--mute:rgba(255,255,255,.62);--line:rgba(255,255,255,.12);--strong:rgba(255,255,255,.24);--tint:rgba(255,255,255,.08);--card:#1a3a5c;--acc:#f45b5b;--acc-tint:rgba(244,91,91,.18);--acc-ink:#f45b5b;--chip:rgba(31,111,178,.4);--chip-ink:#8ccaff;--soft:rgba(255,255,255,.06);--soft-line:rgba(255,255,255,.1)}
:host([data-theme=christmas]){color-scheme:dark;--bg:#0f2a1d;--bar:#11301f;--fg:#f7faf8;--mute:rgba(247,250,248,.62);--line:rgba(255,255,255,.12);--strong:rgba(255,255,255,.24);--tint:rgba(255,255,255,.08);--card:#17402b;--acc:#d8393a;--acc-tint:rgba(216,57,58,.2);--acc-ink:#e2474a;--chip:rgba(245,201,92,.16);--chip-ink:#f5c95c;--soft:rgba(255,255,255,.05);--soft-line:rgba(255,255,255,.1)}
:host{--bg:#f3f6fa;--bar:#fff;--fg:#14243a;--mute:#5d6e84;--line:#e1e8f0;--strong:#cfd9e5;--tint:#e9eff6;--card:#fff;--acc:#e06666;--acc-tint:#fde9e9;--acc-ink:#c04646;--chip:#e7f0fb;--chip-ink:#2f6db5;--soft:rgba(255,255,255,.55);--soft-line:rgba(207,217,229,.55);--sans:Geist,system-ui,sans-serif;--mono:"Geist Mono",ui-monospace,Menlo,monospace}
.market{background:var(--bg);color:var(--fg);font:14px/1.5 var(--sans);-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;cursor:pointer}
button:disabled{opacity:.5;cursor:default}.btn{white-space:nowrap}.line{display:flex;gap:.3em;white-space:nowrap;min-width:0}.line>span:first-child{overflow:hidden;text-overflow:ellipsis}.line>span+span{flex:none}
[hidden]{display:none!important}
a{color:var(--chip-ink)}
header{display:flex;align-items:center;gap:20px;padding:16px 40px;border-bottom:1px solid var(--line);background:var(--bar);position:sticky;top:0;z-index:2}
.logo{font:500 15px var(--mono);color:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:8px;position:relative}.logo svg{width:20px;height:20px}.logo b{color:#2e83db;font-weight:700}:host([data-theme=dark]) .logo b,:host([data-theme=christmas]) .logo b{color:#e84c4c}
.logo .hat{display:none;position:absolute;left:-5px;top:-11px;width:17px;height:17px;transform:rotate(-18deg)}:host([data-theme=christmas]) .logo .hat{display:block}
.pill{position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;height:30px;border-radius:9px;background:rgba(239,246,255,.78);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border:.5px solid rgba(20,60,110,.12);box-shadow:0 .5px 1.5px rgba(20,40,80,.06),0 2px 8px -4px rgba(20,40,80,.08);font-size:11.5px;color:#8392a6;white-space:nowrap;letter-spacing:.01em}
.pill>span{position:relative;display:flex;align-items:baseline;gap:6px;padding:0 14px;line-height:28px}.pill>span+span::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:.5px;background:rgba(20,60,110,.16)}.pill b{font:500 12.5px var(--mono);color:#1f5fa6;letter-spacing:-.01em}.pill .sk.l{display:inline-block;height:.72em;margin:0;vertical-align:baseline}
:host([data-theme=dark]) .pill,:host([data-theme=christmas]) .pill{background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(150,205,255,.06));border-color:rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 6px 18px -6px rgba(0,0,0,.5);color:rgba(215,235,255,.62)}:host([data-theme=dark]) .pill>span+span::before,:host([data-theme=christmas]) .pill>span+span::before{background:linear-gradient(transparent,rgba(255,255,255,.22),transparent)}:host([data-theme=dark]) .pill b,:host([data-theme=christmas]) .pill b{color:#eaf5ff}
header{background:color-mix(in srgb,var(--bar) 82%,transparent);-webkit-backdrop-filter:saturate(180%) blur(16px);backdrop-filter:saturate(180%) blur(16px)}
.card{position:relative}.card .usd:empty{display:block}.card .usd{min-height:14px}.ghost{cursor:default;pointer-events:none}.ghost .t .sk{margin:.2em 0 .5em}.ghost .price .sk{width:58px;height:11px;margin:3px 0 4px auto}.card .meta{justify-content:flex-end}.card .price{text-align:right}
.corner{position:absolute;left:-1px;bottom:-1px;width:24px;height:24px;background:var(--c);border-bottom-left-radius:12px;-webkit-mask:radial-gradient(circle at 100% 0,transparent 17px,#000 17.5px);mask:radial-gradient(circle at 100% 0,transparent 17px,#000 17.5px)}.c42161{--c:#7cc3f5}.c8453{--c:#0052ff}.c1{--c:#627eea}
.usd{display:block;color:var(--mute);font:11px var(--sans);text-align:right}.usd:empty{display:none}.buybox .pay b{display:inline}.buybox .pay .usd{display:inline;font:13px var(--mono);margin-left:8px}
.facts a{font:13px var(--mono);text-decoration:none}.facts a:hover{text-decoration:underline}
.shead .back{font-size:13px;color:var(--mute);text-decoration:none}.shead .back:hover{color:var(--fg)}.sname{display:flex;align-items:baseline;gap:18px;flex-wrap:wrap;margin-top:10px}.sname h1{font-size:34px}.addr{border:0;background:none;padding:0;font:inherit;letter-spacing:inherit;cursor:copy}.slinks{display:flex;gap:14px;font:12px var(--mono)}.slinks a{color:var(--mute);text-decoration:none}.slinks a:hover{color:var(--chip-ink)}
@media(max-width:1060px){header{flex-wrap:wrap}.pill{position:static;transform:none;order:9;margin:0 auto}}
nav{display:flex;gap:4px}
nav button{border:0;background:none;color:var(--mute);padding:6px 12px;border-radius:8px}
nav button.on{color:var(--fg);background:var(--tint)}
.right{margin-left:auto;display:flex;gap:10px;align-items:center;min-width:0}.ico{padding:8px;display:grid;place-items:center;color:var(--mute)}.ico:hover{color:var(--fg)}.ico svg{width:16px;height:16px}.right .btn{flex:none}
.owed{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:13px var(--mono);background:var(--acc-tint);color:var(--acc-ink);padding:6px 12px;border-radius:999px;border:0}
.btn{font-weight:500;font-size:13px;border:1px solid var(--strong);background:var(--card);padding:8px 14px;border-radius:8px}
.btn.primary{background:var(--acc-ink);border-color:var(--acc-ink);color:#fff}
.btn.primary:hover:not(:disabled){filter:brightness(1.06)}
.mono{font-family:var(--mono)}
h1{font:500 40px/1.05 var(--mono);letter-spacing:-.03em}
.poidh{font:700 1em var(--mono);color:#d8393a}
.split{flex-basis:100%;font:12px var(--mono);color:var(--mute)}.split summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:6px}.split summary::-webkit-details-marker{display:none}
.split summary svg{width:12px;transition:transform .2s}.split[open] summary svg{transform:rotate(180deg)}
.split .bar2{display:flex;height:6px;border-radius:3px;overflow:hidden;margin:10px 0 8px;background:var(--line)}.split .bar2 i{flex:1;background:var(--chip-ink)}.split .bar2 i+i{flex:none;width:5%;background:#e2504f}
.split div div{display:flex;justify-content:space-between;padding:3px 0}.buybox .split b{font:500 12px var(--mono);display:inline;color:var(--fg)}.buybox .split div div:first-of-type b{color:var(--chip-ink)}.buybox .split div div:nth-of-type(2) b{color:#d8393a}
@media(prefers-reduced-motion:reduce){.split summary svg{transition:none}}
.count{color:var(--mute);font-size:13px;white-space:nowrap}.count .sk{width:70px}
.bar{display:flex;gap:10px;padding:28px 40px 22px;align-items:center;flex-wrap:wrap}
.seg{display:flex;gap:2px;background:var(--tint);padding:3px;border-radius:10px}
.seg button{border:0;background:none;padding:6px 12px;border-radius:8px;font-size:13px;color:var(--mute);display:inline-flex;align-items:center;gap:6px}
.seg button.on{background:var(--card);color:var(--fg);box-shadow:0 1px 2px rgba(0,0,0,.07)}
.seg svg{width:15px;height:15px;flex:none}
.net button span{display:none}.net button.on span{display:inline}
.sort{margin-left:auto;border:0;background:none;color:var(--mute);font-size:13px}.sort b{color:var(--fg);font-weight:500}
main{padding:0 40px 80px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:24px 20px}
.card{cursor:pointer;background:var(--soft);border:1px solid var(--soft-line);border-radius:12px;padding:5px 5px 9px;text-align:left;width:100%;transition:transform .2s,background .2s}.card .ph{border-radius:8px}.card .t,.card .meta{padding:0 5px}
.card:hover{transform:translateY(-2px);background:var(--card)}
.ph{aspect-ratio:1;background:var(--tint);border-radius:7px;display:grid;place-items:center;color:var(--mute);font-size:12px;overflow:hidden;text-align:center}
.ph img{width:100%;height:100%;object-fit:cover;display:block}
.panel>.ph,.side>.ph{aspect-ratio:auto;height:var(--ph);cursor:zoom-in}.panel{--ph:max(180px,calc(100vh - 445px))}.side{--ph:max(180px,calc(100vh - 470px))}.panel>.ph:has(img),.side>.ph:has(img){background:none}
.panel>.ph img,.side>.ph img{object-fit:contain;width:auto;max-width:100%;max-height:var(--ph);border-radius:7px}
.zoom{position:fixed;inset:0;z-index:9;background:rgba(10,18,30,.92);display:grid;place-items:center;cursor:zoom-out}.zoom img{max-width:100vw;max-height:100vh;object-fit:contain}
.t{margin-top:10px;font-size:13px;line-height:1.3;height:2.6em;overflow:hidden;overflow-wrap:anywhere;font-family:var(--mono)}
.meta{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap}
.chip{font-size:12px;color:var(--chip-ink);background:var(--chip);padding:2px 9px;border-radius:999px;white-space:nowrap}
.price{font:500 14px var(--mono);min-width:0;overflow-wrap:anywhere}
.rows{display:grid;grid-template-columns:1fr 420px;gap:28px}
.row{display:grid;grid-template-columns:52px 1fr 130px 80px 110px;gap:14px;align-items:center;padding:9px 12px;border:0;border-bottom:1px solid var(--line);background:none;width:100%;text-align:left;border-radius:10px}
.row:hover,.row.on{background:var(--card);box-shadow:0 1px 3px rgba(0,0,0,.06)}
.row .ph{width:52px;height:52px}
.row .ph .btn,.irow .ph .btn{display:none}
.row .t{margin:0;height:auto;font-size:14px}.row .t small{display:none;color:var(--mute);font:12px var(--mono)}
.row .price{text-align:right}
.side{position:sticky;top:84px;align-self:start;background:var(--card);border-radius:16px;padding:18px;border:1px solid var(--line)}.side:empty{display:none}.rows:has(.side:empty){grid-template-columns:1fr}
.empty{color:var(--mute);padding:40px 0}
.scrim{position:fixed;inset:0;background:rgba(20,36,58,.2);display:none;z-index:3}
.panel{position:fixed;top:0;right:0;bottom:0;width:440px;background:var(--card);border-left:1px solid var(--line);padding:22px;overflow:auto;transform:translateX(100%);transition:transform .16s cubic-bezier(.2,.7,.2,1);z-index:4}
.market.open .scrim{display:block}.market.open .panel{transform:none}
.panel>h2{font:500 20px/1.2 var(--mono);margin:16px 0 4px}
.dh{display:flex;align-items:baseline;gap:14px;margin:16px 0 14px;font:500 20px/1.25 var(--mono)}
.dh h2{flex:1;min-width:0;font:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dh h2.run{text-overflow:clip}.dh h2 span{display:inline-block}
.dh h2.run span{animation:mq var(--t) linear infinite}@keyframes mq{0%,18%{transform:none}72%,100%{transform:translateX(var(--d))}}
.dh>div{flex:none;display:flex;align-items:center;gap:8px;color:var(--mute)}.dh svg{width:.8em;height:.8em}.dh a{color:inherit;text-decoration:none}.dh a:hover{color:var(--chip-ink)}
.sk{background:linear-gradient(90deg,var(--tint) 30%,var(--bg) 50%,var(--tint) 70%) 0 0/300% 100%;animation:sk 1.8s ease-in-out infinite;border-radius:6px}
.sk.l{display:block;height:.8em;margin:.45em 0;max-width:100%}.sk.l+.sk.l{width:55%}.cell .sk{width:80px}.sk.ph{background-color:var(--tint)}@keyframes sk{to{background-position:-100% 0}}
@media(prefers-reduced-motion:reduce){.sk,.dh h2.run span{animation:none}}
.ownbar{display:flex;align-items:center;gap:14px;margin-bottom:16px;flex-wrap:wrap}.ownbar .own{margin:0}.ownbar .note{margin:0}
.findwrap summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:6px;color:var(--chip-ink);font-size:13px}.findwrap summary::-webkit-details-marker{display:none}
.findwrap summary svg{width:12px;transition:transform .2s}.findwrap[open] summary svg{transform:rotate(180deg)}.findwrap .find{margin-top:12px}
#walletBtn.out{color:var(--acc-ink);border-color:var(--acc-ink)}
.lore{margin:0 0 14px;border:1px solid var(--line);border-radius:10px;background:var(--tint);font-size:13px}
.lore>summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;font:12.5px var(--mono);color:var(--mute)}.lore>summary::-webkit-details-marker{display:none}
.lore>summary b{font-weight:500;color:var(--fg)}.lore>summary .sk{width:90px;margin:0}.lore>summary svg{width:12px;flex:none;transition:transform .2s}.lore[open]>summary svg{transform:rotate(180deg)}
.lore .in{padding:0 14px 14px;display:grid;gap:10px}.lore .in>.sk{width:100%}
.ask{padding-left:12px;border-left:2px solid var(--strong);line-height:1.5}.ask p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ask .more{font:12px var(--mono);color:var(--chip-ink);text-decoration:none;display:inline-block;margin-top:3px}.ask .more:hover{text-decoration:underline}
.av{display:inline-block;width:15px;height:15px;border-radius:50%;vertical-align:-3px;margin-right:6px;box-shadow:0 0 0 1.5px var(--card)}
.ans{display:grid;grid-template-columns:18px 48px 1fr;gap:8px;align-items:center;line-height:1.45;overflow-wrap:anywhere}
.ans .hook{width:14px;height:22px;border-left:2px solid var(--strong);border-bottom:2px solid var(--strong);border-bottom-left-radius:8px;align-self:start}
.ans .th{position:relative;width:48px;height:48px}.ans .th .ph{width:48px;height:48px;border-radius:8px;font-size:0}
.ans .th i{position:absolute;right:-4px;bottom:-4px;width:17px;height:17px;border-radius:50%;background:#1f9d55;color:#fff;font:700 10px/17px var(--sans);text-align:center;font-style:normal;box-shadow:0 0 0 2px var(--tint)}
@media(prefers-reduced-motion:reduce){.lore>summary svg{transition:none}}
.facts div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}
.facts span:first-child{color:var(--mute)}
.copy{border:0;background:none;font:13px var(--mono);padding:2px 6px;margin:-2px -6px;border-radius:6px;cursor:copy;transition:background .15s}.copy:hover{background:var(--tint)}
.copy.done{color:var(--chip-ink)}
.ph.hasshare{position:relative}.frame{position:relative;display:inline-block;max-width:100%;line-height:0}
.share{position:absolute;left:10px;top:10px;z-index:1;width:38px;height:38px;border-radius:50%;border:.5px solid rgba(255,255,255,.45);background:rgba(18,28,42,.42);-webkit-backdrop-filter:blur(12px) saturate(160%);backdrop-filter:blur(12px) saturate(160%);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.18);transition:background .15s,transform .15s}
.share:hover{background:rgba(18,28,42,.6);transform:scale(1.05)}.share.done{background:rgba(31,157,85,.85)}.share svg{width:16px;height:16px}
@media(prefers-reduced-motion:reduce){.share{transition:none}}
.plus{width:36px;height:36px;padding:0;border-radius:10px;border:.5px solid rgba(20,60,110,.14);background:rgba(239,246,255,.78);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);box-shadow:0 .5px 1.5px rgba(20,40,80,.06),0 2px 8px -4px rgba(20,40,80,.1);color:#1f5fa6;display:grid;place-items:center;cursor:pointer;transition:transform .15s}.plus:hover{transform:scale(1.05)}.plus svg{width:15px;height:15px}
:host([data-theme=christmas]) .plus,:host([data-theme=dark]) .plus{background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(150,205,255,.06));border-color:rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 6px 18px -6px rgba(0,0,0,.5);color:#eaf5ff}
.panel.lp{display:flex;flex-direction:column;padding:0}.panel.lp>.x{position:absolute;top:14px;right:14px;margin:0}
.lp .top{padding:22px 22px 12px}.lp h2{font:500 20px var(--mono);margin:0;letter-spacing:-.01em}.lp .cnt{font:12px var(--sans);color:var(--mute);margin-top:3px;min-height:1.3em}
.lp .find{display:flex;gap:8px;margin-top:18px}.lp .q{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:10px;background:var(--tint);color:var(--mute)}.lp .q svg{width:14px;height:14px;flex:none}.lp .q input{flex:1;min-width:0;border:0;background:none;outline:none;font:13px var(--sans);color:var(--fg);padding:0}
.lp .nets button{padding:0;width:30px;height:30px;justify-content:center}.lp .nets button:first-child{width:auto;padding:0 9px}.lp .nets svg{width:15px;height:15px}
.lp .gridw{flex:none;height:calc((min(440px,100vw) - 74px) * .75 + 46px);overflow:auto;padding:6px 22px 22px;-webkit-mask:linear-gradient(transparent,#000 8px,#000 calc(100% - 24px),transparent);mask:linear-gradient(transparent,#000 8px,#000 calc(100% - 24px),transparent)}
.lp .g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.lp .g .empty{grid-column:1/-1;padding:30px 0}
.lp .tile{position:relative;padding:0;border:0;background:none;border-radius:10px;cursor:pointer;aspect-ratio:1}.lp .tile .ph{width:100%;height:100%;border-radius:10px;font-size:8.5px;line-height:1.2;padding:3px;box-sizing:border-box}.lp .tile .ph:has(img){padding:0}.lp .tile .ph img{border-radius:10px}
.lp .tile em{display:none;position:absolute;left:5px;bottom:5px;font:500 10px var(--mono);font-style:normal;color:#fff;padding:1px 5px;border-radius:5px;background:rgba(18,28,42,.5);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.lp .tile.on em{display:block}.lp .tile.on::after{content:"";position:absolute;inset:-3px;border-radius:13px;box-shadow:0 0 0 2px var(--fg)}
.lp .tile.on::before{content:"✓";position:absolute;top:5px;right:5px;width:18px;height:18px;border-radius:50%;background:var(--fg);color:var(--bg);font:600 11px/18px var(--sans);text-align:center;z-index:1}
.lp .dock{flex:1 0 auto;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:8px 22px 24px}.lp .dock>*{flex:none;margin:0}.lp .dock .hint{text-align:center;font:13px var(--sans);color:var(--mute)}
.lp .qrow{display:flex;align-items:center;gap:12px}.lp .qrow .ph{width:48px;height:48px;border-radius:10px;flex:none}.lp .qrow .nm{flex:1;min-width:0}.lp .qrow b{display:block;font:500 13px var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lp .qrow small{font:11.5px var(--sans);color:var(--mute)}
.lp .px{flex:none;display:flex;align-items:center;width:132px;height:52px;padding:0 16px;border-radius:13px;background:var(--tint);cursor:text}.lp .px .eth-input{font:300 24px/1 var(--sans);font-style:normal;color:var(--mute);padding-right:8px}.lp .px input{flex:1;min-width:0;width:100%;border:0;background:none;outline:none;padding:0;text-align:right;font:500 24px/1 var(--mono);letter-spacing:-.02em;color:var(--fg)}.lp .px:focus-within{box-shadow:0 0 0 2px var(--strong)}
.lp .you{min-height:18px}.lp .you .split>summary{display:flex;justify-content:flex-end;align-items:center;gap:4px}.lp .you .split b{font:500 12px var(--mono);color:var(--fg)}.lp .you .note{text-align:right;margin:0}
.lp .go{width:100%;height:48px;border:0;border-radius:13px;background:var(--fg);color:var(--bg);font:500 15px var(--sans);cursor:pointer;transition:opacity .15s}.lp .go:disabled{opacity:.35;cursor:default}
.lp .qst{text-align:center;font:12px var(--sans);color:var(--mute);min-height:1.3em}.lp .qst.err{color:var(--acc-ink)}
@media(max-width:640px){.lp .gridw{height:calc((100vw - 74px) * .5 + 36px)}}
.linkish{border:0;background:none;color:var(--chip-ink);padding:0;text-decoration:underline;font-size:13px}.facts span:last-child{font-family:var(--mono);text-align:right;word-break:break-all}
.buybox{margin-top:18px;display:flex;align-items:center;justify-content:space-between;gap:6px 14px;flex-wrap:wrap}.buybox>.note{flex-basis:100%;margin:0}
.buybox b{font:500 22px var(--mono);display:block}.buybox small{color:var(--mute);font:12px var(--mono)}
.buybox .btn{padding:11px 24px;font-size:15px}
.ph .btn{max-width:90%;overflow-wrap:anywhere}
.narrow{max-width:140px}.gap{margin-top:14px}
.x{position:sticky;top:0;display:block;margin:-8px -8px -36px auto;width:44px;height:44px;border:0;border-radius:999px;background:var(--fg);color:var(--bg);box-shadow:0 2px 10px rgba(0,0,0,.25);font-size:22px;line-height:1;z-index:2;transition:transform .15s}.x:hover{transform:scale(1.06)}
.note{font-size:12px;color:var(--mute);margin-top:12px}
.err{color:var(--acc-ink)}
input{font:14px var(--mono);border:1px solid var(--strong);border-radius:8px;padding:9px 11px;width:100%;background:var(--card);color:var(--fg)}
label{display:block;font-size:12px;color:var(--mute);margin:12px 0 4px}
section h3{font:500 15px var(--mono);margin:30px 0 12px}
.mute{color:var(--mute)}
.yhead{display:flex;align-items:center;gap:32px;flex-wrap:wrap;padding:40px 0 24px}
.owedbar{margin-left:auto;width:min(100%,380px);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px 8px}
.owedbar small{display:block;font-size:12px;padding-bottom:6px}.ohead{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding-bottom:6px}.ohead b{font:500 15px var(--mono)}
.orow{display:flex;align-items:center;gap:14px;min-height:38px;font-size:13px;border-top:1px solid var(--line)}.orow>.mono,.orow>.sk{margin-left:auto;white-space:nowrap}.orow .note{margin:0}.orow .sk.l{width:64px;margin:0}
.dotted{border:0;background:none;padding:6px 0;color:var(--acc-ink);font-weight:500;text-decoration:underline dotted;text-underline-offset:4px}.dotted:hover{text-decoration-style:solid}
.tag{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.tag svg{width:14px;height:14px;flex:none}
.search{position:relative;display:flex;align-items:center;width:240px;margin:0}.search svg{position:absolute;left:11px;width:14px;height:14px;color:var(--mute);pointer-events:none}
.search input{background:var(--tint);border:1px solid transparent;border-radius:10px;padding:7px 12px 7px 32px;font:13px var(--sans)}.search input:focus{outline:none;background:var(--card);border-color:var(--strong)}
.own{display:inline-flex;margin-bottom:16px}.own b{font-weight:500;margin-left:4px}
.inv{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:4px 20px}
.irow{display:grid;grid-template-columns:52px minmax(0,1fr) 140px 76px 110px 92px;gap:16px;align-items:center;padding:12px 0}
.item{border-top:1px solid var(--line)}
.cols{font-size:12px;color:var(--mute);padding:10px 0 8px}
.irow .ph{width:52px;height:52px}
.tt{font:14px/1.35 var(--mono);overflow-wrap:anywhere}.tt small{display:none;color:var(--mute);font:12px var(--sans)}.tt .note{display:block;margin-top:4px}
.coll{font:13px/1.35 var(--mono);color:var(--mute)}
.irow .chip{justify-self:start}.chip.held{background:var(--tint);color:var(--mute)}
.irow .btn{justify-self:end;min-width:84px}
.sell{max-width:560px;margin:-4px 0 16px 68px}.sell label{margin-top:0}
.findwrap{border-top:1px solid var(--line);padding:14px 0;text-align:center}.find{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;font-size:13px}.find .err{flex-basis:100%;margin:0}.find select{padding:7px 10px}
.wallets{display:grid;gap:8px;margin-top:14px}
.wallets button{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--card);text-align:left}
.wallets img{width:24px;height:24px}
.market{min-height:100vh;display:flex;flex-direction:column}#view{flex:1}
footer{margin-top:56px;border-top:1px solid var(--line);background:var(--bar);padding:22px 40px;color:var(--mute);font-size:13px;display:flex;align-items:center;justify-content:flex-end;gap:12px 24px;flex-wrap:wrap}footer .links{display:flex;gap:20px}footer a,footer button{border:0;background:none;padding:0;font:inherit;color:var(--mute);text-decoration:underline;text-underline-offset:3px;cursor:pointer}footer a:hover,footer button:hover{color:var(--fg)}
@media(max-width:1200px){.row{grid-template-columns:52px 1fr 90px}.row .hide{display:none}.row .t small{display:block}}
@media(max-width:900px){.rows{grid-template-columns:1fr}.side{display:none}}
@media(max-width:760px){.cols,.coll,.irow .price{display:none}.cols+.item{border-top:0}.irow{grid-template-columns:44px minmax(0,1fr) auto;grid-template-rows:auto auto;row-gap:6px}.irow .ph{width:44px;height:44px;grid-row:span 2}.tt{grid-row:span 2}.tt small{display:block}.irow .chip{justify-self:end}.sell{margin-left:0}.owedbar{margin:0}.search{width:100%}.inv{padding:4px 14px}}
@media(max-width:640px){header{padding:12px 16px;gap:8px}.right{gap:6px}#walletBtn{padding:8px 10px}nav button{padding:6px 8px}.owed{display:none}.wide{display:none}.owedbar .orow{gap:10px}h1{font-size:28px}.bar{padding-top:18px}.bar,main,footer{padding-left:16px;padding-right:16px}
 .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.logo span{display:none}.right .btn{padding:7px 10px}.card .meta{flex-direction:column;align-items:flex-end;gap:4px}
 .panel{top:auto;left:0;width:auto;max-height:88vh;border-left:0;border-top:1px solid var(--line);border-radius:16px 16px 0 0;transform:translateY(100%)}}
 .intro{padding:26px 40px 4px;display:flex;align-items:end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.intro a{font:13px var(--mono);color:var(--acc-ink);text-decoration:none}
.intro h1{font:500 clamp(26px,3vw,38px)/1.1 var(--sans);letter-spacing:-.04em;margin-top:10px}
.intro p{font:14px/1.55 var(--sans);color:var(--mute)}
@media(max-width:760px){.intro{padding:20px 16px 0}.intro p{font-size:13px}}
:host{display:block;--sans:inherit;--mono:ui-monospace,monospace;--acc:rgb(var(--poidh-red,241 94 95))}
:host([data-theme=light]){--bg:#d1ecff;--bar:#eaf6ff;--card:#fff;--acc:#ed5459;--acc-ink:#b42c36}
:host([data-theme=cyber]){color-scheme:dark;--bg:#03180f;--bar:#09291c;--fg:#dbebdc;--mute:#9bc9ac;--line:#27533c;--strong:#508b67;--tint:#133b2a;--card:#09291c;--acc:#42d77b;--acc-ink:#a1f4bc;--acc-tint:#1e5035;--chip:#163c2a;--chip-ink:#a1f4bc;--soft:#113222;--soft-line:#27533c}
:host([data-theme=cyber]) .primary,:host([data-theme=cyber]) .plus{background:#42d77b;color:#03180f}
:host([data-theme=christmas]){--bar:#0c3426;--card:#114a35;--acc:#d62839}
.market{min-height:60vh;font-family:ui-monospace,monospace;--sans:ui-monospace,monospace;border:1px solid var(--line);border-radius:18px}
header{position:static;border-radius:18px 18px 0 0;flex-wrap:wrap}
footer{border-radius:0 0 18px 18px;margin-top:20px;padding:16px;justify-content:center}
footer .links{flex-wrap:wrap;justify-content:center}
.scrim{z-index:1100}.panel{z-index:1101;overscroll-behavior:contain}.zoom{z-index:1102}
.market span.eth-sign,.market .px .eth-sign{color:inherit;font-size:inherit;font-family:Arial,"Helvetica Neue",sans-serif;font-weight:500;font-style:normal;font-synthesis:none;letter-spacing:0}
.people{display:grid;gap:6px;min-width:0;font:12px/1.35 var(--mono);margin:10px 0 0}
.card .people{margin:10px 5px 0;border-top:1px solid var(--line);padding-top:9px}
.person{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 8px;min-width:0}
.person-label{color:var(--mute)}
.profile{display:inline-flex;min-height:20px;min-width:0;max-width:100%;align-items:center;text-decoration:none;color:var(--chip-ink)}
.profile:hover,.profile:focus-visible{text-decoration:underline}
.profile slot::slotted(span){min-width:0;max-width:100%}
.card,.row{min-width:0;color:var(--fg)}
.card{display:flex;flex-direction:column}
.card>.ph,.card>.t,.card>.people,.card>.meta{align-self:stretch}
.card>.people{flex:1;align-content:start}
.card .person,.row .person{display:grid;grid-template-columns:minmax(0,1fr)}
.card .profile,.row .profile{justify-self:start}
.card .person-label,.row .person-label{font-size:11px}
.row .t{min-width:0}
.row .people{margin-top:5px}
.card:focus-visible,.row:focus-visible{outline:2px solid var(--chip-ink)}
@media(max-width:640px){.row{grid-template-columns:40px minmax(0,1fr) minmax(0,74px);gap:7px;padding:8px 2px}.row .ph{width:40px;height:40px}.row .price{font-size:12px}}
.line{white-space:normal}.line>span:first-child{overflow:visible}
`;
  shell.innerHTML = `<header> <nav><button data-tab="browse" class="on">browse</button><button data-tab="yours">yours</button></nav>
 <div class="pill" id="pill" aria-label="market stats"></div><div class="right"><button class="owed" id="owedChip" hidden></button></div></header><div id="view"></div>
<footer><div class="links"><a href="https://github.com/hungraw/proofmart" target="_blank" rel="noopener">powered by proofmart</a><button id="rpcBtn">network settings</button></div></footer>
<div class="scrim" id="scrim"></div>
<aside class="panel" id="panel" inert></aside>`;
  root.replaceChildren(style, shell);
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const images = new Set(), blobs = new Set();
  let resize;
  function trackBlob(blob) {
    if (signal.aborted) return "";
    const url = URL.createObjectURL(blob);
    blobs.add(url);
    return url;
  }
  function chooseWallet() { connectWallet(); }
const store = {
 getItem(k) { try { return localStorage.getItem("poidh:nfts:" + k); } catch { return null; } },
 setItem(k,v) { try { localStorage.setItem("poidh:nfts:" + k, v); } catch {} },
 removeItem(k) { try { localStorage.removeItem("poidh:nfts:" + k); } catch {} }
};
const MARKET = "0x982fdb7ff3d14a9196f1db143ae505715e1f9c61";
// sha-256 of each market's runtime code; nothing is signed against a market whose code differs
const CODE = {42161: "ffc0791f6d80e23d310da50626ca1a62b632575fd88030894a0de6ebb7f57f74", 8453: "cec00a6390295a3b7c0720136289d4ecd027cdd958c46861867b862fff5db2b4", 1: "c29ade8b5dfde0c31e2aff0abdb238e045313be7d60d6aadfdfbfc568f7403dd"};
const CHAINS = {
  42161: {name: "arbitrum", rpcs: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://arbitrum.drpc.org", "https://arbitrum.gateway.tenderly.co", "https://arbitrum-one.public.blastapi.io", "https://1rpc.io/arb"], markets: [MARKET], from: 532895675, logStep: 10000000,


    cols: {"0x27e117cc9a8da363442e7bd0618939e3eeeacf6a": {v: "v3", core: "0x5555fa783936c260f77385b4e153b9725fef1719", page: 180}}},
  8453: {name: "base", rpcs: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://base.drpc.org", "https://base.gateway.tenderly.co", "https://base-mainnet.public.blastapi.io", "https://1rpc.io/base"], markets: [MARKET], from: 69796342, logStep: 50000,

    cols: {"0x27e117cc9a8da363442e7bd0618939e3eeeacf6a": {v: "v3", core: "0x5555fa783936c260f77385b4e153b9725fef1719", page: 986}}},
  1: {name: "mainnet", rpcs: ["https://eth.drpc.org", "https://ethereum-rpc.publicnode.com", "https://rpc.mevblocker.io", "https://rpc.flashbots.net", "https://mainnet.gateway.tenderly.co", "https://eth-mainnet.public.blastapi.io", "https://1rpc.io/eth"], markets: [MARKET], from: 26620069, logStep: 10000,
    cols: {"0x9c5f45d5e1382e4058d334d93c6c01442012a4d9": {v: "v3", core: "0xe731dfadbff20542e10d09d26fc71445c70d4232", page: 0}}},
};
// runtime code of contracts/src/ListingsReader.sol (forge inspect ListingsReader deployedBytecode --optimize), never deployed:
// eth_call places it at a made-up address for one call
const READER = "0x608060405234801561000f575f5ffd5b5060043610610029575f3560e01c8063ccd7a5071461002d575b5f5ffd5b61004061003b3660046104d3565b610058565b60405161004f93929190610737565b60405180910390f35b5f606080896001600160a01b031663aa4df6f08a8a6040518363ffffffff1660e01b815260040161008a929190610774565b5f60405180830381865afa1580156100a4573d5f5f3e3d5ffd5b505050506040513d5f823e601f3d908101601f191682016040526100cb9190810190610986565b805191945092506100dd9060036109ee565b67ffffffffffffffff8111156100f5576100f561079a565b60405190808252806020026020018201604052801561012857816020015b60608152602001906001900390816101135790505b5090505f5b82518110156103a7575f5f5b888110156101d35784838151811061015357610153610a0d565b6020026020010151606001516001600160a01b03168a8a8381811061017a5761017a610a0d565b905060200201602081019061018f9190610a2c565b6001600160a01b0316036101cb578787828181106101af576101af610a0d565b90506020020160208101906101c49190610a2c565b91506101d3565b600101610139565b506001600160a01b0381166101e8575061039f565b5f8483815181106101fb576101fb610a0d565b602002602001015160a00151905061026a85848151811061021e5761021e610a0d565b6020026020010151606001518260405160240161023b9190610a4a565b60408051601f198184030181529190526020810180516001600160e01b031663c87b56dd60e01b1790526103b5565b846102768560036109ee565b8151811061028657610286610a0d565b60200260200101819052505f6102d683836040516024016102a79190610a4a565b60408051601f198184030181529190526020810180516001600160e01b031663a888c2cd60e01b1790526103b5565b905080856102e58660036109ee565b6102f0906001610a58565b8151811061030057610300610a0d565b602002602001018190525060608151101561031d5750505061039f565b6060810151604051610368908590610339908490602401610a4a565b60408051601f198184030181529190526020810180516001600160e01b031663370be1d160e21b1790526103b5565b866103748760036109ee565b61037f906002610a58565b8151811061038f5761038f610a0d565b6020026020010181905250505050505b60010161012d565b509750975097945050505050565b60605f5f846001600160a01b0316846040516103d19190610a8c565b5f60405180830381855afa9150503d805f8114610409576040519150601f19603f3d011682016040523d82523d5f602084013e61040e565b606091505b50915091508161042c5760405180602001604052805f81525061042e565b805b925050505b92915050565b5f6001600160a01b038216610433565b5f61043382610439565b61045c81610449565b8114610466575f5ffd5b50565b803561043381610453565b8061045c565b803561043381610474565b5f5f83601f840112610498576104985f5ffd5b50813567ffffffffffffffff8111156104b2576104b25f5ffd5b6020830191508360208202830111156104cc576104cc5f5ffd5b9250929050565b5f5f5f5f5f5f5f60a0888a0312156104ec576104ec5f5ffd5b5f6104f78a8a610469565b97505060206105088a828b0161047a565b96505060406105198a828b0161047a565b955050606088013567ffffffffffffffff811115610538576105385f5ffd5b6105448a828b01610485565b9450945050608088013567ffffffffffffffff811115610565576105655f5ffd5b6105718a828b01610485565b925092505092959891949750929550565b805b82525050565b61058481610439565b6bffffffffffffffffffffffff8116610584565b65ffffffffffff8116610584565b805160c08301906105c68482610582565b5060208201516105d9602085018261058a565b5060408201516105ec6040850182610593565b5060608201516105ff606085018261058a565b50608082015161061260808501826105a7565b5060a082015161062560a0850182610582565b50505050565b5f61063683836105b5565b505060c00190565b5f610647825190565b8084526020938401938301805f5b8381101561067a578151610669888261062b565b975060208301925050600101610655565b509495945050505050565b8281835e505f910152565b5f610699825190565b8084526020840193506106b0818560208601610685565b601f01601f19169290920192915050565b5f6106cc8383610690565b9392505050565b5f6106dc825190565b808452602084019350836020820285016106f68560200190565b805f5b8581101561072a578484038952815161071285826106c1565b94506020830160209a909a01999250506001016106f9565b5091979650505050505050565b606081016107458286610582565b8181036020830152610757818561063e565b9050818103604083015261076b81846106d3565b95945050505050565b604081016107828285610582565b6106cc6020830184610582565b805161043381610474565b634e487b7160e01b5f52604160045260245ffd5b601f19601f830116810181811067ffffffffffffffff821117156107d4576107d461079a565b6040525050565b5f6107e560405190565b90506107f182826107ae565b919050565b5f67ffffffffffffffff82111561080f5761080f61079a565b5060209081020190565b61045c81610439565b805161043381610819565b6bffffffffffffffffffffffff811661045c565b80516104338161082d565b65ffffffffffff811661045c565b80516104338161084c565b5f60c08284031215610878576108785f5ffd5b61088260c06107db565b90505f61088f848461078f565b82525060206108a084848301610822565b60208301525060406108b484828501610841565b60408301525060606108c884828501610822565b60608301525060806108dc8482850161085a565b60808301525060a06108f08482850161078f565b60a08301525092915050565b5f61090e610909846107f6565b6107db565b83815290506020810160c0840283018581111561092c5761092c5f5ffd5b835b8181101561095257806109418882610865565b84525060209092019160c00161092e565b5050509392505050565b5f82601f83011261096e5761096e5f5ffd5b815161097e8482602086016108fc565b949350505050565b5f5f6040838503121561099a5761099a5f5ffd5b5f6109a5858561078f565b925050602083015167ffffffffffffffff8111156109c4576109c45f5ffd5b6109d08582860161095c565b9150509250929050565b634e487b7160e01b5f52601160045260245ffd5b818102808215838204851417610a0657610a066109da565b5092915050565b634e487b7160e01b5f52603260045260245ffd5b803561043381610819565b5f60208284031215610a3f57610a3f5f5ffd5b5f61097e8484610a21565b602081016104338284610582565b80820180821115610433576104336109da565b5f610a74825190565b610a82818560208601610685565b9290920192915050565b5f6106cc8284610a6b56fea2646970667358221220dcc7346d309a65683b2cb7e7d2115e14ebb9e377392804713cea8ecda625b80c64736f6c63430008270033", READER_AT = "0x000000000000000000000000000000000000da7a";
const SLUG = {42161: "arbitrum", 8453: "base", 1: "mainnet"}; // poidh.xyz paths
const SCAN = {42161: "https://arbiscan.io", 8453: "https://basescan.org", 1: "https://etherscan.io"};
const ICON = { // poidh.xyz's own network icons (MIT)
  42161: '<svg viewBox="0 0 2500 2500"><path fill="#213147" d="M226,760v980c0,63,33,120,88,152l849,490c54,31,121,31,175,0l849-490c54-31,88-89,88-152V760 c0-63-33-120-88-152l-849-490c-54-31-121-31-175,0L314,608c-54,31-87,89-87,152H226z"></path><path fill="#12AAFF" d="M1435,1440l-121,332c-3,9-3,19,0,29l208,571l241-139l-289-793C1467,1422,1442,1422,1435,1440z"></path><path fill="#12AAFF" d="M1678,882c-7-18-32-18-39,0l-121,332c-3,9-3,19,0,29l341,935l241-139L1678,883V882z"></path><path fill="#9DCCED" d="M1250,155c6,0,12,2,17,5l918,530c11,6,17,18,17,30v1060c0,12-7,24-17,30l-918,530c-5,3-11,5-17,5 s-12-2-17-5l-918-530c-11-6-17-18-17-30V719c0-12,7-24,17-30l918-530c5-3,11-5,17-5l0,0V155z M1250,0c-33,0-65,8-95,25L237,555 c-59,34-95,96-95,164v1060c0,68,36,130,95,164l918,530c29,17,62,25,95,25s65-8,95-25l918-530c59-34,95-96,95-164V719 c0-68-36-130-95-164L1344,25c-29-17-62-25-95-25l0,0H1250z"></path><polygon fill="#213147" points="642,2179 727,1947 897,2088 738,2234"></polygon><path fill="#FFFFFF" d="M1172,644H939c-17,0-33,11-39,27L401,2039l241,139l550-1507c5-14-5-28-19-28L1172,644z"></path><path fill="#FFFFFF" d="M1580,644h-233c-17,0-33,11-39,27L738,2233l241,139l620-1701c5-14-5-28-19-28V644z"></path></svg>',
  8453: '<svg viewBox="0 0 249 249" fill="none"><path d="M0 19.671C0 12.9332 0 9.56425 1.26956 6.97276C2.48511 4.49151 4.49151 2.48511 6.97276 1.26956C9.56425 0 12.9332 0 19.671 0H229.329C236.067 0 239.436 0 242.027 1.26956C244.508 2.48511 246.515 4.49151 247.73 6.97276C249 9.56425 249 12.9332 249 19.671V229.329C249 236.067 249 239.436 247.73 242.027C246.515 244.508 244.508 246.515 242.027 247.73C239.436 249 236.067 249 229.329 249H19.671C12.9332 249 9.56425 249 6.97276 247.73C4.49151 246.515 2.48511 244.508 1.26956 242.027C0 239.436 0 236.067 0 229.329V19.671Z" fill="#0000FF"/></svg>',
  1: '<svg viewBox="0 0 142 215" fill-rule="evenodd" clip-rule="evenodd" stroke-linecap="round" stroke-linejoin="round"><g transform="matrix(1,0,0,1,-1259.52,-529.088)"><g><g><g transform="matrix(1.08181,0,0,-1.03277,-108.829,1366.48)"><path d="M1394.74,693.463L1330.36,604.024L1330.36,654.238L1394.74,693.463Z" fill="rgb(200,178,245)" stroke="rgb(52,65,192)" stroke-width="2.27"/></g><g transform="matrix(-1.08181,0,0,-1.03277,2769.57,1366.48)"><path d="M1394.74,693.463L1330.36,604.024L1330.36,654.238L1394.74,693.463Z" fill="rgb(238,203,192)" stroke="rgb(52,65,192)" stroke-width="2.27"/></g></g><g><g transform="matrix(-1,0,0,1,2659.32,-0.0263692)"><path d="M1398.61,639.614L1328.95,608.641L1328.95,679.249L1398.61,639.614Z" fill="rgb(135,169,240)" stroke="rgb(52,65,192)" stroke-width="2.4"/></g><g transform="matrix(1,0,0,1,1.41643,-0.0263692)"><path d="M1398.61,639.614L1328.95,608.641L1328.95,679.249L1398.61,639.614Z" fill="rgb(202,179,245)" stroke="rgb(52,65,192)" stroke-width="2.4"/></g><g transform="matrix(-1.08181,0,0,1.03277,2769.57,-93.5314)"><path d="M1394.74,709.855L1330.36,604.024L1330.36,679.865L1394.74,709.855Z" fill="rgb(238,203,192)" stroke="rgb(52,65,192)" stroke-width="2.27"/></g><g transform="matrix(1.08181,0,0,1.03277,-108.829,-93.5314)"><path d="M1394.74,709.855L1330.36,604.024L1330.36,679.865L1394.74,709.855Z" fill="rgb(184,251,246)" stroke="rgb(52,65,192)" stroke-width="2.27"/></g></g></g></g></svg>'};
const VIEW_ICON = {
  grid: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>',
  list: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 4h12M2 8h12M2 12h12"/></svg>',};
const THUMB = "?img-width=480&img-format=webp&img-quality=70"; // Pinata resizes on the fly: ~37 KB instead of ~770 KB
const GATEWAYS = ["https://beige-impossible-dragon-883.mypinata.cloud/ipfs/", "https://ipfs.io/ipfs/", "https://dweb.link/ipfs/"];
const MULTICALL = "0xca11bde05977b3631167028862be2a173976ca11";
function requireV3(n) {
 if (CHAINS[n.chain]?.cols[n.collection]?.v !== "v3" || (n.market && n.market !== MARKET))
   throw new Error("only poidh v3 NFTs are supported");
}




const ERRORS = {"0x665c1c57": "this listing is gone", "0x5ec82351": "only the seller can cancel", "0x797dba54": "nothing to withdraw", "0xf7760f25": "the price changed",
  "0x0179a917": "this collection is not supported", "0x81063e51": "the receiving address refused ETH"};
const TOPIC = {list: "0x723f73331eaee88eec7fc68ef60ab6ed15e4b90d0472b55eb92fa43910bab6dd", buy: "0x66f5cd880edf48cdde6c966e5da0784fcc4c5e85572b8b3b62c4357798d447d7",
  cancel: "0xc41d93b8bfbf9fd7cf5bfe271fd649ab6a6fec0ea101c23b82a2a28eca2533a9", withdraw: "0xd1c19fbcd4551a5edfb66d43d2e337c04837afda3482b42bdf569a8fccdae5fb"};

// ---------- state ----------
const S = {last: {}, tab: "browse", q: "", net: "all", sort: 0, view: store.getItem("view") === "list" ? "list" : "grid", items: [], loaded: 0, wallet: null, account: null, mine: [], owed: {}, own: "all", sel: null, keep: new Map(), scan: {}}; // keep: yours rows mid-edit, kept across redraws
const newest = (a, b) => b.listedAt - a.listedAt || b.chain - a.chain || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
let ql = null; // refreshes the open quick list panel, if any
const SORTS = [["newest", newest], ["price low", (a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : newest(a, b))], ["price high", (a, b) => (a.price > b.price ? -1 : a.price < b.price ? 1 : newest(a, b))],
  ["bounty size", (a, b) => { const x = a.amount || 0n, y = b.amount || 0n; return x > y ? -1 : x < y ? 1 : newest(a, b); }]]; // biggest original bounty first

// ---------- dom ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "html") el.innerHTML = v; // only ever our own constant markup (icons)
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    if (typeof kid === "string" && kid.includes("Ξ")) {
      const parts = kid.split("Ξ");
      parts.forEach((part, idx) => {
        if (idx) {
          const sign = document.createElement("span");
          sign.className = "eth-sign";
          sign.textContent = "Ξ";
          el.append(sign);
        }
        el.append(part);
      });
    } else el.append(kid.nodeType ? kid : String(kid));
  }
  return el;
}
const $ = (id) => root.getElementById(id);
const cut = (s = "", n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const eth = (wei) => {
  const s = wei.toString().padStart(19, "0");
  return (s.slice(0, -18) + "." + s.slice(-18)).replace(/\.?0+$/, "");
};
const xi = (wei) => "Ξ" + eth(wei);
const DATE = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "UTC"});
const date = (sec) => DATE.format(new Date(Number(sec) * 1000)) + " UTC";

// ---------- abi ----------
const pad = (x) => (typeof x === "bigint" ? x.toString(16) : x.replace(/^0x/, "")).padStart(64, "0");
const call = (sel, ...args) => sel + args.map(pad).join("");
const word = (d, i) => BigInt("0x" + d.slice(2 + 64 * i, 66 + 64 * i));
const addr = (d, i) => "0x" + d.slice(26 + 64 * i, 66 + 64 * i);
function str(d, at) { // string whose head word is at byte offset `at`
  const o = Number(word(d, at / 32)) / 32, n = Number(word(d, o));
  const hex = d.slice(2 + 64 * (o + 1), 2 + 64 * (o + 1) + 2 * n);
  return new TextDecoder().decode(Uint8Array.from(hex.match(/../g) || [], (b) => parseInt(b, 16)));
}

// ---------- reads ----------
const own = (id) => (store.getItem("rpc" + id) || "").split(/\s+/).filter((u) => /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/.test(u));
const rpcList = (id) => own(id).concat(CHAINS[id].rpcs);
const checked = new Map(); // own url -> its chain id answer, asked once
const HEDGE = 500;
// Asks the nodes in order and takes the first answer. A node that fails passes to the next at once; one that is
// slow gets company after HEDGE ms, so a hung node costs seconds instead of the full timeout.
function rpc(id, method, params, urls = rpcList(id)) {
  const mine = own(id);
  const ask = async (url) => {
    if (mine.includes(url) && (await (checked.get(url) || checked.set(url, post(url, "eth_chainId", []).catch(() => null)).get(url))) !== "0x" + id.toString(16)) throw new Error("wrong network");
    return post(url, method, params);
  };
  return new Promise((resolve, reject) => {
    let next = 0, running = 0, done = false, last, timer;
    const start = () => {
      clearTimeout(timer);
      if (done) return;
      if (next >= urls.length) { if (!running) viaWallet(id, method, params).then(resolve, () => reject(last || new Error("no node answered for " + CHAINS[id].name))); return; }
      running++;
      ask(urls[next++]).then((r) => { done = true; clearTimeout(timer); resolve(r); }, (e) => { last = e; running--; start(); });
      timer = setTimeout(start, HEDGE);
    };
    start();
  });
}
// Last resort once every node has failed: the visitor's own wallet, if it already sits on this chain. Reads only, so it never
// prompts, and it works before connecting. Keeps the site usable (the onchain copy too) if all public nodes go away.
const WALLET_READS = /^eth_(call|blockNumber|getTransactionReceipt|getCode)$/; // no log scans: they queue up in the wallet and block its connect prompt
let walletReads = 0;
async function viaWallet(id, method, params) {
  let w = null;
  try { w = S.wallet; } catch {} // providers is declared further down
  if (!w || !WALLET_READS.test(method) || walletReads >= 2 ) throw new Error("no wallet");
  const limit = (q) => Promise.race([q, new Promise((_, no) => setTimeout(() => no(new Error("wallet did not answer")), 8000))]);
  walletReads++;
  try {
    if ((await limit(w.request({method: "eth_chainId"}))) !== "0x" + id.toString(16)) throw new Error("wallet on another chain");
    return await limit(w.request({method, params}));
  } finally { walletReads--; }
}
async function post(url, method, params) {
  const r = await fetch(url, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({jsonrpc: "2.0", id: 1, method, params}), signal: AbortSignal.timeout(15000)});
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}
const read = (id, to, data, tag = "latest") => rpc(id, "eth_call", [{to, data}, tag]);
// Multicall3 aggregate3, each read may fail on its own: returns "0x.." or null
async function multi(id, calls, tag = "latest") {
  const out = [];
  for (let s = 0; s < calls.length; s += 1000) {
    const parts = [calls.slice(s, s + 500)];
    if (s + 500 < calls.length) parts.push(calls.slice(s + 500, s + 1000));
    out.push(...(await Promise.all(parts.map(batch))).flat());
  }
  return out;

  async function batch(part) {
    const out = [];
    let head = "", body = "", off = 32 * part.length;
    for (const [to, data] of part) {
      const b = data.slice(2), len = b.length / 2, item = pad(to) + pad(1n) + pad(96n) + pad(BigInt(len)) + b.padEnd(Math.ceil(len / 32) * 64, "0");
      head += pad(BigInt(off)); body += item; off += item.length / 2;
    }
    const r = await read(id, MULTICALL, "0x82ad56cb" + pad(32n) + pad(BigInt(part.length)) + head + body, tag);
    const base = Number(word(r, 0)) / 32, n = Number(word(r, base));
    for (let i = 0; i < n; i++) {
      const e = base + 1 + Number(word(r, base + 1 + i)) / 32, ok = word(r, e) === 1n, d = e + Number(word(r, e + 1)) / 32, len = Number(word(r, d));
      out.push(ok ? "0x" + r.slice(2 + 64 * (d + 1), 2 + 64 * (d + 1) + 2 * len) : null);
    }
    return out;
  }
}

// Turns NFTs [{chain, collection, tokenId}] into cards: image, claim, bounty.
const metadata = new Map();
const key = (n) => n.chain + ":" + n.collection + ":" + n.tokenId;
async function describe(id, rows, pre) { // pre: row => [tokenURI, claim, bounty] already read
  const cols = CHAINS[id].cols, nfts = [], calls = [];
  for (const row of rows) {
    const {collection, tokenId} = row, c = cols[collection];
    row.chain = id; row.v = c.v;
    const cached = metadata.get(key(row));
    if (cached) { Object.assign(row, cached); continue; }
    nfts.push(row);
    if (pre) continue;
    calls.push([collection, call("0xc87b56dd", tokenId)]);
    if (c.v !== "v2") calls.push([c.core, call("0xa888c2cd", tokenId)]);
  }
  if (!nfts.length) return rows;
  const data = pre ? nfts.flatMap((r) => (cols[r.collection].v === "v2" ? pre.get(r).slice(0, 1) : pre.get(r).slice(0, 2))) : await multi(id, calls);
  const bounties = new Map();
  let j = 0;
  const info = nfts.map((row) => {
    const c = cols[row.collection], uriData = data[j++], n = {title: "", claim: "", image: ""};
    if (uriData) {
      const uri = str(uriData, 0);
      if (uri.startsWith("data:application/json;base64,")) { // the v2 reissue
        try {
          const m = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(uri.slice(29)), (ch) => ch.charCodeAt(0))));
          n.claim = String(m.name || ""); n.image = String(m.image || "");
          n.bountyId = BigInt((m.attributes || []).find((a) => a.trait_type === "bounty")?.value ?? 0);
        } catch {}
      } else n.image = uri;
    }
    if (c.v !== "v2") {
      const claim = data[j++];
      if (claim) {
        n.mintedBy = addr(claim, 1); // V3 claims(tokenId).issuer is the claim submitter.
        n.claim = str(claim, 128);
        n.bountyId = word(claim, 2);
      }
    }
    if (n.bountyId != null) {
      const k = c.core + n.bountyId;
      if (!bounties.has(k)) bounties.set(k, [c.core, call("0xdc2f8744", n.bountyId)]);
    }
    Object.assign(row, n);
    return n;
  });
  if (rows[0].market && S.tab === "browse") {
    for (const row of visible(rows).slice(0, 4)) if (ipfs(row.image)) imageOf(row.image);
  }
  if (pre) {
    bounties.clear();
    nfts.forEach((r, i) => info[i].bountyId != null && bounties.set(cols[r.collection].core + info[i].bountyId, pre.get(r)[2]));
  } else {
    const results = await multi(id, [...bounties.values()]);
    j = 0;
    for (const k of bounties.keys()) bounties.set(k, results[j++]);
  }
  info.forEach((n, i) => {
    const row = nfts[i], c = cols[row.collection], b = bounties.get(c.core + n.bountyId);
    if (!b) return;
    n.title = str(b, 64); n.amount = word(b, 4); n.date = word(b, 6);
    const page = c.page;
    if (page != null) n.url = `https://poidh.xyz/${SLUG[id]}/bounty/${n.bountyId + BigInt(page)}`;
    Object.assign(row, n);
    if (n.image) metadata.set(key(row), n);
  });
  return rows;
}

const pageCall = (off = 0n) => call("0xaa4df6f0", off, 500n);
const PAGE = 25n; // reader rows per call: about 0.8M gas each, so a page stays well under public nodes' 50M eth_call cap

// One round trip per page: the reader returns abi.encode(total, rows, data), data[3i..3i+2] the raw tokenURI, claim and bounty of row i.
async function readPage(id, market, off, tag = "latest") {
  const cols = CHAINS[id].cols, cs = Object.keys(cols), list = (a) => pad(BigInt(a.length)) + a.map(pad).join("");
  const args = pad(market) + pad(off) + pad(PAGE) + pad(160n) + pad(BigInt(192 + 32 * cs.length)) + list(cs) + list(cs.map((c) => cols[c].core));
  const d = await rpc(id, "eth_call", [{to: READER_AT, data: "0xccd7a507" + args}, tag, {[READER_AT]: {code: READER}}]);
  const n = Number(word(d, 3)), at = Number(word(d, 2)) / 32 + 1, rows = [], pre = new Map();
  const blob = (k) => {
    const o = at + Number(word(d, at + k)) / 32, len = Number(word(d, o));
    return len ? "0x" + d.slice(66 + 64 * o, 66 + 64 * o + 2 * len) : null;
  };
  for (let i = 0; i < n; i++) {
    const w = 4 + 6 * i, row = {market, id: "0x" + pad(word(d, w)), seller: addr(d, w + 1), price: word(d, w + 2), collection: addr(d, w + 3), listedAt: Number(word(d, w + 4)), tokenId: word(d, w + 5)};
    if (cols[row.collection]) { rows.push(row); pre.set(row, [blob(3 * i), blob(3 * i + 1), blob(3 * i + 2)]); }
  }
  return {total: word(d, 0), rows: await describe(id, rows, pre)};
}

// A sale between two page reads moves the last listing into the gap, so a market with several pages is read at one block.
async function loadChain(id, at) {
  try { // reader first; the plain reads below work on any node that refuses it
    const rows = [];
    for (const market of CHAINS[id].markets) {
      let tag = at || "latest", first = await readPage(id, market, 0n, tag);
      if (first.total > PAGE && !at) first = await readPage(id, market, 0n, tag = await rpc(id, "eth_blockNumber", []));
      const pages = [];
      for (let off = PAGE; off < first.total; off += PAGE) pages.push(readPage(id, market, off, tag));
      rows.push(...first.rows, ...(await Promise.all(pages)).flatMap((p) => p.rows));
    }
    return rows;
  } catch { return plainChain(id); }
}

async function plainChain(id) {
  const rows = [];
  for (const market of CHAINS[id].markets) {
    const tag = await rpc(id, "eth_blockNumber", []); // rare path: always pin, pages are 500 rows
    for (let off = 0n, total = 1n; off < total; off += 500n) {
      const d = await read(id, market, pageCall(off), tag);
      total = word(d, 0);
      const n = Number(word(d, 2));
      for (let i = 0; i < n; i++) {
        const w = 3 + 6 * i;
        rows.push({market, id: "0x" + pad(word(d, w)), seller: addr(d, w + 1), price: word(d, w + 2), collection: addr(d, w + 3), listedAt: Number(word(d, w + 4)), tokenId: word(d, w + 5)});
      }
    }
  }
  return describe(id, rows.filter((r) => CHAINS[id].cols[r.collection]));
}

let loads = 0;





async function loadAll() {
  const run = ++loads;
  S.loaded = 0; S.failed = [];
  draw();
  await Promise.all(Object.keys(CHAINS).map(async (id) => {
    let rows = null;
    try { rows = await loadChain(+id); } catch {}
    if (run !== loads) return; // a newer load started
    if (rows) S.items = S.items.filter((i) => i.chain != id).concat(rows); // swap in place, no flicker
    else { S.items = S.items.filter((i) => i.chain != id); S.failed.push(CHAINS[id].name); } // no stale snapshot rows for a chain we could not read
    S.loaded++; draw();

    if (!routed) routed = route();
  }));
}

// ---------- media ----------
// A token link may be the image or a metadata file naming it. IPFS goes through known gateways;
// Render external HTTPS images directly so hosts need not support CORS.
const ipfs = (u) => /^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)([a-zA-Z0-9]{46,}(?:\/[^?#]*)?)/.exec(u || "")?.[1];
const resolved = new Map();
function imageOf(uri) {
  const path = ipfs(uri);
  if (!path) return Promise.resolve(uri);
  const get = (q) => fetch(GATEWAYS[0] + path + q, {credentials: "omit", signal: AbortSignal.timeout(20000)});
  if (!resolved.has(path)) resolved.set(path, get(THUMB).then((r) => (r.ok ? r : get(""))) // a card-sized copy, else the original
    .then(async (r) => {
      const type = r.headers.get("content-type") || "";
      if (/json/.test(type)) return String((await r.json()).image || "");
      if (r.ok && type.startsWith("image/") && +r.headers.get("content-length") > 0 && +r.headers.get("content-length") <= 20e6)
        return {url: trackBlob(await r.blob())};
      r.body?.cancel();
      return uri;
    }).catch(() => uri));
  return resolved.get(path);
}
function media(src = "", alt, full) {
  const box = h("div", {class: "ph"});
  const load = () => imageOf(src).then((img) => {
    const path = ipfs(img.url ? src : img);
    if (path) {
      let g = 0;
      const el = h("img", {alt, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", src: (!full && img.url) || GATEWAYS[0] + path});
      el.onerror = () => (++g < GATEWAYS.length ? (el.src = GATEWAYS[g] + path) : (box.classList.remove("sk"), el.replaceWith("no image")));
      box.replaceChildren(el);
      if (!el.complete) { box.classList.add("sk"); el.onload = () => { box.classList.remove("sk"); soften(el, 360); }; }
    } else if (/^https:\/\/[^\s/]+/.test(img)) {
      let url;
      try { url = new URL(img); } catch { box.replaceChildren("no image"); return; }
      if (url.protocol !== "https:" || url.username || url.password) {
        box.replaceChildren("no image");
        return;
      }
      const el = h("img", {
        alt: alt || "poidh NFT",
        loading: full ? "eager" : "lazy",
        decoding: "async",
        referrerpolicy: "no-referrer",
      });
      box.classList.add("sk");
      el.onload = () => { box.classList.remove("sk"); soften(el, 360); };
      el.onerror = () => { box.classList.remove("sk"); el.replaceWith("image unavailable"); };
      box.replaceChildren(el);
      el.src = url.href;
    } else box.replaceChildren("no image");
  });
  const path = ipfs(src);
  if (!path || resolved.has(path) || !window.IntersectionObserver) load();
  else {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer.disconnect(); images.delete(observer); load(); }
    }, {rootMargin: "500px"});
    observer.observe(box); images.add(observer);
  }
  return box;
}

// ---------- wallet ----------
let epoch = 0; // bumps on an account change, cancelling a pending action

function forget() { // everything tied to the last account
  epoch++; S.mine = []; S.owed = {}; S.scan = {}; S.keep.clear(); S.note = ""; S.own = "all"; busy.clear(); finder = null; pending = null;
}
async function wallet(method, params = [], ms) { // ms: give up on a wallet that does not answer a plain read
  const q = S.wallet.request({method, params});
  return !ms ? q : Promise.race([q, new Promise((_, no) => setTimeout(() => no(new Error("your wallet did not answer; try again")), ms))]);
}
async function sha256(hex) {
  const buf = await crypto.subtle.digest("SHA-256", Uint8Array.from(hex.slice(2).match(/../g) || [], (b) => parseInt(b, 16)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function decodeError(e) {
  const data = e?.data?.data || e?.data || e?.error?.data;
  if (typeof data === "string" && ERRORS[data.slice(0, 10)]) return ERRORS[data.slice(0, 10)];
  if (e?.code === 4001) return "cancelled in your wallet";
  if (e?.code === 4902) return "add this network to your wallet first";
  const m = String(e?.shortMessage || e?.message || e);
  if (/insufficient funds|outoffunds|exceeds (the )?balance|gas \* price/i.test(m)) return "not enough eth in your wallet to cover this and gas";
  if (/nonce|replacement|already known/i.test(m)) return "your wallet has a transaction waiting; try again once it clears";
  if (/failed to fetch|networkerror|timed? ?out|rate limit|429|503/i.test(m)) return "could not reach the network; try again";
  if (/rejected|denied|cancel/i.test(m)) return "cancelled in your wallet";
  return /^[a-z ,;.'0-9…]{1,120}$/i.test(m) ? m : "something went wrong; try again"; // keep our own plain messages, hide raw node errors
}

// Sends one transaction after checking chain, account and market code, simulating it first. Resolves with the receipt.
async function send(chain, to, data, value, topic, emitter, status, verify) {
  if (!CODE[chain] || (to !== MARKET && CHAINS[chain]?.cols[to]?.v !== "v3")) throw new Error("unsupported transaction target");
  if (signal.aborted || !S.wallet) throw new Error("connect a wallet first");
  const hex = "0x" + chain.toString(16), from = S.account;
  if (window.top !== window.self) throw new Error("open poidh.xyz/nfts directly to trade");
  if ((await wallet("eth_chainId", [], 20000)) !== hex) {
    status("switch your wallet to " + CHAINS[chain].name);
    await wallet("wallet_switchEthereumChain", [{chainId: hex}]);
  }
  const mine = epoch, code = await wallet("eth_getCode", [MARKET, "latest"], 20000);
  if ((await sha256(code)) !== CODE[chain]) throw new Error("the market code on this network is not the published one; nothing was sent");
  if (verify) await verify();
  const tx = {from, to, data, value: "0x" + value.toString(16), chainId: hex};
  await wallet("eth_call", [tx, "latest"], 20000);
  if (signal.aborted || mine !== epoch || (await wallet("eth_chainId", [], 20000)) !== hex || S.account !== from) throw new Error("wallet changed; try again");
  const accounts = await wallet("eth_accounts", [], 20000);
  if (signal.aborted || mine !== epoch || !accounts.some(a=>a.toLowerCase() === from)) throw new Error("wallet changed; try again");
  status("confirm in your wallet");
  const hash = await wallet("eth_sendTransaction", [tx]);
  status("waiting for the network · tx " + short(hash));
  for (let wait = 400, t = Date.now(); ; wait = Math.min(wait * 2, 3000)) {
    if (signal.aborted || Date.now() - t > 600000) throw new Error("not confirmed after 10 minutes; check tx " + short(hash) + " on the explorer");
    await new Promise((ok) => setTimeout(ok, wait));
    // the wallet may have moved to another network meanwhile, so ask this chain's nodes too
    const r = await wallet("eth_getTransactionReceipt", [hash], 5000).catch(() => null) || await rpc(chain, "eth_getTransactionReceipt", [hash]).catch(() => null);
    if (!r) continue;
    // the event must be this call's: same listing id, or for list and withdraw the same arguments
    const ok = !topic || r.logs.some((l) => {
      const [kind, a, b, c] = l.topics;
      if (l.address.toLowerCase() !== emitter || kind !== topic) return false;
      if (topic === TOPIC.list) return addr(b, 0) === from && c.slice(2) + l.data.slice(2) === data.slice(10);
      if (topic === TOPIC.withdraw) return addr(a, 0) === from && addr(l.data, 0) === from;
      return a.slice(2) === data.slice(10) && (topic !== TOPIC.buy || addr(b, 0) === from);
    });
    if (r.status !== "0x1" || !ok) throw new Error("the transaction did not go through");
    return r;
  }
}

// ---------- "yours" data ----------
const owner = (c, t) => [c, call("0x6352211e", t)];
const dues = (id, a) => CHAINS[id].markets.map((m) => [m, call("0xdf18e047", a)]);
const sum = (ds) => ds.reduce((s, d) => s + (d ? word(d, 0) : 0n), 0n);

async function holdings(id, a, candidates) {
  const {cols, markets} = CHAINS[id], cs = Object.keys(cols);
  const calls = cs.map((c) => [c, call("0x70a08231", a)]);
  const known = S.mine.filter((n) => n.chain === id);
  const data = await multi(id, [...dues(id, a), ...calls, ...known.map((n) => owner(n.collection, n.tokenId))]);
  const dueData = data.splice(0, markets.length), owed = dueData.every(Boolean) ? sum(dueData) : null; // unknown, not zero
  const owners = data.splice(calls.length);
  const verified = known.filter((n, i) => owners[i] && addr(owners[i], 0) === a);
  let partial = false;
  const groups = await Promise.all(cs.map(async (c, i) => {
    const count = data[i] && Number(word(data[i], 0)), v = cols[c].v;
    const nft = (tokenId) => ({chain: id, collection: c, tokenId});
    const held = verified.filter((n) => n.collection === c);
    if (held.length === count) return held;






    const found = [];
    async function check(ids) {
      const owners = await multi(id, ids.map((t) => owner(c, t)));
      ids.forEach((t, j) => { if (owners[j] && addr(owners[j], 0) === a) found.push(nft(t)); });
    }
    if (v === "v3") {
      const list = (await candidates()).filter((n) => n.chainId === id && n.bounty?.protocolVersion === "v3");
      await check([...new Set([...held.map((n) => n.tokenId), ...list.filter((n) => /^\d{1,77}$/.test(n.onChainId)).map((n) => BigInt(n.onChainId))])]); // poidh.xyz can lag a fresh purchase



    }
    if (found.length < count) partial = true;
    return found;
  }).map((p) => p.catch(() => null)));
  const rows = groups.filter(Boolean).flat();
  return {owed, failed: partial || groups.includes(null), rows: await describe(id, rows).catch(() => rows)};
}

let pending;
function refreshMine() {
  const a = S.account;
  draw();
  if (!a) { pending = null; return; }
  if (pending?.account === a) return pending.done;
  let request;
  const candidates = () => request ||= fetch(`/account/${a}/data`, {credentials: "omit", signal: AbortSignal.timeout(15000)})
    .then((r) => r.json()).then((d) => d.nfts || []).catch(() => []);
  if (!S.mine.length) candidates();
  const run = pending = {account: a, chains: {}};
  for (const k in CHAINS) S.scan[k] = "checking";
  draw(S.tab === "yours");
  return run.done = Promise.all(Object.keys(CHAINS).map((k) => run.chains[k] = update(+k))).then(() => {
    if (pending !== run) return;
    pending = null;
    draw(S.tab === "yours");
  });

  async function update(id) {
    try {
      const {owed, failed, rows} = await holdings(id, a, candidates);
      if (pending !== run) return;
      if (owed !== null || S.owed[id] == null) S.owed[id] = owed; // a failed read keeps the last known value
      S.mine = S.mine.filter((n) => n.chain !== id).concat(rows);
      S.scan[id] = failed ? "failed" : "done";
    } catch { if (pending === run) { S.scan[id] = "failed"; S.owed[id] ??= null; } }
    if (pending === run) draw(S.tab === "yours");
  }
}

// Refresh only the affected chain. A withdrawal changes just the balance.
async function changed(id, nft, at) { // at: the receipt block; nodes behind it fail and the next one answers
  const a = S.account, run = loads;
  if (pending) await pending.chains[id];
  if (!a || a !== S.account) return;
  try {
    const calls = dues(id, a);
    if (nft) calls.push(owner(nft.collection, nft.tokenId));
    const [data, items] = await Promise.all([multi(id, calls, at), nft && loadChain(id, at)]);
    if (a !== S.account || run !== loads) return;
    if (nft) {

      const d = data.pop();
      S.items = S.items.filter((i) => i.chain !== id).concat(items);
      S.mine = S.mine.filter((i) => key(i) !== key(nft));
      if (d && addr(d, 0) === a) {
        const {collection, tokenId, v, image, claim, title} = nft;
        S.mine.push({chain: id, collection, tokenId, v, image, claim, title});
      }
    }
    if (data.every(Boolean)) S.owed[id] = sum(data);
    draw(nft || S.tab === "yours");
  } catch { loadAll(); refreshMine(); }
}

// ---------- views ----------
const bountyNo = (i) => i.url?.split("/").pop(); // the number poidh.xyz shows
function matches(i, q) {
  if (!q) return true;
  const n = q.replace(/^#/, "");
  if (/^\d+$/.test(n) && (String(i.tokenId) === n || bountyNo(i) === n)) return true;
  if (/^0x[0-9a-f]{2,}$/.test(q) && (i.seller?.startsWith(q) || i.mintedBy?.startsWith(q) || i.id?.startsWith(q))) return true;
  return `${i.title} ${i.claim}`.toLowerCase().includes(q);
}
const visible = (items = S.items) => items.filter((i) => (S.net === "all" || i.chain == S.net) && matches(i, S.q.trim().toLowerCase())).sort(SORTS[S.sort][1]);
const owedTotal = () => Object.values(S.owed).reduce((s, x) => s + (x ?? 0n), 0n);

function draw(content = true) {
  if(signal.aborted) return;
  root.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const owed = owedTotal();
  $("owedChip").hidden = !owed;
  $("owedChip").replaceChildren(xi(owed), h("span", {class: "wide"}, " to withdraw"));
  pill();
  if (ql && shell.classList.contains("open")) ql(); // the quick list panel follows the wallet scan
  if (!content) return;
  const was = root.activeElement, sel = was?.matches("input") && [was.selectionStart, was.selectionEnd];
  $("view").replaceChildren(S.tab === "browse" ? browse() : S.tab === "seller" ? sellerView() : yours());
  // a background redraw keeps focus and caret in the search box or the kept finder
  const now = was?.isConnected ? was : was?.matches(".search input") && root.querySelector(".search input");
  if (now && now !== root.activeElement) { now.focus(); if (sel) now.setSelectionRange(...sel); }
}

function browse() {
  const main = h("main"), count = h("span", {class: "count"});
  const filtered = () => S.net !== "all" || S.q.trim();
  const hint = S.items.find((i) => i.title)?.title.toLowerCase().split(/\s+/).slice(0, 2).join(" ");
  function render() {
    pill();
    const items = visible();
    if (S.loaded < 3 && !S.items.length) count.replaceChildren(sk());
    else { if (count.querySelector(".sk")) soften(count); count.textContent = (filtered() ? `${items.length} of ` : "") + `${S.items.length} for sale` + (S.failed.length ? ` (could not reach ${S.failed.join(", ")})` : ""); }
    if (!items.length && S.loaded < 3) main.replaceChildren(S.view === "list" ? h("div", {}, [0, 1, 2, 3, 4, 5].map(() => h("div", {class: "row"}, h("div", {class: "ph sk"}), h("div", {}, sk(), sk()))))
      : h("div", {class: "grid"}, [0, 1, 2, 3, 4, 5, 6, 7].map(() => h("div", {class: "card ghost"}, h("div", {class: "ph sk"}), h("div", {class: "t"}, sk(), sk()),
        h("div", {class: "meta"}, h("span", {class: "price"}, sk(), h("small", {class: "usd"})))))));
    else if (!items.length) main.replaceChildren(S.items.length && filtered()
      ? h("p", {class: "empty"}, "nothing matches these filters · ", h("button", {class: "linkish", onclick: () => { S.net = "all"; S.q = ""; draw(); }}, "clear filters"))
      : h("p", {class: "empty"}, "nothing listed yet"));
    else if (S.view === "list") main.replaceChildren(listView(items));
    else {
      const was = main.querySelector(".ghost");
      main.replaceChildren(h("div", {class: "grid"}, items.map((i) => i.card ||= card(i))));
      if (was) soften(main.firstChild, 320);
    }
  }
  render();
  const select = (set, v) => (e) => {
    const b = e.currentTarget;
    if (b.classList.contains("on")) return;
    b.parentNode.querySelector(".on")?.classList.remove("on");
    b.classList.add("on");
    set(v); render();
  };
  const seg = (vals, cur, set, label, all) => h("div", {class: "seg" + (label ? " net" : "")}, vals.map((v) =>
    h("button", {class: v == cur ? "on" : "", title: label && v !== "all" ? label(v) : v, onclick: select(set, v), html: label && v !== "all" ? ICON[v] + `<span>${label(v)}</span>` : null}, label && v !== "all" ? null : v === "all" ? all : v)));
  return h("div", {},
    h("div", {class: "bar"},
      h("label", {class: "search", html: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.6"/><path d="m10.5 10.5 3.2 3.2"/></svg>'},
        h("input", {type: "search", value: S.q, placeholder: hint ? `try "${hint}" or a token id` : "search bounties, sellers", "aria-label": "search bounties", oninput: (e) => { S.q = e.target.value; render(); }})),
      seg(["all", 42161, 8453, 1], S.net, (v) => (S.net = v), (v) => CHAINS[v].name, "all networks"),
      count,
      h("button", {class: "sort", onclick: (e) => { S.sort = (S.sort + 1) % SORTS.length; e.currentTarget.lastChild.textContent = SORTS[S.sort][0]; render(); }}, "sort ", h("b", {}, SORTS[S.sort][0])),
      h("div", {class: "seg"}, Object.keys(VIEW_ICON).map((v) => h("button", {class: v === S.view ? "on" : "", title: v, html: VIEW_ICON[v], onclick: select(() => { S.view = v; store.setItem("view", v); }, v)}))),
      h("button", {class: "plus", title: "list an nft", "aria-label": "list an nft", html: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>', onclick: () => quickList()})),
    main);
}

// Named slots let React own each identity while Proofmart owns the card.
let nextProfile = 0;
const mountedProfiles = new Map();
function syncProfiles() {
  if (!signal.aborted) setProfiles(Array.from(mountedProfiles.values()));
}
function showProfile(link) {
  mountedProfiles.set(link, {slot: link.firstElementChild.name, address: link.dataset.address});
}
const profileObserver = window.IntersectionObserver && new IntersectionObserver(entries => {
  if (signal.aborted) return;
  for (const {target, isIntersecting} of entries) {
    if (isIntersecting && shell.contains(target)) showProfile(target);
    else mountedProfiles.delete(target);
  }
  syncProfiles();
}, {rootMargin:"240px"});

// Reuse cached cards safely when changing filters, layout, or seller.
function visitProfiles(node, callback) {
  if (node.nodeType !== 1) return;
  if (node.matches(".profile")) callback(node);
  node.querySelectorAll(".profile").forEach(callback);
}
const profileChanges = new MutationObserver(records => {
  let changed = false;
  for (const record of records) {
    record.removedNodes.forEach(node => visitProfiles(node, link => {
      if (shell.contains(link)) return;
      profileObserver?.unobserve(link);
      if (mountedProfiles.delete(link)) changed = true;
    }));
    record.addedNodes.forEach(node => visitProfiles(node, link => {
      if (!shell.contains(link)) return;
      if (profileObserver) profileObserver.observe(link);
      else { showProfile(link); changed = true; }
    }));
  }
  if (changed) syncProfiles();
});
profileChanges.observe(shell, {childList:true, subtree:true});
function profileLink(address) {
  return h("a", {class:"profile", href:"/account/" + address,
    "data-address":address, target:"_blank", rel:"noopener", onclick:e=>e.stopPropagation()},
    h("slot", {name:"poidh-profile-" + (++nextProfile)}));
}
function person(label, address) {
  const row = h("div", {class:"person"}, h("span", {class:"person-label"}, label));
  if (!/^0x[0-9a-f]{40}$/i.test(address) || /^0x0{40}$/i.test(address)) {
    row.append("unavailable");
    return row;
  }
  row.append(profileLink(address.toLowerCase()));
  return row;
}
function people(i) {
  return h("div", {class:"people"}, person("minted by", i.mintedBy), person("listed by", i.seller));
}
function activate(e) {
  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    e.currentTarget.click();
  }
}
const card = (i) => h("article", {class:"card", tabindex:0, onkeydown:activate, onclick: () => openItem(i)}, media(i.image, i.claim), h("div", {class: "t"}, cut(i.title || i.claim, 90)), people(i),
  h("div", {class: "meta"}, h("span", {class: "price"}, xi(i.price), usdNode(i.price))), h("i", {class: "corner c" + i.chain, role: "img", "aria-label": CHAINS[i.chain].name, title: CHAINS[i.chain].name}));
function listView(items) {
  const side = h("aside", {class: "side"});
  resize?.disconnect(); (resize = new ResizeObserver(() => (side.style.top = Math.min(84, innerHeight - side.offsetHeight - 16) + "px"))).observe(side); // taller than the window: stick by its bottom
  let active;
  const show = (i, row) => {
    if (row === active) return;
    active?.classList.remove("on");
    (active = row).classList.add("on");
    S.sel = key(i);
    side.replaceChildren(...detail(i));
  };
  const rows = h("div", {}, items.map((i) => {
    const row = i.row ||= h("article", {class: "row", tabindex:0, onkeydown:activate},
      media(i.image, i.claim), h("div", {class: "t"}, cut(i.title || i.claim, 80), h("small", {}, tag(i)), people(i)), h("span", {class: "hide tag", html: ICON[i.chain]}, CHAINS[i.chain].name), h("span", {class: "mono hide"}, "#" + i.tokenId), h("span", {class: "price"}, xi(i.price), usdNode(i.price)));
    row.classList.remove("on");
    row.onclick = () => innerWidth > 900 ? show(i, row) : openItem(i);
    return row;
  }));
  const k = items.findIndex((i) => key(i) === S.sel);
  if (k >= 0 && innerWidth > 900) show(items[k], rows.children[k]);
  return h("div", {class: "rows"}, rows, side);
}

// The detail of one listing: the bounty's story, the terms, and buy or cancel.
function detail(i, inPanel) {
  requireV3(i);
  const status = h("p", {class: "note"});
  const royalty = i.v === "v3" ? 0n : i.price * 500n / 10000n;
  const act = async (b, fn, label) => {
    b.disabled = true; status.className = "note";
    try { const r = await fn((s) => (status.textContent = s)); status.textContent = label; b.remove(); changed(i.chain, i, r?.blockNumber); }
    catch (e) { status.className = "note err"; status.textContent = decodeError(e); b.disabled = false; }
  };
  const mineL = S.account === i.seller, pic = media(i.image, i.claim, true), sb = share(i);
  // the share button sits on the photo's top-left corner once it loads, else on the box
  pic.classList.add("hasshare");
  new MutationObserver(() => {
    const img = pic.querySelector("img");
    if (img && !img.parentNode.classList.contains("frame")) { const f = h("span", {class: "frame"}); img.replaceWith(f); f.append(img, sb); }
    else if (!pic.contains(sb)) pic.append(sb);
  }).observe(pic, {childList: true});
  pic.append(sb);
  pic.tabIndex = 0; pic.setAttribute("role", "button"); pic.setAttribute("aria-label", "view the image full size");
  pic.onkeydown = (e) => e.target === pic && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pic.click());
  pic.onclick = () => { const img = pic.querySelector("img"); if (img) shell.append(h("div", {class: "zoom", onclick: (e) => e.currentTarget.remove()}, h("img", {src: img.src, alt: img.alt, referrerpolicy: "no-referrer"}))); };
  return [
    pic,
    head(i),
    people(i),
    lore(i),
    h("div", {class: "facts"},
      h("div", {}, h("span", {}, "seller listings"), h("a", {href: "#seller/" + i.seller, title: "all listings by " + i.seller, onclick: (e) => { e.preventDefault(); openSeller(i.seller); }}, "view all ↗")),
      h("div", {}, h("span", {}, "listing"), copy(i.id)),
      i.listedAt ? h("div", {}, h("span", {}, "listed"), h("span", {}, DAY.format(new Date(i.listedAt * 1000)))) : null),
    h("div", {class: "buybox"},
      h("div", {}, h("small", {}, mineL ? "your price" : "you pay"), h("div", {class: "pay"}, h("b", {title: i.price + " wei"}, xi(i.price)), usdNode(i.price, (v) => `(~${v} USD)`))),
      mineL ? h("button", {class: "btn", onclick: (e) => act(e.currentTarget, (st) => send(i.chain, i.market, call("0x40e58ee5", BigInt(i.id)), 0n, TOPIC.cancel, i.market, st), "cancelled, the nft is back in your wallet")}, "cancel listing")
        : h("button", {class: "btn primary", onclick: (e) => (S.account ? act(e.currentTarget, async (st) => {
          return send(i.chain, i.market, call("0xd96a094a", BigInt(i.id)), i.price, TOPIC.buy, i.market, st, async () => {
            // buy only the terms shown, read through the wallet's own node
            const l = await wallet("eth_call", [{to: i.market, data: call("0xde74e57b", BigInt(i.id))}, "latest"], 20000);
            if (l.length < 2 + 64 * 6 || addr(l, 0) !== i.seller || word(l, 1) !== i.price || addr(l, 2) !== i.collection || word(l, 5) !== i.tokenId) throw new Error("this listing changed; reload");
          });
        }, "bought, the nft is in your wallet") : chooseWallet(inPanel && (() => openItem(i))))}, S.account ? "buy" : "connect to buy"),
      split(i.price, royalty, mineL), status)];
}
// The bounty behind the photo: what was asked (a quote bar) and the claim that won it (hooked under it, with a ✓).
// Bounty story and winning claim.
const DAY = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
async function loreOf(i) {
  if (i.lore) return i.lore;
  const core = CHAINS[i.chain].cols[i.collection].core;
  const [claim, bounty] = await multi(i.chain, [[core, call("0xa888c2cd", i.tokenId)], [core, call("0xdc2f8744", i.bountyId)]]);
  const L = {};
  try { L.claimer = addr(claim, 1); L.claim = str(claim, 160); L.at = Number(word(claim, 6)); } catch {}
  try { L.issuer = addr(bounty, 1); L.ask = str(bounty, 96); } catch {}
  return (i.lore = L);
}
function storyProfile(a) {
  return /^0x[0-9a-f]{40}$/i.test(a) && !/^0x0{40}$/.test(a) ? profileLink(a) : null;
}
function lore(i) {
  if (!i.title || i.bountyId == null) return null;
  const when = h("span", {}, sk()), body = h("div", {class: "in"}, sk(), sk());
  const box = h("details", {class: "lore"},
    h("summary", {html: '<b>lore</b><span></span><span></span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5 6 7.5 9 4.5"/></svg>'}), body);
  const sum = box.firstChild;
  sum.children[1].replaceWith(h("span", {}, i.amount ? "bounty " + xi(i.amount) : "bounty"));
  sum.children[2].replaceWith(when);
  loreOf(i).then((L) => {
    soften(when); soften(body, 300);
    when.textContent = L.at ? "claimed " + DAY.format(new Date(L.at * 1000)) : i.date ? "posted " + DAY.format(new Date(Number(i.date) * 1000)) : "";
    const thumb = media(i.image, i.claim);
    body.replaceChildren(
      L.ask ? h("div", {class: "ask"}, h("p", {}, storyProfile(L.issuer), " ", L.ask), i.url ? h("a", {class: "more", href: i.url, target: "_blank", rel: "noopener"}, "read on poidh ↗") : null) : null,
      h("div", {class: "ans"}, h("span", {class: "hook"}), h("span", {class: "th"}, thumb, h("i", {"aria-label": "winning claim"}, "✓")), h("span", {}, storyProfile(L.claimer), " ", L.claim || i.claim)));
  }).catch(() => { when.textContent = ""; body.replaceChildren(h("p", {class: "note err"}, "could not load the story; try again later")); });
  return box;
}

// Title on the left, scrolling when it does not fit; network, version and token id on the right, the id linking to the explorer.
function head(i) {
  const name = h("span", {}, i.title || i.claim || "#" + i.tokenId), h2 = h("h2", {title: name.textContent}, name);
  requestAnimationFrame(() => {
    const over = name.offsetWidth - h2.clientWidth;
    if (over <= 0) return;
    h2.style.setProperty("--d", -over + "px"); h2.style.setProperty("--t", Math.max(6, over / 25) + "s"); h2.classList.add("run");
  });
  return h("div", {class: "dh"}, h2, h("div", {}, h("span", {html: ICON[i.chain], title: CHAINS[i.chain].name}),
    h("a", {href: `${SCAN[i.chain]}/nft/${i.collection}/${i.tokenId}`, target: "_blank", rel: "noopener", title: "view on the explorer"}, "#" + i.tokenId),
    ));
}
function share(i) {
  const url = location.origin + location.pathname + "#" + slug(i), LINK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10.5V2M5 4.8 8 2l3 2.8"/><path d="M4.5 7H3.8c-.7 0-1.3.6-1.3 1.3v4.4c0 .7.6 1.3 1.3 1.3h8.4c.7 0 1.3-.6 1.3-1.3V8.3c0-.7-.6-1.3-1.3-1.3h-.7"/></svg>';
  const b = h("button", {class: "share", title: "share this listing", "aria-label": "share this listing", html: LINK, onclick: (e) => {
    e.stopPropagation(); // not a tap on the photo
    if (navigator.share && matchMedia("(pointer:coarse)").matches) return navigator.share({title: i.title || "poidh NFTs", url}).catch(() => {});
    navigator.clipboard?.writeText(url).then(() => {
      b.classList.add("done"); b.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>'; b.title = "link copied";
      setTimeout(() => { b.classList.remove("done"); b.innerHTML = LINK; b.title = "share this listing"; }, 1400);
    }, () => {});
  }});
  return b;
}
const split = (price, royalty, mine) => h("details", {class: "split"},
  h("summary", {html: `where it goes <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5 6 7.5 9 4.5"/></svg>`}),
  h("div", {}, h("p", {class: "bar2"}, h("i"), royalty ? h("i") : null),
    h("div", {}, h("span", {}, mine ? "you get" : "seller"), h("b", {}, xi(price - royalty))),
    h("div", {}, royalty ? h("span", {}, "5% royalty to ", h("span", {class: "poidh"}, "poidh")) : h("span", {}, "royalty"), h("b", {}, xi(royalty))),
    h("div", {}, h("span", {}, "market fee"), h("b", {}, "Ξ0"))));
const copy = (v) => {
  const b = h("button", {class: "copy", title: "click to copy " + v, onclick: () => navigator.clipboard?.writeText(String(v)).then(() => {
    b.classList.add("done"); b.textContent = "copied";
    setTimeout(() => { b.classList.remove("done"); b.textContent = short(String(v)); }, 1200);
  }, () => {})}, short(String(v)));
  return b;
};

let back; // where focus returns when the panel closes
const behind = (on) => root.querySelectorAll("header,#view,footer").forEach((el) => (el.inert = on));
function openPanel(...kids) {
  $("panel").classList.remove("lp"); ql = null;
  if (!shell.classList.contains("open")) back = root.activeElement;
  const x = h("button", {class: "x", "aria-label": "close", onclick: closePanel}, "×");
  $("panel").replaceChildren(x, ...kids.flat()); $("panel").inert = false;
  shell.classList.add("open"); behind(true);
  x.focus({preventScroll: true});
}
function closePanel() {
  if (location.hash) history.replaceState(history.state, "", S.tab === "seller" ? "#seller/" + S.seller : location.pathname + location.search);
  if (!shell.classList.contains("open")) return;
  shell.classList.remove("open"); behind(false); $("panel").inert = true;
  back?.focus?.({preventScroll: true});
}
const slug = (i) => `${SLUG[i.chain]}/${i.v}/${i.tokenId}`;
const openItem = (i) => { openPanel(...detail(i, true)); history.replaceState(history.state, "", "#" + slug(i)); };
// A link names the network, version and token id, as one NFT has at most one listing.
function route() {
  if (signal.aborted) return true;
  const sm = /^#seller\/(0x[0-9a-fA-F]{40})$/.exec(location.hash);
  if (sm) { if (S.seller !== sm[1].toLowerCase() || S.tab !== "seller") openSeller(sm[1].toLowerCase()); return true; }
  const m = /^#(arbitrum|base|mainnet)\/(v3)\/(\d{1,78})$/.exec(location.hash);
  if (!m) return true;
  const chain = +Object.keys(SLUG).find((k) => SLUG[k] === m[1]), done = S.loaded >= 3;
  const i = S.items.find((x) => x.chain === chain && x.v === m[2] && String(x.tokenId) === m[3]);
  if (i) { if (S.tab !== "browse") { S.tab = "browse"; draw(); } openItem(i); return true; }
  if (done) openPanel(h("h2", {}, "not for sale"), h("p", {class: "note"}, `${m[1]} ${m[2]} #${m[3]} is not listed now. it may have sold or been cancelled.`));
  return done;
}
let routed = false;
window.addEventListener("hashchange", () => route(), {signal});

// Strict price: digits with at most 18 decimals, to exact wei.
function parsePrice(s) {
  if (/^[1-9]\d{0,2}(,\d{3})+$/.test(s.trim())) return null; // "1,000" or "1,500": ambiguous, so neither
  const m = /^(0|[1-9]\d*)?(?:\.(\d{1,18}))?$/.exec(s.trim().replace(",", ".")); // ".01" is fine; "0,01" too, as phones in comma locales type it
  if (!m || !(m[1] || m[2])) return null;
  const wei = BigInt(m[1] || 0) * 10n ** 18n + BigInt((m[2] || "").padEnd(18, "0"));
  return wei > 0n && wei < 2n ** 96n ? wei : null;
}

// Approve if needed, then list; `status` shows the steps. Shared by the yours page and the quick list panel.
async function listNft(n, wei, status, done) {
  requireV3(n);
  const market = CHAINS[n.chain].markets[0], me = S.account;
  const [approved, all] = await multi(n.chain, [[n.collection, call("0x081812fc", n.tokenId)], [n.collection, call("0xe985e9c5", S.account, market)]]);
  const approve = addr(approved, 0) !== market && word(all, 0) !== 1n;
  const step = (k) => (s) => (status.textContent = ` · ${k} of ${approve ? 2 : 1}` + (s.includes("tx ") ? " · " + s.slice(s.indexOf("tx ")) : ""));
  if (S.account !== me) throw new Error("wallet changed; try again");
  if (approve) await send(n.chain, n.collection, call("0x095ea7b3", market, n.tokenId), 0n, null, null, step(1));
  if (S.account !== me) throw new Error("wallet changed; try again");
  const r = await send(n.chain, market, call("0x5e60f358", n.collection, n.tokenId, wei), 0n, TOPIC.list, market, step(approve ? 2 : 1));
  status.textContent = " · listed";
  done?.(); changed(n.chain, n, r.blockNumber);
}
function sellParts(n, done) {
  const status = h("span"), terms = h("div", {class: "facts"});
  const input = h("input", {inputmode: "decimal", placeholder: "0.01", "aria-label": "price in eth", autocomplete: "off", oninput: () => {
    const wei = parsePrice(input.value), royalty = wei && n.v !== "v3" ? wei * 500n / 10000n : 0n;
    btn.disabled = !wei;
    terms.replaceChildren(...(!wei ? (input.value.trim() ? [h("p", {class: "note err"}, "enter a price in eth, like 0.05")] : []) : [h("div", {}, h("span", {}, royalty ? "5% royalty to poidh" : "royalty"), h("span", {}, xi(royalty))), h("div", {}, h("span", {}, "you get"), h("span", {}, xi(wei - royalty)))]));
  }});
  const btn = h("button", {class: "btn primary", disabled: true, onclick: async () => {
    const wei = parsePrice(input.value);
    if (!wei) return;
    btn.disabled = input.disabled = true; status.className = "";
    try { await listNft(n, wei, status, done); }
    catch (e) { status.className = "err"; status.textContent = " · " + decodeError(e); btn.disabled = input.disabled = false; }
  }}, "list for sale");
  return [h("label", {}, "price in eth"), input, terms, h("div", {class: "buybox"}, h("span", {class: "note line"}, h("span", {}, "escrow holds your NFT until sale or cancellation. your profile and score may change while listed."), status), btn)];
}
const listForm = (n) => openPanel(media(n.image, n.claim), head(n), ...sellParts(n));

// ---------- quick list: pick one of your unlisted nfts and price it, without leaving browse ----------
const CHEV = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5 6 7.5 9 4.5"/></svg>';
function quickList() {
  if (!S.account) return chooseWallet(quickList);
  const Q = {q: "", net: "all", sel: null}, tiles = new Map();
  const count = h("div", {class: "cnt"}), grid = h("div", {class: "g"}), dock = h("div", {class: "dock"});
  const search = h("input", {type: "search", placeholder: "search by name or token id", "aria-label": "search your nfts", autocomplete: "off", oninput: () => { Q.q = search.value; fill(); }});
  const nets = h("div", {class: "seg nets"}, ["all", 42161, 8453, 1].map((v) => h("button", {class: v === "all" ? "on" : "", title: v === "all" ? "all networks" : CHAINS[v].name, html: v === "all" ? "all" : ICON[v], onclick: (e) => {
    nets.querySelector(".on").classList.remove("on"); e.currentTarget.classList.add("on"); Q.net = v; fill();
  }})));
  const tile = (n) => {
    const k = key(n);
    if (!tiles.has(k)) tiles.set(k, h("button", {class: "tile", title: n.title || n.claim || "#" + n.tokenId, onclick: () => pick(n)}, media(n.image, n.claim), h("em", {}, "#" + n.tokenId)));
    return tiles.get(k);
  };
  function fill() {
    const q = Q.q.trim().toLowerCase().replace(/^#/, ""), busy = Object.values(S.scan).includes("checking");
    const rows = S.mine.filter((n) => (Q.net === "all" || n.chain == Q.net) && (!q || String(n.tokenId) === q || (n.title || n.claim || "").toLowerCase().includes(q))).sort((a, b) => b.chain - a.chain || Number(b.tokenId) - Number(a.tokenId));
    const failed = Object.keys(CHAINS).filter((id) => S.scan[id] === "failed").map((id) => CHAINS[id].name).join(", ");
    count.replaceChildren(busy && !S.mine.length ? "looking through your wallet…" : `${S.mine.length} ready to list`, ...(failed ? [h("span", {class: "err"}, ` · could not check ${failed} · `), h("button", {class: "linkish", onclick: () => { pending = null; refreshMine(); }}, "retry")] : []));
    grid.replaceChildren(...(rows.length ? rows.map(tile) : busy && !S.mine.length ? Array.from({length: 8}, () => h("div", {class: "tile ph sk"}))
      : [h("p", {class: "empty"}, S.mine.length ? "nothing matches" : "no unlisted poidh nfts in this wallet")]));
    grid.querySelectorAll(".tile.on").forEach((t) => t.classList.remove("on"));
    if (Q.sel) tiles.get(key(Q.sel))?.classList.add("on");
  }
  function pick(n) {
    if (dock.dataset.busy) return; // a listing is in flight
    Q.sel = n; fill();
    dock.replaceChildren(...(n ? parts(n) : [h("p", {class: "hint"}, "pick one to set its price")]));
    if (n) soften(dock, 200), dock.querySelector("input").focus({preventScroll: true});
  }
  function parts(n) {
    const status = h("p", {class: "qst"}), you = h("div", {class: "you"});
    const price = () => { const wei = parsePrice(input.value); return [wei, wei && n.v !== "v3" ? wei * 500n / 10000n : 0n]; };
    const input = h("input", {inputmode: "decimal", placeholder: "0.01", "aria-label": "price in eth", autocomplete: "off", oninput: () => {
      const [wei, royalty] = price(), open = you.querySelector("details")?.open;
      btn.disabled = !wei; status.textContent = ""; status.className = "qst";
      if (!wei) return you.replaceChildren(input.value.trim() ? h("p", {class: "note err"}, "enter a price in eth, like 0.05") : "");
      const d = split(wei, royalty, true);
      d.firstChild.replaceChildren("you get ", h("b", {}, xi(wei - royalty)), " ", h("span", {html:CHEV})); d.open = !!open;
      you.replaceChildren(d);
    }, onkeydown: (e) => e.key === "Enter" && !btn.disabled && btn.click()});
    const btn = h("button", {class: "go", disabled: true, onclick: async () => {
      const [wei] = price();
      if (!wei) return;
      btn.disabled = input.disabled = true; dock.dataset.busy = 1; status.className = "qst";
      const st = {set textContent(v) { status.textContent = v.replace(/^ · /, ""); }};
      try { await listNft(n, wei, st); btn.textContent = "listed"; status.textContent = "it is on the market now"; }
      catch (e) { status.className = "qst err"; status.textContent = decodeError(e); btn.disabled = input.disabled = false; }
      finally { delete dock.dataset.busy; }
    }}, "list for sale");
    return [h("div", {class: "qrow"}, media(n.image, n.claim), h("div", {class: "nm"}, h("b", {}, n.title || n.claim || "#" + n.tokenId), h("small", {}, CHAINS[n.chain].name + " · #" + n.tokenId)),
      h("label", {class: "px"}, h("span", {class:"eth-input"}, "Ξ"), input)), h("p", {class:"note"}, "escrow holds your NFT until sale or cancellation. your profile and score may change while listed."), you, btn, status];
  }
  openPanel(h("div", {class: "top"}, h("h2", {}, "list an nft"), count,
    h("div", {class: "find"}, h("label", {class: "q", html: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.6"/><path d="m10.5 10.5 3.2 3.2"/></svg>'}, search), nets)),
    h("div", {class: "gridw"}, grid), dock);
  $("panel").classList.add("lp");
  ql = fill;
  pick(null);
  if (!Object.keys(S.scan).length) refreshMine();
}

function yours() {
  if (!S.account) return h("main", {}, h("div", {class: "yhead"}, h("h1", {}, "yours")),
    h("p", {class: "mute"}, "connect a wallet to sell your poidh nfts and withdraw what they earn."), h("button", {class: "btn primary gap", onclick: () => chooseWallet()}, "connect a wallet"));
  const listed = S.items.filter((i) => i.seller === S.account), sets = {all: [...listed, ...S.mine], listed, unlisted: S.mine};
  const live = new Set(sets.all.map(key));
  for (const k of S.keep.keys()) if (!live.has(k)) S.keep.delete(k);
  const nets = (st) => Object.keys(CHAINS).filter((id) => S.scan[id] === st).map((id) => CHAINS[id].name).join(", ");
  const checking = nets("checking"), failed = nets("failed");
  const list = h("div", {class: "inv"});
  const render = () => {
    const rows = sets[S.own];
    list.replaceChildren(h("div", {class: "irow cols"}, h("span"), h("span", {}, "bounty"), h("span", {}, "collection"), h("span", {}, "status"), h("span", {}, "price"), h("span")),
      ...(rows.length ? rows.map(item) : checking ? [0, 1, 2].map(skRow) : [h("p", {class: "empty"}, S.failed.length && S.own !== "unlisted" ? `could not load listings on ${S.failed.join(", ")}` : S.own === "listed" ? "nothing listed" : "no poidh nfts in this wallet")]), addById());
  };
  render();
  return h("main", {},
    h("div", {class: "yhead"}, h("h1", {}, "yours"), owedBar()),
    h("div", {class: "ownbar"}, h("div", {class: "seg own"}, Object.keys(sets).map((k) => h("button", {class: k === S.own ? "on" : "", onclick: (e) => {
      e.currentTarget.parentNode.querySelector(".on").classList.remove("on"); e.currentTarget.classList.add("on"); S.own = k; render();
    }}, k + " ", h("b", {}, sets[k].length)))),
      checking ? h("span", {class: "note"}, `checking ${checking}…`) : failed ? h("span", {class: "note err"}, `could not check ${failed} · `, h("button", {class: "linkish", onclick: () => { pending = null; refreshMine(); }}, "retry")) : null),
    list);
}



// ---------- usd: Chainlink's ETH/USD feed on Ethereum, read once per visit ----------
const FEED = "0x5f4ec3df9cbd43714fe2740f5e3616155c5b8419";
const usdNodes = new Set();
const usdOf = (wei) => { const v = Number(wei) / 1e18 * S.usd; return v >= 100 ? "$" + Math.round(v).toLocaleString("en-US") : "$" + v.toFixed(2); };
const fillUsd = (el) => (el.textContent = S.usd ? el.wrap(usdOf(el.wei)) : "");
function usdNode(wei, wrap = (v) => v) {
  const el = h("small", {class: "usd"});
  el.wei = wei; el.wrap = wrap; usdNodes.add(el); fillUsd(el);
  return el;
}
async function loadUsd() {
  try {
    const d = await read(1, FEED, "0xfeaf968c"), price = Number(word(d, 1)) / 1e8, at = Number(word(d, 3)); // latestRoundData, 8 decimals
    if (price > 0 && Date.now() / 1000 - at < 2 * 86400) { S.usd = price; usdNodes.forEach((el) => (el.isConnected || el.closest?.(".card") ? fillUsd(el) : usdNodes.delete(el))); }
  } catch {}
}

// ---------- seller page ----------
function openSeller(a) {
  closePanel();
  Object.assign(S, {tab: "seller", seller: a});
  history.replaceState(history.state, "", "#seller/" + a);
  draw(); scrollTo(0, 0);
}
function goBrowse() {
  closePanel(); S.tab = "browse";
  history.replaceState(history.state, "", location.pathname + location.search);
  draw(); scrollTo(0, 0);
}
function sellerView() {
  const a = S.seller, listed = S.items.filter((i) => i.seller === a).sort(newest);
  const chains = [...new Set(listed.map((i) => i.chain))].sort();
  const out = (href, text) => h("a", {href, target: "_blank", rel: "noopener"}, text + " ↗");
  const name = profileLink(a);
  const copyWallet = h("button", {class:"linkish", onclick:() =>
    navigator.clipboard?.writeText(a).then(() => {
      copyWallet.textContent = "copied";
      setTimeout(() => { copyWallet.textContent = "copy address"; }, 1000);
    }, () => {})}, "copy address");
  const stat = (k, v) => h("div", {class: "orow"}, h("span", {}, k), h("span", {class: "mono"}, v));
  const floor = listed.reduce((m, i) => (m == null || i.price < m ? i.price : m), null);
  const list = listed.length ? h("div", {class: "grid"}, listed.map((i) => (i.card ||= card(i)))) : h("p", {class: "empty"}, S.loaded < 3 ? "loading…" : "nothing for sale");
  return h("main", {},
    h("div", {class: "yhead shead"},
      h("div", {}, h("a", {href: "./", class: "back", onclick: (e) => { e.preventDefault(); goBrowse(); }}, "← browse"),
        h("div", {class: "sname"}, h("h1", {}, name), h("span", {class: "slinks"}, (chains.length ? chains : [8453]).map((id) => out(`${SCAN[id]}/address/${a}`, SCAN[id].split("//")[1].split(".")[0])), copyWallet))),
      h("div", {class: "owedbar"}, h("div", {class: "ohead"}, h("b", {}, "seller stats")),
        stat("listed now", String(listed.length)), stat("floor", floor == null ? "–" : xi(floor)))),
    list);
}




































function pill() {
  const ids = Object.keys(CHAINS).filter((id) => S.net === "all" || id == S.net), items = S.items.filter((i) => ids.includes(String(i.chain)));
  const known = S.loaded >= 3 || items.length, floor = items.reduce((m, i) => (m == null || i.price < m ? i.price : m), null);


  const el = $("pill"), vals = [
    [known ? String(items.length) : null, "listed", "", 10],


    [!known ? null : floor == null ? "–" : xi(floor), "floor", "", 52]];
  if (el.children.length !== vals.length) el.replaceChildren(...vals.map(([, label]) => h("span", {}, h("b"), label)));
  vals.forEach(([v, , title, w], j) => { // only what changed is touched, so redraws never flicker
    const c = el.children[j], b = c.firstChild, key = v ?? "";
    c.title = title;
    if (b.key === key && b.firstChild) return;
    const was = b.key === "";
    b.key = key;
    if (v == null) { const k = sk(); k.style.width = w + "px"; b.replaceChildren("\u200b", k); } // the empty character gives a skeleton the text's baseline
    else { b.replaceChildren(h("span", {}, v)); if (was) soften(b); }
  });
}

const busy = new Set(); // chains with a withdrawal in flight
function owedBar() {
  const ids = Object.keys(CHAINS).filter((id) => S.owed[id] !== 0n), note = S.note ? h("small", {}, S.note) : null;
  if (!ids.length) return h("div", {class: "owedbar"}, h("div", {class: "ohead"}, h("b", {}, "nothing to withdraw")), note || h("small", {class: "mute"}, "sale proceeds and royalties show up here"));
  const total = ids.some((id) => S.owed[id] === undefined) ? sk() : ids.some((id) => S.owed[id] === null) ? null : h("b", {class: "mono"}, xi(ids.reduce((s, id) => s + S.owed[id], 0n)));
  return h("div", {class: "owedbar"}, h("div", {class: "ohead"}, h("b", {}, "to withdraw"), total), note,
    ids.map((id) => {
      const w = S.owed[id], c = CHAINS[id], me = S.account, st = h("span", {class: "note"}, busy.has(id) ? "withdrawing…" : "");
      const go = w && !busy.has(id) ? h("button", {class: "dotted", onclick: async () => {
        go.hidden = true; st.className = "note"; busy.add(id);
        try {
          let paid = 0n, at;
          for (const m of c.markets) {
            const r = await send(+id, m, call("0x51cff8d9", S.account), 0n, TOPIC.withdraw, m, (s) => (st.textContent = s));
            at = r.blockNumber;
            paid += word(r.logs.find((l) => l.address.toLowerCase() === m && l.topics[0] === TOPIC.withdraw).data, 1);
          }
          if (S.account === me) { S.note = `${xi(paid)} sent to your wallet on ${c.name}`; changed(+id, null, at); }
        } catch (err) {
          st.className = "note err"; st.textContent = decodeError(err); go.hidden = false;
          if (!st.isConnected && S.account === me) S.note = `withdraw on ${c.name}: ${decodeError(err)}`;
        } finally { if (S.account === me) { busy.delete(id); if (!st.isConnected) draw(S.tab === "yours"); } }
      }}, "withdraw") : null;
      return h("div", {class: "orow"}, h("span", {class: "tag", html: ICON[id]}, c.name), w === undefined ? sk() : h("span", {class: "mono"}, w === null ? "could not read" : xi(w)), st, go);
    }));
}

const sk = () => h("i", {class: "sk l"});
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function soften(el, ms = 240) { // a quiet fade for content that replaces a skeleton; Web Animations so re-inserted nodes do not replay it
  if (!calm.matches && el?.animate) el.animate([{opacity: 0}, {opacity: 1}], {duration: ms, easing: "cubic-bezier(.2,0,0,1)"});
  return el;
}
const tag = (n) => h("span", {class: "tag", html: ICON[n.chain], title: CHAINS[n.chain].name}, h("span", {class: "mute"}, "#" + n.tokenId));
const skRow = () => h("div", {class: "item"}, h("div", {class: "irow"}, h("div", {class: "ph sk"}), h("div", {}, sk(), sk())));
// One row per NFT you hold or have listed; selling opens the price form under the row.
function item(n) {
  requireV3(n);
  const k = key(n);
  if (S.keep.has(k)) return S.keep.get(k);
  const forSale = n.seller === S.account, st = h("small", {class: "note"}), more = h("div", {class: "sell", hidden: true});
  const action = forSale
    ? h("button", {class: "btn", onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true; S.keep.set(k, row);
        try {
          const r = await send(n.chain, n.market, call("0x40e58ee5", BigInt(n.id)), 0n, TOPIC.cancel, n.market, (s) => (st.textContent = s));
          st.textContent = "cancelled, back in your wallet"; S.keep.delete(k); changed(n.chain, n, r.blockNumber);
        } catch (err) { st.className = "note err"; st.textContent = decodeError(err); b.disabled = false; }
      }}, "cancel listing")
    : h("button", {class: "btn primary", onclick: (e) => {
        const b = e.currentTarget;
        if (!more.firstChild) more.append(...sellParts(n, () => S.keep.delete(k)));
        more.hidden = !more.hidden;
        b.textContent = more.hidden ? "set price" : "close"; b.className = more.hidden ? "btn primary" : "btn";
        if (more.hidden) S.keep.delete(k); else { S.keep.set(k, row); more.querySelector("input").focus(); }
      }}, "set price");
  const row = h("div", {class: "item"},
    h("div", {class: "irow"}, media(n.image, n.claim),
      h("div", {class: "tt"}, h("div", {}, cut(n.title || n.claim || "#" + n.tokenId, 80)), h("small", {}, tag(n), forSale ? ` · ${xi(n.price)}` : ""), st),
      h("div", {class: "coll"}, tag(n)),
      h("span", {class: forSale ? "chip" : "chip held"}, forSale ? "listed" : "unlisted"),
      h("span", {class: "price"}, forSale ? xi(n.price) : "–"),
      action),
    more);
  return row;
}

let finder; // kept across redraws so a half-typed search is not lost
const addById = () => (finder ||= makeFinder());
function makeFinder() { // fallback when an NFT does not show up
  const sel = h("select", {class: "btn", "aria-label": "network"}, Object.entries(CHAINS).map(([id, c]) => h("option", {value: id}, c.name)));
  const tok = h("input", {class: "narrow", inputmode: "numeric", placeholder: "token id", "aria-label": "token id"}), st = h("p", {class: "note err"});
  const form = h("div", {class: "find"}, sel, tok, h("button", {class: "btn", onclick: async () => {
    const id = +sel.value, cs = Object.keys(CHAINS[id].cols);
    st.textContent = "";
    if (!/^\d{1,30}$/.test(tok.value.trim())) return (st.textContent = "the token id is a whole number, like 1514");
    const tokenId = BigInt(tok.value.trim()), me = S.account;
    try {
      const owners = await multi(id, cs.map((c) => owner(c, tokenId)));
      const collection = cs.find((c, j) => owners[j] && addr(owners[j], 0) === me);
      if (!collection) throw 0;
      const n = {chain: id, collection, tokenId};
      const [d] = await describe(n.chain, [n]);
      if (S.account === me) listForm(d);
    } catch { st.textContent = "this nft is not in your wallet"; }
  }}, "find"), st);
  return h("details", {class: "findwrap", ontoggle: (e) => e.currentTarget.open && tok.focus()},
    h("summary", {html: `missing one? find an nft by token id <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5 6 7.5 9 4.5"/></svg>`}), form);
}

function rpcSettings() {
  openPanel(h("h2", {}, "network settings"), h("p", {class: "note"}, "add your own rpc urls (space separated); they are tried first, then the public ones."),
    Object.entries(CHAINS).flatMap(([id, c]) => [h("label", {}, c.name), h("input", {"aria-label": c.name + " rpc urls", value: store.getItem("rpc" + id) || "", onchange: (e) => store.setItem("rpc" + id, e.target.value.trim())})]),
    h("button", {class: "btn gap", onclick: () => { closePanel(); metadata.clear(); checked.clear(); loadAll(); }}, "save and reload"));
}

root.querySelectorAll("nav button").forEach((b) => (b.onclick = () => { if (S.tab === "seller") history.replaceState(history.state, "", location.pathname + location.search); S.tab = b.dataset.tab; S.note = ""; if (S.tab === "yours") { refreshMine(); loadAll(); } else draw(); }));
$("owedChip").onclick = () => { if (S.tab === "seller") history.replaceState(history.state, "", location.pathname + location.search); S.tab = "yours"; refreshMine(); };
$("rpcBtn").onclick = rpcSettings;
$("scrim").onclick = closePanel;
window.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const z = root.querySelector(".zoom"); z ? z.remove() : closePanel(); }, {signal});
loadAll();
loadUsd();
return {
  setWallet(address, provider) {
    if (address === S.account && provider === S.wallet) return;
    if (shell.classList.contains("open")) closePanel();
    forget();
    S.account = address;
    S.wallet = provider;
    refreshMine();
  },
  unavailable() {
    openPanel(h("p", {}, "Wallet unavailable. Reconnect from the poidh header."));
  },
  dispose() {
    lifetime.abort();
    profileObserver?.disconnect();
    profileChanges.disconnect();
    mountedProfiles.clear();
    epoch++; loads++; S.account = S.wallet = null;
    resize?.disconnect();
    images.forEach(observer => observer.disconnect());
    blobs.forEach(url => URL.revokeObjectURL(url));
    root.replaceChildren();
  }
};
}
