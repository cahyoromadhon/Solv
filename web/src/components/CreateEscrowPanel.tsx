import React, { useCallback, useEffect, useState } from 'react';
import { Bot, CheckCircle2, Code2, FileLock2, Lock, Upload, UserCheck } from 'lucide-react';
import { isAddress, type Address } from 'viem';
import {
  ACTIVE_CIRCUIT_ID,
  DEMO_USD_ABI,
  DEMO_USD_ADDRESS,
  DEMO_WORKER_ADDRESS,
  MODULE_INFO,
  SOLV_ESCROW_ABI,
  SOLV_ESCROW_ADDRESS,
  XLAYER_CHAIN_ID,
  createAppWalletClient,
  getEthereumProvider,
  publicClient,
} from '../config/contracts';
import { computeSpecHash, formatSUSD, parseSUSD, sha256FileHex } from '../utils/crypto';

export interface TxNotification {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
  txHash?: string;
}

interface CreateEscrowPanelProps {
  account: string | null;
  chainId: number | null;
  feeBps: bigint;
  susdBalance: bigint;
  onConnect: () => void;
  onSwitchNetwork: () => void;
  onNotify: (note: Omit<TxNotification, 'id'>) => void;
  onSuccessRefresh: () => void;
}

const DEADLINE_OPTIONS = [
  { label: '1 Hour', seconds: 3600 },
  { label: '24 Hours', seconds: 86400 },
  { label: '3 Days', seconds: 259200 },
  { label: '7 Days', seconds: 604800 },
] as const;

