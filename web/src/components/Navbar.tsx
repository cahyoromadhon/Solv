import React from 'react';
import { X } from 'lucide-react';
import { truncateAddress } from '../utils/crypto';
import { XLAYER_CHAIN_ID } from '../config/contracts';

interface NavbarProps {
  account: string | null;
  chainId: number | null;
  isConnecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onSwitchNetwork: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  account,
  chainId,
  isConnecting,
  onConnect,
  onDisconnect,
  onSwitchNetwork,
  onNavigateSection,
}) => {
  const isWrongChain = Boolean(account && chainId !== null && chainId !== XLAYER_CHAIN_ID);

  return (
    <header className="sticky top-0 z-40 border-b border-[#1E2433] bg-[#090B10]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('overview');
          }}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-emerald-400 transition-colors"
        >
          <img
            src="./solv-logo.webp"
            alt="Solv logo"
            width={32}
            height={32}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-lg border border-[#1E2433] object-cover shrink-0"
          />
          <span>Solv</span>
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('overview');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-100 hover:underline underline-offset-8 decoration-emerald-500/60 transition-colors"
          >
            Overview
          </a>
          <a
            href="#circuit-sandbox"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('circuit-sandbox');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-100 hover:underline underline-offset-8 decoration-emerald-500/60 transition-colors"
          >
            Silicon Sandbox
          </a>
          <a
            href="#create-escrow"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('create-escrow');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-100 hover:underline underline-offset-8 decoration-emerald-500/60 transition-colors"
          >
            Open Execution Vault
          </a>
          <a
            href="#escrow-ledger"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('escrow-ledger');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-100 hover:underline underline-offset-8 decoration-emerald-500/60 transition-colors"
          >
            Settlement Ledger
          </a>
        </nav>

        <div className="shrink-0">
          {!account ? (
            <button
              type="button"
              onClick={onConnect}
              disabled={isConnecting}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isConnecting ? 'Connecting...' : 'Connect Wallet'}
            </button>
          ) : isWrongChain ? (
            <div className="inline-flex items-center rounded-lg border border-amber-500/40 bg-amber-500/10 overflow-hidden shrink-0">
              <button
                type="button"
                onClick={onSwitchNetwork}
                className="bg-amber-500 px-3.5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Switch to X Layer
              </button>
              <button
                type="button"
                onClick={onDisconnect}
                aria-label="Disconnect wallet"
                title="Disconnect wallet"
                className="px-2.5 py-2 text-amber-300 hover:bg-amber-500/20 hover:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center rounded-lg border border-[#1E2433] bg-[#0F131C] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => onNavigateSection('wallet-bar')}
                className="px-3.5 py-2 font-mono text-sm font-medium text-emerald-400 hover:bg-[#141925] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {truncateAddress(account)}
              </button>
              <button
                type="button"
                onClick={onDisconnect}
                aria-label="Disconnect wallet"
                title="Exit / Disconnect wallet"
                className="border-l border-[#1E2433] px-2.5 py-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
