import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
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
import { formatCountdown, formatSUSD } from '../utils/crypto';
import type { TxNotification } from './CreateEscrowPanel';

interface InvoiceViewProps {
  escrow: EscrowOrder | undefined;
  escrowId: number;
  isLoading: boolean;
  account: string | null;
  chainId: number | null;
  feeBps: bigint;
  nowUnix: number;
  onBack: () => void;
  onOpenSettleModal: (escrow: EscrowOrder) => void;
  onSwitchNetwork: () => void;
  onRefresh: () => void;
  onNotify: (note: Omit<TxNotification, 'id'>) => void;
}

export const InvoiceView: React.FC<InvoiceViewProps> = ({
  escrow,
  escrowId,
  isLoading,
  account,
  chainId,
  feeBps,
  nowUnix,
  onBack,
  onOpenSettleModal,
  onSwitchNetwork,
  onRefresh,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);
  const [isRefunding, setIsRefunding] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify({
        type: 'info',
        title: 'Copy URL',
        message: window.location.href,
      });
    }
  };

  const handleRefund = async () => {
    if (!escrow || !account) return;
    if (chainId !== XLAYER_CHAIN_ID) {
      onSwitchNetwork();
      return;
    }
    const provider = getEthereumProvider();
    if (!provider) return;

    setIsRefunding(true);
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
        message: 'Waiting for X Layer confirmation...',
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      onNotify({
        type: 'success',
        title: `Vault #${escrow.id} Reclaimed`,
        message: `${formatSUSD(escrow.amount)} sUSD returned to client.`,
        txHash,
      });
      onRefresh();
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Reclaim Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Reclaim reverted.',
      });
    } finally {
      setIsRefunding(false);
    }
  };

  if (isLoading && !escrow) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <div className="h-96 animate-pulse rounded-xl border border-[#1E2433] bg-[#0F131C]" />
      </div>
    );
  }

  if (!escrow) {
    return (
      <div className="mx-auto max-w-3xl py-12 text-center rounded-xl border border-[#1E2433] bg-[#0F131C] p-8">
        <h2 className="font-display text-2xl font-semibold text-slate-100">
          Vault Receipt #{escrowId} Not Found On-Chain
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          This vault ID does not exist yet on X Layer Mainnet contract{' '}
          <span className="font-mono text-slate-300">{SOLV_ESCROW_ADDRESS}</span>.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to Settlement Ledger</span>
        </button>
      </div>
    );
  }

  const mod = MODULE_INFO[escrow.moduleType] ?? MODULE_INFO[0];
  const isFunded = escrow.status === 1;
  const isSettled = escrow.status === 2;
  const isRefunded = escrow.status === 3;
  const isExpired = nowUnix > escrow.deadline;
  const isClient = Boolean(account && account.toLowerCase() === escrow.client.toLowerCase());
  const feeAmount = (escrow.amount * feeBps) / 10000n;
  const workerPayout = escrow.amount - feeAmount;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Settlement Ledger</span>
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1E2433] bg-[#0F131C] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 transition-colors cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'DeWEB Link Copied' : 'Copy Shareable DeWEB Link'}</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#1E2433] bg-[#0F131C] p-6 md:p-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-[#1E2433] pb-6 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>DeWEB Verification Receipt</span>
              <span aria-hidden="true">·</span>
              <span>{mod.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Circuit #{escrow.circuitId.toString()}</span>
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-100">
              Vault #{escrow.id}
            </h1>
          </div>

          <div className="md:text-right">
            <div className="font-mono text-3xl font-bold tabular-nums text-slate-100">
              {formatSUSD(escrow.amount)} <span className="text-base font-normal text-slate-400">sUSD</span>
            </div>
            <div
              className={`mt-1 inline-flex items-center gap-1.5 text-sm font-semibold ${
                isSettled ? 'text-emerald-400' : isFunded ? 'text-sky-400' : 'text-amber-400'
              }`}
            >
              {isSettled ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : isFunded ? (
                <Clock className="h-4 w-4" />
              ) : (
                <Undo2 className="h-4 w-4" />
              )}
              <span>{getStatusLabel(escrow.status)}</span>
            </div>
          </div>
        </div>

        {/* 3-Step On-Chain Lifecycle Timeline */}
        <div>
          <h2 className="text-xs font-medium text-slate-400 mb-4">
            Autonomous Settlement Timeline
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-emerald-500/40 bg-[#090B10] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-400">
                <span>01. Vault Armed</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                Client locked {formatSUSD(escrow.amount)} sUSD into the Solv Vault on X Layer.
              </p>
            </div>

            <div
              className={`rounded-lg border p-4 ${
                isSettled
                  ? 'border-emerald-500/40 bg-[#090B10]'
                  : isRefunded
                    ? 'border-amber-500/40 bg-[#090B10]'
                    : 'border-[#1E2433] bg-[#090B10]'
              }`}
            >
              <div
                className={`flex items-center justify-between text-xs font-semibold ${
                  isSettled
                    ? 'text-emerald-400'
                    : isRefunded
                      ? 'text-amber-400'
                      : 'text-sky-400'
                }`}
              >
                <span>02. TapeOut Silicon Check</span>
                <Cpu className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                {isSettled
                  ? `Circuit #${escrow.circuitId.toString()} returned active signal ${escrow.circuitOutput}.`
                  : isRefunded
                    ? 'Deadline elapsed before Proof-of-Delivery submission.'
                    : `Awaiting Proof-of-Delivery (${formatCountdown(escrow.deadline, nowUnix)}).`}
              </p>
            </div>

            <div
              className={`rounded-lg border p-4 ${
                isSettled
                  ? 'border-emerald-500/40 bg-[#090B10]'
                  : isRefunded
                    ? 'border-amber-500/40 bg-[#090B10]'
                    : 'border-[#1E2433] bg-[#090B10]'
              }`}
            >
              <div
                className={`flex items-center justify-between text-xs font-semibold ${
                  isSettled
                    ? 'text-emerald-400'
                    : isRefunded
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                <span>03. {isRefunded ? 'Vault Reclaimed' : 'TapeSend Settlement'}</span>
                {isRefunded ? <Undo2 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                {isSettled
                  ? `${formatSUSD(workerPayout)} sUSD distributed to worker; ${formatSUSD(feeAmount)} sUSD fee.`
                  : isRefunded
                    ? `${formatSUSD(escrow.amount)} sUSD returned to client.`
                    : `Will release ${formatSUSD(workerPayout)} sUSD atomically on verification.`}
              </p>
            </div>
          </div>
        </div>

        {/* Cryptographic & Participant Details */}
        <div className="grid grid-cols-1 gap-4 border-t border-[#1E2433] pt-6 sm:grid-cols-2 text-xs">
          <div>
            <div className="text-slate-400">Client Address</div>
            <a
              href={explorerAddressUrl(escrow.client)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 font-mono text-slate-200 hover:text-sky-400 break-all"
            >
              <span>{escrow.client}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div>
            <div className="text-slate-400">Worker / Agent Address</div>
            <a
              href={explorerAddressUrl(escrow.worker)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 font-mono text-slate-200 hover:text-sky-400 break-all"
            >
              <span>{escrow.worker}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div className="sm:col-span-2">
            <div className="text-slate-400">Specification Commitment (specHash)</div>
            <div className="mt-1 rounded-md border border-[#1E2433] bg-[#090B10] px-3 py-2 font-mono text-slate-200 break-all">
              {escrow.specHash}
            </div>
          </div>

          {isSettled && (
            <div className="sm:col-span-2">
              <div className="text-slate-400">Verified Delivery Proof (deliveryHash)</div>
              <div className="mt-1 rounded-md border border-emerald-500/30 bg-[#090B10] px-3 py-2 font-mono text-emerald-300 break-all">
                {escrow.deliveryHash}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        {isFunded && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#1E2433] pt-6">
            <button
              type="button"
              disabled={!isExpired || !isClient || isRefunding}
              onClick={handleRefund}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E2433] bg-[#090B10] px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="h-4 w-4" />
              <span>{isRefunding ? 'Reclaiming...' : 'Reclaim Expired Vault'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettleModal(escrow)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Evaluate Circuit & Release Funds</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