export const CreateEscrowPanel: React.FC<CreateEscrowPanelProps> = ({
  account,
  chainId,
  feeBps,
  susdBalance,
  onConnect,
  onSwitchNetwork,
  onNotify,
  onSuccessRefresh,
}) => {
  const [moduleType, setModuleType] = useState<0 | 1 | 2>(0);
  const [primarySpec, setPrimarySpec] = useState<string>('https://github.com/solv-protocol/core/pull/18');
  const [secondarySpec, setSecondarySpec] = useState<string>('commit:8f9c21d4a7e3b019 · forge test pass');
  const [workerAddress, setWorkerAddress] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('100');
  const [deadlineSeconds, setDeadlineSeconds] = useState<number>(86400);
  const [circuitIdInput, setCircuitIdInput] = useState<string>(ACTIVE_CIRCUIT_ID.toString());

  const [allowance, setAllowance] = useState<bigint>(0n);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [hashedFileName, setHashedFileName] = useState<string | null>(null);

  const activeModule = MODULE_INFO[moduleType];
  const parsedAmount = parseSUSD(amountInput);
  const feeAmount = (parsedAmount * feeBps) / 10000n;
  const workerPayout = parsedAmount > feeAmount ? parsedAmount - feeAmount : 0n;
  const specHash = computeSpecHash(moduleType, primarySpec, secondarySpec);

  const validWorker = isAddress(workerAddress);
  const isSelfWorker =
    Boolean(account && validWorker && workerAddress.toLowerCase() === account.toLowerCase());
  const hasInsufficientBalance = Boolean(account && parsedAmount > susdBalance);
  const needsApproval = Boolean(account && parsedAmount > 0n && allowance < parsedAmount);
  const isWrongChain = Boolean(account && chainId !== null && chainId !== XLAYER_CHAIN_ID);

  const fetchAllowance = useCallback(async () => {
    if (!account) {
      setAllowance(0n);
      return;
    }
    try {
      const value = await publicClient.readContract({
        address: DEMO_USD_ADDRESS,
        abi: DEMO_USD_ABI,
        functionName: 'allowance',
        args: [account as Address, SOLV_ESCROW_ADDRESS],
      });
      setAllowance(value);
    } catch {
      setAllowance(0n);
    }
  }, [account]);

  useEffect(() => {
    fetchAllowance();
  }, [fetchAllowance, susdBalance]);

  const handleModuleSwitch = (nextType: 0 | 1 | 2) => {
    setModuleType(nextType);
    setHashedFileName(null);
    if (nextType === 0) {
      setPrimarySpec('https://github.com/solv-protocol/core/pull/18');
      setSecondarySpec('commit:8f9c21d4a7e3b019 · forge test pass');
    } else if (nextType === 1) {
      setPrimarySpec('0x7a4e8c91d2b53f6e01a49c287d4b3a91e8c6f023d5a7b9c1e3f2a4b6d8c0e1f2');
      setSecondarySpec('https://deweb.xlayer.tech/preview/design-kit-42');
    } else {
      setPrimarySpec('{"type":"object","required":["signal","confidence","proof"]}');
      setSecondarySpec('https://agent.xlayer.node/v1/verify (< 200ms)');
    }
  };

  const handleFileDigest = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const digest = await sha256FileHex(file);
      setPrimarySpec(digest);
      setHashedFileName(file.name);
    } catch {
      onNotify({
        type: 'error',
        title: 'File Hashing Failed',
        message: 'Could not compute SHA-256 digest for the selected file.',
      });
    }
  };

  const handleApprove = async () => {
    const provider = getEthereumProvider();
    if (!provider || !account) return;
    if (parsedAmount <= 0n) return;

    setIsApproving(true);
    try {
      const walletClient = createAppWalletClient(provider);
      const txHash = await walletClient.writeContract({
        account: account as Address,
        address: DEMO_USD_ADDRESS,
        abi: DEMO_USD_ABI,
        functionName: 'approve',
        args: [SOLV_ESCROW_ADDRESS, parsedAmount],
      });
      onNotify({
        type: 'info',
        title: 'Approval Submitted',
        message: `Approving ${formatSUSD(parsedAmount)} sUSD for Solv Vault...`,
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      await fetchAllowance();
      onNotify({
        type: 'success',
        title: 'sUSD Approved',
        message: `Allowance confirmed. You can now arm the execution vault.`,
        txHash,
      });
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Approval Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Transaction rejected or failed.',
      });
    } finally {
      setIsApproving(false);
    }
  };

  const handleCreateEscrow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      onConnect();
      return;
    }
    if (isWrongChain) {
      onSwitchNetwork();
      return;
    }
    if (needsApproval) {
      await handleApprove();
      return;
    }
    if (!validWorker || isSelfWorker || parsedAmount <= 0n) return;

    const provider = getEthereumProvider();
    if (!provider) return;

    const parsedCircuitId = BigInt(Math.max(1, parseInt(circuitIdInput, 10) || 11));
    const deadlineUnix = BigInt(Math.floor(Date.now() / 1000) + deadlineSeconds);

    setIsCreating(true);
    try {
      const walletClient = createAppWalletClient(provider);
      const txHash = await walletClient.writeContract({
        account: account as Address,
        address: SOLV_ESCROW_ADDRESS,
        abi: SOLV_ESCROW_ABI,
        functionName: 'createEscrow',
        args: [
          workerAddress as Address,
          DEMO_USD_ADDRESS,
          parsedAmount,
          deadlineUnix,
          moduleType,
          specHash,
          parsedCircuitId,
        ],
      });
      onNotify({
        type: 'info',
        title: 'Execution Vault Pending',
        message: `Locking ${formatSUSD(parsedAmount)} sUSD into Solv Vault on X Layer Mainnet...`,
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      onNotify({
        type: 'success',
        title: 'Execution Vault Armed',
        message: `${formatSUSD(parsedAmount)} sUSD gated under ${activeModule.shortName}.`,
        txHash,
      });
      await fetchAllowance();
      onSuccessRefresh();
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Open Vault Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Contract call reverted.',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const moduleIcons = [Code2, FileLock2, Bot];

  return (
    <section id="create-escrow" className="scroll-mt-24">
      <div className="mb-6">
        <p className="text-xs font-medium tracking-wide text-emerald-400">
          02. Hardware-Gated Vault Initialization
        </p>
        <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
          Open Execution Vault
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
          Select an execution gate, hash deliverable specifications locally via{' '}
          <code className="text-slate-200">keccak256</code>, and lock sUSD into a TapeOut-gated vault on X Layer Mainnet.
        </p>
      </div>

      <form
        onSubmit={handleCreateEscrow}
        className="rounded-xl border border-[#1E2433] bg-[#0F131C] p-6 space-y-6"
      >
        {/* 3 Vertical Module Tabs */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 bg-[#090B10] p-1.5 rounded-lg border border-[#1E2433]">
          {MODULE_INFO.map((mod, idx) => {
            const Icon = moduleIcons[idx];
            const isActive = moduleType === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleModuleSwitch(mod.id as 0 | 1 | 2)}
                className={`flex items-center justify-center gap-2 rounded-md px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#141925] text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{mod.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2433] pb-4 text-xs text-slate-400">
          <span>{activeModule.description}</span>
          <span className="font-mono text-slate-300">{activeModule.contractModule}</span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 columns: Specification & Worker inputs */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <label htmlFor="primary-spec" className="block text-xs font-medium text-slate-300 mb-1.5">
                {activeModule.primaryLabel}
              </label>
              <input
                id="primary-spec"
                type="text"
                required
                value={primarySpec}
                onChange={(e) => setPrimarySpec(e.target.value)}
                placeholder={activeModule.primaryPlaceholder}
                className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
              {moduleType === 1 && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2433] bg-[#141925] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/40 hover:text-sky-300 transition-colors cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Hash Local Asset (Browser SHA-256)</span>
                    <input type="file" onChange={handleFileDigest} className="sr-only" />
                  </label>
                  {hashedFileName && (
                    <span className="text-xs text-emerald-400">Hashed: {hashedFileName}</span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="secondary-spec" className="block text-xs font-medium text-slate-300 mb-1.5">
                {activeModule.secondaryLabel}
              </label>
              <input
                id="secondary-spec"
                type="text"
                required
                value={secondarySpec}
                onChange={(e) => setSecondarySpec(e.target.value)}
                placeholder={activeModule.secondaryPlaceholder}
                className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="worker-address" className="text-xs font-medium text-slate-300">
                  Worker / AI Agent Address
                </label>
                <button
                  type="button"
                  onClick={() => setWorkerAddress(DEMO_WORKER_ADDRESS)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Use Demo Worker</span>
                </button>
              </div>
              <input
                id="worker-address"
                type="text"
                required
                value={workerAddress}
                onChange={(e) => setWorkerAddress(e.target.value.trim())}
                placeholder="0x... (must differ from connected client address)"
                className={`w-full rounded-lg border bg-[#090B10] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none ${
                  isSelfWorker || (workerAddress && !validWorker)
                    ? 'border-rose-500/70 focus:border-rose-500'
                    : 'border-[#1E2433] focus:border-emerald-500'
                }`}
              />
              {workerAddress && !validWorker && (
                <p className="mt-1.5 text-xs text-rose-400">
                  Enter a valid 42-character EVM address.
                </p>
              )}
              {isSelfWorker && (
                <p className="mt-1.5 text-xs text-rose-400">
                  Worker address cannot match your connected client address. Click &ldquo;Use Demo Worker&rdquo; for single-wallet testing.
                </p>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-1">Computed On-Chain Spec Commitment (specHash)</div>
              <div className="truncate rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2 font-mono text-xs text-slate-300">
                {specHash}
              </div>
            </div>
          </div>

          {/* Right 5 columns: Funding, Deadline, Fee Breakdown, Execution */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-5 border-t border-[#1E2433] pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <div className="space-y-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="escrow-amount" className="text-xs font-medium text-slate-300">
                    Vault Bounty (sUSD)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {['25', '100', '250', '500'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInput(preset)}
                        className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${
                          amountInput === preset
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-[#141925] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="escrow-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2.5 font-mono text-base font-semibold tabular-nums text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                {hasInsufficientBalance && (
                  <p className="mt-1.5 text-xs text-amber-400">
                    Exceeds your current balance ({formatSUSD(susdBalance)} sUSD). Use the faucet above to mint 1,000 test sUSD.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="deadline-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Expiry Deadline
                  </label>
                  <select
                    id="deadline-select"
                    value={deadlineSeconds}
                    onChange={(e) => setDeadlineSeconds(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {DEADLINE_OPTIONS.map((opt) => (
                      <option key={opt.seconds} value={opt.seconds}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="circuit-id" className="block text-xs font-medium text-slate-300 mb-1.5">
                    TapeOut Circuit ID
                  </label>
                  <input
                    id="circuit-id"
                    type="number"
                    min="1"
                    value={circuitIdInput}
                    onChange={(e) => setCircuitIdInput(e.target.value)}
                    className="w-full rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* TapeSend Atomic Fee Breakdown */}
              <div className="space-y-2 border-t border-[#1E2433] pt-4 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Worker Net Payout (99.25%)</span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-400">
                    {formatSUSD(workerPayout)} sUSD
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Protocol Treasury Fee ({(Number(feeBps) / 100).toFixed(2)}%)</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {formatSUSD(feeAmount)} sUSD
                  </span>
                </div>
                {account && (
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Approved sUSD Allowance</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {formatSUSD(allowance)} sUSD
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2">
              {!account ? (
                <button
                  type="button"
                  onClick={onConnect}
                  className="w-full rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  Connect Wallet to Lock Funds
                </button>
              ) : isWrongChain ? (
                <button
                  type="button"
                  onClick={onSwitchNetwork}
                  className="w-full rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Switch to X Layer Mainnet (196)
                </button>
              ) : needsApproval ? (
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isApproving || parsedAmount <= 0n || hasInsufficientBalance}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isApproving ? 'Approving sUSD...' : `Step 1: Approve ${formatSUSD(parsedAmount)} sUSD`}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={
                    isCreating ||
                    !validWorker ||
                    isSelfWorker ||
                    parsedAmount <= 0n ||
                    hasInsufficientBalance
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  <span>{isCreating ? 'Arming Vault...' : `Lock ${formatSUSD(parsedAmount)} sUSD in Vault`}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </section>
  );
};
