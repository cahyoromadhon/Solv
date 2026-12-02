import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import type { Address } from 'viem';
import {
  MODULE_INFO,
  SOLV_ESCROW_ABI,
  SOLV_ESCROW_ADDRESS,
  XLAYER_CHAIN_ID,
  createAppWalletClient,
  explorerAddressUrl,
  getEthereumProvider,
  getStatusLabel,
  publicClient,
  type EscrowOrder,
} from '../config/contracts';
import {
  formatCountdown,
  formatSUSD,
  truncateAddress,
  truncateHex,
} from '../utils/crypto';
import type { TxNotification } from './CreateEscrowPanel';

interface EscrowBoardProps {
  escrows: EscrowOrder[];
  isLoading: boolean;
  loadError: string | null;
  account: string | null;
  chainId: number | null;
  nowUnix: number;
  onRefresh: () => void;
  onOpenSettleModal: (escrow: EscrowOrder) => void;
  onOpenInvoice: (escrowId: number) => void;
  onScrollToCreate: () => void;
  onSwitchNetwork: () => void;
  onNotify: (note: Omit<TxNotification, 'id'>) => void;
}

type StatusFilter = 'all' | '1' | '2' | '3';
type ModuleFilter = 'all' | '0' | '1' | '2';

export const EscrowBoard: React.FC<EscrowBoardProps> = ({
  escrows,
  isLoading,
  loadError,
  account,
  chainId,
  nowUnix,
  onRefresh,
  onOpenSettleModal,
  onOpenInvoice,
  onScrollToCreate,
  onSwitchNetwork,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [refundingId, setRefundingId] = useState<number | null>(null);

  const filteredEscrows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return escrows.filter((item) => {
      if (statusFilter !== 'all' && item.status !== Number(statusFilter)) return false;
      if (moduleFilter !== 'all' && item.moduleType !== Number(moduleFilter)) return false;
      if (!q) return true;
      return (
        String(item.id) === q ||
        `#${item.id}` === q ||
        item.client.toLowerCase().includes(q) ||
        item.worker.toLowerCase().includes(q) ||
        item.specHash.toLowerCase().includes(q)
      );
    });
  }, [escrows, statusFilter, moduleFilter, searchQuery]);

  const handleRefundExpired = async (escrow: EscrowOrder) => {
    if (!account) return;
    if (chainId !== XLAYER_CHAIN_ID) {
      onSwitchNetwork();
      return;
    }
    const provider = getEthereumProvider();
    if (!provider) return;

    setRefundingId(escrow.id);
    try {
      const walletClient = createAppWalletClient(provider);
      const txHash = await walletClient.writeContract({
        account: account as Address,
        address: SOLV_ESCROW_ADDRESS,
        abi: SOLV_ESCROW_ABI,
        functionName: 'refundExpired',
        args: [BigInt(escrow.id)],
      });
      onNotify({
        type: 'info',
        title: `Reclaiming Vault #${escrow.id}`,
        message: 'Executing expired vault reclaim on X Layer Mainnet...',
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      onNotify({
        type: 'success',
        title: `Vault #${escrow.id} Reclaimed`,
        message: `${formatSUSD(escrow.amount)} sUSD returned to client wallet.`,
        txHash,
      });
      onRefresh();
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Reclaim Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Unable to reclaim vault.',
      });
    } finally {
      setRefundingId(null);
    }
  };

  return (
    <section id="escrow-ledger" className="scroll-mt-24">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-emerald-400">
            03. Live X Layer State
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
            Settlement Ledger
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Every silicon-gated vault below is read directly from the{' '}
            <a
              href={explorerAddressUrl(SOLV_ESCROW_ADDRESS)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-slate-200 hover:text-sky-400 underline underline-offset-4"
            >
              Solv Vault
            </a>{' '}
            contract on X Layer Mainnet. Share any vault as a permanent DeWEB verification receipt.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#1E2433] bg-[#0F131C] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Sync Chain State</span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#1E2433] bg-[#0F131C] p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#090B10] p-1 border border-[#1E2433]">
            {(
              [
                { value: 'all', label: 'All' },
                { value: '1', label: 'Gated / Armed' },
                { value: '2', label: 'Silicon Verified' },
                { value: '3', label: 'Reclaimed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.value
                    ? 'bg-[#141925] text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by Execution Gate"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as ModuleFilter)}
            className="rounded-lg border border-[#1E2433] bg-[#090B10] px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Execution Gates</option>
            <option value="0">Code & Audit Gate</option>
            <option value="1">Artifact & Content Gate</option>
            <option value="2">Agent Task Gate</option>
          </select>
        </div>

        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by ID, 0x address, or specHash..."
            className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] py-2 pl-8 pr-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Content States */}
      {loadError ? (
        <div className="rounded-xl border border-rose-500/40 bg-[#0F131C] p-8 text-center">
          <p className="text-sm font-medium text-rose-300">{loadError}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#1E2433] bg-[#141925] px-4 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry RPC Read</span>
          </button>
        </div>
      ) : isLoading && escrows.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-36 animate-pulse rounded-xl border border-[#1E2433] bg-[#0F131C]"
            />
          ))}
        </div>
      ) : filteredEscrows.length === 0 ? (
        <div className="rounded-xl border border-[#1E2433] bg-[#0F131C] p-10 text-center">
          <p className="font-display text-lg font-medium text-slate-200">
            {escrows.length === 0 ? 'No Execution Vaults Recorded Yet' : 'No Matching Vaults Found'}
          </p>
          <p className="mt-1.5 text-sm text-slate-400">
            {escrows.length === 0
              ? 'Open the first silicon-gated execution vault on X Layer Mainnet.'
              : 'Try clearing your active status, execution gate, or address filters.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {escrows.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setModuleFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-lg border border-[#1E2433] bg-[#141925] px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onScrollToCreate}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                Open Execution Vault
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#1E2433] rounded-xl border border-[#1E2433] bg-[#0F131C]">
          {filteredEscrows.map((item) => {
            const mod = MODULE_INFO[item.moduleType] ?? MODULE_INFO[0];
            const statusText = getStatusLabel(item.status);
            const isFunded = item.status === 1;
            const isSettled = item.status === 2;
            const isExpired = nowUnix > item.deadline;
            const isClient = Boolean(
              account && account.toLowerCase() === item.client.toLowerCase()
            );
            const canRefund = isFunded && isExpired && isClient;

            return (
              <div
                key={item.id}
                className="p-5 transition-colors hover:bg-[#141925]/60"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Identity & Unboxed Metadata */}
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(item.id)}
                        className="font-display text-lg font-semibold text-slate-100 hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        Vault #{item.id}
                      </button>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-300">
                        {mod.name}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          isSettled
                            ? 'text-emerald-400'
                            : isFunded
                              ? 'text-sky-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {isSettled ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : isFunded ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : (
                          <Undo2 className="h-3.5 w-3.5" />
                        )}
                        <span>{statusText}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>
                        Client:{' '}
                        <a
                          href={explorerAddressUrl(item.client)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-slate-200 hover:text-sky-400"
                        >
                          {truncateAddress(item.client)}
                        </a>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span>
                        Worker:{' '}
                        <a
                          href={explorerAddressUrl(item.worker)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-slate-200 hover:text-sky-400"
                        >
                          {truncateAddress(item.worker)}
                        </a>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono">
                        Circuit #{item.circuitId.toString()}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {isFunded
                          ? formatCountdown(item.deadline, nowUnix)
                          : new Date(item.deadline * 1000).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400">
                      <span>
                        specHash: <span className="text-slate-300">{truncateHex(item.specHash)}</span>
                      </span>
                      {isSettled && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span>
                            deliveryHash:{' '}
                            <span className="text-slate-300">{truncateHex(item.deliveryHash)}</span>
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Output {item.circuitOutput}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right: Amount & Actions */}
                  <div className="flex flex-col items-start gap-3 lg:items-end shrink-0">
                    <div className="font-mono text-xl font-semibold tabular-nums text-slate-100">
                      {formatSUSD(item.amount)}{' '}
                      <span className="text-xs font-normal text-slate-400">sUSD</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2433] bg-[#090B10] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Receipt</span>
                      </button>

                      {isFunded && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenSettleModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Evaluate Circuit & Release Funds</span>
                          </button>

                          <button
                            type="button"
                            disabled={!canRefund || refundingId === item.id}
                            onClick={() => handleRefundExpired(item)}
                            title={
                              !isExpired
                                ? 'Reclaim unlocks once the deadline expires'
                                : !isClient
                                  ? 'Only the original client wallet can reclaim'
                                  : 'Reclaim expired vault'
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2433] bg-[#090B10] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                            <span>{refundingId === item.id ? 'Reclaiming...' : 'Reclaim Expired Vault'}</span>
                          </button>
                        </>
                      )}

                      <a
                        href={explorerAddressUrl(SOLV_ESCROW_ADDRESS)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View Solv Vault on OKLink for Vault #${item.id}`}
                        className="inline-flex items-center rounded-lg border border-[#1E2433] bg-[#090B10] p-1.5 text-slate-400 hover:text-sky-400 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
