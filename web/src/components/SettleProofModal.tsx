import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, ShieldCheck, ShieldX, Upload, X } from 'lucide-react';
import type { Address } from 'viem';
import {
  MODULE_INFO,
  SOLV_ESCROW_ABI,
  SOLV_ESCROW_ADDRESS,
  TAPEOUT_PROCESSOR_ABI,
  TAPEOUT_PROCESSOR_ADDRESS,
  XLAYER_CHAIN_ID,
  createAppWalletClient,
  getEthereumProvider,
  publicClient,
  type EscrowOrder,
} from '../config/contracts';
import {
  DEFAULT_CIRCUIT_BITS,
  bitsToCircuitHex,
  computeDeliveryHash,
  deriveBitsFromHexOrText,
  formatSUSD,
  isOutputSignalPass,
  sha256FileHex,
} from '../utils/crypto';
import type { TxNotification } from './CreateEscrowPanel';

interface SettleProofModalProps {
  escrow: EscrowOrder | null;
  account: string | null;
  chainId: number | null;
  feeBps: bigint;
  onClose: () => void;
  onConnect: () => void;
  onSwitchNetwork: () => void;
  onNotify: (note: Omit<TxNotification, 'id'>) => void;
  onSettled: () => void;
}

export const SettleProofModal: React.FC<SettleProofModalProps> = ({
  escrow,
  account,
  chainId,
  feeBps,
  onClose,
  onConnect,
  onSwitchNetwork,
  onNotify,
  onSettled,
}) => {
  const [proofInput, setProofInput] = useState<string>('');
  const [bits, setBits] = useState<boolean[]>(DEFAULT_CIRCUIT_BITS);
  const [preFlightOutput, setPreFlightOutput] = useState<string>('0x02');
  const [isCheckingEval, setIsCheckingEval] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [fileLabel, setFileLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!escrow) return;
    setBits([...DEFAULT_CIRCUIT_BITS]);
    setFileLabel(null);
    if (escrow.moduleType === 0) {
      setProofInput('verified-commit:8f9c21d4a7e3b019');
    } else if (escrow.moduleType === 1) {
      setProofInput('solv-decryption-key-k-9418a7f2');
    } else {
      setProofInput('{"signal":"verified","confidence":0.994,"latencyMs":84}');
    }
  }, [escrow]);

  const circuitHex = bitsToCircuitHex(bits);

  const runPreFlight = useCallback(async () => {
    if (!escrow) return;
    setIsCheckingEval(true);
    try {
      const result = await publicClient.readContract({
        address: TAPEOUT_PROCESSOR_ADDRESS,
        abi: TAPEOUT_PROCESSOR_ABI,
        functionName: 'eval',
        args: [escrow.circuitId, circuitHex],
      });
      setPreFlightOutput(result);
    } catch {
      setPreFlightOutput('0x00');
    } finally {
      setIsCheckingEval(false);
    }
  }, [escrow, circuitHex]);

  useEffect(() => {
    runPreFlight();
  }, [runPreFlight]);

  useEffect(() => {
    if (!escrow) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [escrow, onClose]);

  if (!escrow) return null;

  const mod = MODULE_INFO[escrow.moduleType] ?? MODULE_INFO[0];
  const deliveryHash = computeDeliveryHash(proofInput || 'solv-delivery');
  const isPass = isOutputSignalPass(preFlightOutput);
  const feeAmount = (escrow.amount * feeBps) / 10000n;
  const workerNet = escrow.amount - feeAmount;
  const isWrongChain = Boolean(account && chainId !== null && chainId !== XLAYER_CHAIN_ID);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const digest = await sha256FileHex(file);
      setProofInput(digest);
      setFileLabel(file.name);
    } catch {
      onNotify({
        type: 'error',
        title: 'File Hashing Failed',
        message: 'Unable to hash selected deliverable file.',
      });
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      onConnect();
      return;
    }
    if (isWrongChain) {
      onSwitchNetwork();
      return;
    }
    const provider = getEthereumProvider();
    if (!provider) return;

    setIsSubmitting(true);
    try {
      const walletClient = createAppWalletClient(provider);
      const txHash = await walletClient.writeContract({
        account: account as Address,
        address: SOLV_ESCROW_ADDRESS,
        abi: SOLV_ESCROW_ABI,
        functionName: 'submitProofAndSettle',
        args: [BigInt(escrow.id), deliveryHash, circuitHex],
      });
      onNotify({
        type: 'info',
        title: `Evaluating Vault #${escrow.id}`,
        message: 'Verifying Proof-of-Delivery through TapeOut silicon on X Layer...',
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      onNotify({
        type: 'success',
        title: `Vault #${escrow.id} Silicon Verified`,
        message: `${formatSUSD(workerNet)} sUSD released atomically to worker via TapeSend.`,
        txHash,
      });
      onSettled();
      onClose();
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Proof Settlement Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Settlement reverted on-chain.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#1E2433] bg-[#0F131C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#1E2433] pb-4">
          <div>
            <div className="text-xs font-mono text-emerald-400">
              Vault #{escrow.id} · {mod.shortName} · Circuit #{escrow.circuitId.toString()}
            </div>
            <h3 id="settle-modal-title" className="mt-1 font-display text-xl font-semibold text-slate-100">
              Evaluate Circuit & Release Funds
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settlement dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#141925] hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSettle} className="mt-5 space-y-5">
          <div>
            <label htmlFor="proof-deliverable" className="block text-xs font-medium text-slate-300 mb-1.5">
              {mod.proofLabel}
            </label>
            <textarea
              id="proof-deliverable"
              rows={2}
              required
              value={proofInput}
              onChange={(e) => setProofInput(e.target.value)}
              placeholder={mod.proofPlaceholder}
              className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2433] bg-[#141925] px-2.5 py-1 text-xs text-slate-300 hover:border-sky-500/40 hover:text-sky-300 transition-colors cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>Hash Deliverable File (SHA-256)</span>
                <input type="file" onChange={handleFileUpload} className="sr-only" />
              </label>
              {fileLabel && <span className="text-xs text-emerald-400">{fileLabel}</span>}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400 mb-1">Computed deliveryHash (bytes32)</div>
            <div className="truncate rounded-md border border-[#1E2433] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-300">
              {deliveryHash}
            </div>
          </div>

          {/* 9-bit Circuit Input Preview & Pre-Flight Check */}
          <div className="border-t border-[#1E2433] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Cpu className="h-3.5 w-3.5 text-sky-400" />
                <span>TapeOut Circuit Input Vector (9 bytes)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBits([...DEFAULT_CIRCUIT_BITS])}
                  className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  All High (0x01)
                </button>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => setBits(deriveBitsFromHexOrText(deliveryHash))}
                  className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Derive from Proof
                </button>
              </div>
            </div>

            <div className="grid grid-cols-9 gap-1.5">
              {bits.map((active, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setBits((prev) => prev.map((v, idx) => (idx === i ? !v : v)))}
                  className={`rounded border py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#1E2433] bg-[#090B10] text-slate-500'
                  }`}
                >
                  {active ? '1' : '0'}
                </button>
              ))}
            </div>

            <div
              className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs ${
                isPass
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                {isPass ? <ShieldCheck className="h-4 w-4" /> : <ShieldX className="h-4 w-4" />}
                <span>
                  {isCheckingEval
                    ? 'Running pre-flight TapeOut RPC check...'
                    : isPass
                      ? 'Pre-Flight Check Passed — Ready for Atomic Settlement'
                      : 'Pre-Flight Check Rejected — Set all pins High (0x01) to pass Circuit #11'}
                </span>
              </span>
              <span className="font-mono font-semibold">{preFlightOutput}</span>
            </div>
          </div>

          {/* Payout summary */}
          <div className="flex items-center justify-between border-t border-[#1E2433] pt-4 text-xs">
            <span className="text-slate-400">Atomic Payout to Worker (99.25%)</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-emerald-400">
              {formatSUSD(workerNet)} sUSD
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1E2433] bg-[#141925] px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            {!account ? (
              <button
                type="button"
                onClick={onConnect}
                className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
              >
                Connect Wallet
              </button>
            ) : isWrongChain ? (
              <button
                type="button"
                onClick={onSwitchNetwork}
                className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Switch to X Layer
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting || !isPass}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isSubmitting ? 'Evaluating On-Chain...' : 'Evaluate Circuit & Release Funds'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
