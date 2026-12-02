import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Cpu,
  ExternalLink,
  Layers,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { type Address } from 'viem';
import {
  ACTIVE_CIRCUIT_ID,
  DEMO_USD_ABI,
  DEMO_USD_ADDRESS,
  SOLV_ESCROW_ABI,
  SOLV_ESCROW_ADDRESS,
  TAPEOUT_PROCESSOR_ABI,
  TAPEOUT_PROCESSOR_ADDRESS,
  XLAYER_CHAIN_ID,
  XLAYER_EXPLORER_URL,
  XLAYER_RPC_URL,
  createAppWalletClient,
  explorerAddressUrl,
  explorerTxUrl,
  getEthereumProvider,
  publicClient,
  type EscrowOrder,
  type EscrowStatusCode,
} from './config/contracts';
import {
  DEFAULT_CIRCUIT_BITS,
  bitsToCircuitHex,
  formatOKB,
  formatSUSD,
  isOutputSignalPass,
  truncateAddress,
} from './utils/crypto';
import { Navbar } from './components/Navbar';
import { TapeOutVisualizer } from './components/TapeOutVisualizer';
import { CreateEscrowPanel, type TxNotification } from './components/CreateEscrowPanel';
import { EscrowBoard } from './components/EscrowBoard';
import { SettleProofModal } from './components/SettleProofModal';
import { InvoiceView } from './components/InvoiceView';

function parseInvoiceHash(): number | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.hash.match(/^#\/invoice\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

export default function App() {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [okbBalance, setOkbBalance] = useState<bigint>(0n);
  const [susdBalance, setSusdBalance] = useState<bigint>(0n);
  const [isMinting, setIsMinting] = useState<boolean>(false);

  const [escrows, setEscrows] = useState<EscrowOrder[]>([]);
  const [isLoadingEscrows, setIsLoadingEscrows] = useState<boolean>(true);
  const [escrowsError, setEscrowsError] = useState<string | null>(null);
  const [feeBps, setFeeBps] = useState<bigint>(75n);
  const [heartbeatOutput, setHeartbeatOutput] = useState<string>('0x02');
  const [heartbeatOnline, setHeartbeatOnline] = useState<boolean>(true);

  const [activeInvoiceId, setActiveInvoiceId] = useState<number | null>(parseInvoiceHash);
  const [settleTarget, setSettleTarget] = useState<EscrowOrder | null>(null);
  const [notifications, setNotifications] = useState<TxNotification[]>([]);
  const [nowUnix, setNowUnix] = useState<number>(() => Math.floor(Date.now() / 1000));

  const pushNotification = useCallback((note: Omit<TxNotification, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setNotifications((prev) => [{ ...note, id }, ...prev].slice(0, 4));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Live 15s clock tick for deadline countdowns
  useEffect(() => {
    const timer = setInterval(() => {
      setNowUnix(Math.floor(Date.now() / 1000));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Hash routing for shareable DeWEB invoices (#/invoice/:id)
  useEffect(() => {
    const onHashChange = () => {
      setActiveInvoiceId(parseInvoiceHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openInvoice = useCallback((id: number) => {
    window.location.hash = `#/invoice/${id}`;
    setActiveInvoiceId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeInvoice = useCallback(() => {
    window.location.hash = '#/';
    setActiveInvoiceId(null);
  }, []);

  const navigateToSection = useCallback(
    (sectionId: string) => {
      if (activeInvoiceId !== null) {
        window.location.hash = '#/';
        setActiveInvoiceId(null);
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [activeInvoiceId]
  );

  // Fetch wallet balances
  const fetchBalances = useCallback(async (userAddr: string | null) => {
    if (!userAddr) {
      setOkbBalance(0n);
      setSusdBalance(0n);
      return;
    }
    try {
      const [nativeBal, tokenBal] = await Promise.all([
        publicClient.getBalance({ address: userAddr as Address }),
        publicClient.readContract({
          address: DEMO_USD_ADDRESS,
          abi: DEMO_USD_ABI,
          functionName: 'balanceOf',
          args: [userAddr as Address],
        }),
      ]);
      setOkbBalance(nativeBal);
      setSusdBalance(tokenBal);
    } catch {
      // Keep previous balances on transient RPC hiccup
    }
  }, []);

  // Fetch all on-chain protocol state & escrows directly via X Layer Mainnet RPC
  const fetchChainData = useCallback(async () => {
    setIsLoadingEscrows(true);
    setEscrowsError(null);
    try {
      const [nextId, onChainFeeBps, evalOut] = await Promise.all([
        publicClient.readContract({
          address: SOLV_ESCROW_ADDRESS,
          abi: SOLV_ESCROW_ABI,
          functionName: 'nextEscrowId',
        }),
        publicClient.readContract({
          address: SOLV_ESCROW_ADDRESS,
          abi: SOLV_ESCROW_ABI,
          functionName: 'feeBps',
        }),
        publicClient.readContract({
          address: TAPEOUT_PROCESSOR_ADDRESS,
          abi: TAPEOUT_PROCESSOR_ABI,
          functionName: 'eval',
          args: [ACTIVE_CIRCUIT_ID, bitsToCircuitHex(DEFAULT_CIRCUIT_BITS)],
        }),
      ]);

      setFeeBps(onChainFeeBps);
      setHeartbeatOutput(evalOut);
      setHeartbeatOnline(isOutputSignalPass(evalOut));

      const totalCount = Number(nextId);
      if (totalCount <= 1) {
        setEscrows([]);
      } else {
        const ids: number[] = [];
        for (let i = totalCount - 1; i >= 1; i--) {
          ids.push(i);
        }

        const results = await Promise.all(
          ids.map(async (id): Promise<EscrowOrder | null> => {
            try {
              const row = await publicClient.readContract({
                address: SOLV_ESCROW_ADDRESS,
                abi: SOLV_ESCROW_ABI,
                functionName: 'escrows',
                args: [BigInt(id)],
              });
              const status = Number(row[6]) as EscrowStatusCode;
              if (status === 0) return null;
              return {
                id,
                client: row[0],
                worker: row[1],
                token: row[2],
                amount: row[3],
                deadline: Number(row[4]),
                moduleType: (Number(row[5]) % 3) as 0 | 1 | 2,
                status,
                specHash: row[7],
                circuitId: row[8],
                deliveryHash: row[9],
                circuitOutput: row[10],
              };
            } catch {
              return null;
            }
          })
        );

        setEscrows(results.filter((item): item is EscrowOrder => item !== null));
      }
    } catch (err) {
      setEscrowsError(
        err instanceof Error
          ? `Unable to reach X Layer RPC (${err.message.split('\n')[0]})`
          : 'Unable to reach X Layer RPC'
      );
      setHeartbeatOnline(false);
    } finally {
      setIsLoadingEscrows(false);
    }
  }, []);

  useEffect(() => {
    fetchChainData();
  }, [fetchChainData]);

  // Check existing injected wallet session & subscribe to account/chain events
  useEffect(() => {
    const provider = getEthereumProvider();
    if (!provider) return;

    const syncWallet = async () => {
      if (localStorage.getItem('solv_wallet_disconnected') === '1') {
        return;
      }
      try {
        const [accounts, rawChain] = await Promise.all([
          provider.request({ method: 'eth_accounts' }) as Promise<string[]>,
          provider.request({ method: 'eth_chainId' }) as Promise<string>,
        ]);
        const addr = accounts?.[0] ?? null;
        setAccount(addr);
        setChainId(rawChain ? parseInt(rawChain, 16) : null);
        if (addr) fetchBalances(addr);
      } catch {
        // Ignore silent probe errors
      }
    };
    syncWallet();

    const handleAccountsChanged = (accs: unknown) => {
      const list = Array.isArray(accs) ? (accs as string[]) : [];
      const next = list[0] ?? null;
      if (next) {
        localStorage.removeItem('solv_wallet_disconnected');
      }
      setAccount(next);
      fetchBalances(next);
    };

    const handleChainChanged = (raw: unknown) => {
      if (typeof raw === 'string') {
        setChainId(parseInt(raw, 16));
      }
    };

    provider.on?.('accountsChanged', handleAccountsChanged);
    provider.on?.('chainChanged', handleChainChanged);
    return () => {
      provider.removeListener?.('accountsChanged', handleAccountsChanged);
      provider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [fetchBalances]);

  const handleSwitchToXLayer = useCallback(async () => {
    const provider = getEthereumProvider();
    if (!provider) {
      pushNotification({
        type: 'error',
        title: 'No Wallet Detected',
        message: 'Install OKX Wallet or MetaMask to transact on X Layer Mainnet.',
      });
      return;
    }

    const hexChainId = `0x${XLAYER_CHAIN_ID.toString(16)}`;
    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: hexChainId }],
      });
      setChainId(XLAYER_CHAIN_ID);
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        try {
          await provider.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: hexChainId,
                chainName: 'X Layer Mainnet',
                nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
                rpcUrls: [XLAYER_RPC_URL],
                blockExplorerUrls: [XLAYER_EXPLORER_URL],
              },
            ],
          });
          setChainId(XLAYER_CHAIN_ID);
        } catch (addErr) {
          pushNotification({
            type: 'error',
            title: 'Network Switch Cancelled',
            message: addErr instanceof Error ? addErr.message : 'Could not add X Layer Mainnet.',
          });
        }
      } else {
        pushNotification({
          type: 'error',
          title: 'Network Switch Failed',
          message: err instanceof Error ? err.message : 'Please switch to X Layer (196) in your wallet.',
        });
      }
    }
  }, [pushNotification]);

  const handleConnectWallet = useCallback(async () => {
    const provider = getEthereumProvider();
    if (!provider) {
      pushNotification({
        type: 'error',
        title: 'Wallet Extension Required',
        message: 'Open in a browser with OKX Wallet or MetaMask to connect and sign transactions.',
      });
      return;
    }
    setIsConnecting(true);
    try {
      localStorage.removeItem('solv_wallet_disconnected');
      const accounts = (await provider.request({
        method: 'eth_requestAccounts',
      })) as string[];
      const addr = accounts?.[0] ?? null;
      setAccount(addr);
      const rawChain = (await provider.request({ method: 'eth_chainId' })) as string;
      const numericChain = rawChain ? parseInt(rawChain, 16) : null;
      setChainId(numericChain);

      if (numericChain !== XLAYER_CHAIN_ID) {
        await handleSwitchToXLayer();
      }
      if (addr) {
        await fetchBalances(addr);
      }
    } catch (err) {
      pushNotification({
        type: 'error',
        title: 'Connection Cancelled',
        message: err instanceof Error ? err.message : 'Wallet connection was rejected.',
      });
    } finally {
      setIsConnecting(false);
    }
  }, [fetchBalances, handleSwitchToXLayer, pushNotification]);

  const handleDisconnectWallet = useCallback(async () => {
    localStorage.setItem('solv_wallet_disconnected', '1');
    setAccount(null);
    setChainId(null);
    setOkbBalance(0n);
    setSusdBalance(0n);

    const provider = getEthereumProvider();
    if (provider) {
      try {
        await provider.request({
          method: 'wallet_revokePermissions',
          params: [{ eth_accounts: {} }],
        });
      } catch {
        // Some wallets do not implement wallet_revokePermissions; local state is already cleared.
      }
    }

    pushNotification({
      type: 'info',
      title: 'Wallet Disconnected',
      message: 'Exited connected wallet session. Returned to read-only mode.',
    });
  }, [pushNotification]);

  const handleMintDemoUSD = async () => {
    if (!account) {
      await handleConnectWallet();
      return;
    }
    if (chainId !== XLAYER_CHAIN_ID) {
      await handleSwitchToXLayer();
      return;
    }
    const provider = getEthereumProvider();
    if (!provider) return;

    setIsMinting(true);
    try {
      const walletClient = createAppWalletClient(provider);
      const txHash = await walletClient.writeContract({
        account: account as Address,
        address: DEMO_USD_ADDRESS,
        abi: DEMO_USD_ABI,
        functionName: 'mint',
        args: [account as Address, 1000_000000n],
      });
      pushNotification({
        type: 'info',
        title: 'Minting 1,000 Test sUSD',
        message: 'Waiting for X Layer confirmation...',
        txHash,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      await fetchBalances(account);
      pushNotification({
        type: 'success',
        title: '1,000 sUSD Minted',
        message: 'DemoUSD tokens credited to your wallet for vault testing.',
        txHash,
      });
    } catch (err) {
      pushNotification({
        type: 'error',
        title: 'Faucet Mint Failed',
        message: err instanceof Error ? err.message.split('\n')[0] : 'Mint transaction failed.',
      });
    } finally {
      setIsMinting(false);
    }
  };

  const refreshAll = useCallback(() => {
    fetchChainData();
    if (account) fetchBalances(account);
  }, [account, fetchBalances, fetchChainData]);

  const stats = useMemo(() => {
    let totalLocked = 0n;
    let settledCount = 0;
    let fundedCount = 0;
    for (const e of escrows) {
      if (e.status === 1) {
        fundedCount++;
        totalLocked += e.amount;
      } else if (e.status === 2) {
        settledCount++;
      }
    }
    return {
      totalOrders: escrows.length,
      fundedCount,
      settledCount,
      totalLocked,
    };
  }, [escrows]);

  const activeInvoiceEscrow = useMemo(() => {
    if (activeInvoiceId === null) return undefined;
    return escrows.find((e) => e.id === activeInvoiceId);
  }, [activeInvoiceId, escrows]);

  const isWrongChain = Boolean(account && chainId !== null && chainId !== XLAYER_CHAIN_ID);

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 silicon-grid-bg flex flex-col">
      <Navbar
        account={account}
        chainId={chainId}
        isConnecting={isConnecting}
        onConnect={handleConnectWallet}
        onDisconnect={handleDisconnectWallet}
        onSwitchNetwork={handleSwitchToXLayer}
        onNavigateSection={navigateToSection}
      />

      {/* Transaction Toast Stack */}
      {notifications.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
        >
          {notifications.map((note) => (
            <div
              key={note.id}
              className={`rounded-xl border bg-[#0F131C]/95 p-4 shadow-xl backdrop-blur-md ${
                note.type === 'success'
                  ? 'border-emerald-500/50'
                  : note.type === 'error'
                    ? 'border-rose-500/50'
                    : 'border-sky-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold ${
                      note.type === 'success'
                        ? 'text-emerald-400'
                        : note.type === 'error'
                          ? 'text-rose-400'
                          : 'text-sky-400'
                    }`}
                  >
                    {note.title}
                  </div>
                  <p className="mt-1 text-xs text-slate-300 break-words">{note.message}</p>
                  {note.txHash && (
                    <a
                      href={explorerTxUrl(note.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-sky-400 hover:underline"
                    >
                      <span>View on OKLink</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotification(note.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-10 space-y-16">
        {activeInvoiceId !== null ? (
          <InvoiceView
            escrow={activeInvoiceEscrow}
            escrowId={activeInvoiceId}
            isLoading={isLoadingEscrows}
            account={account}
            chainId={chainId}
            feeBps={feeBps}
            nowUnix={nowUnix}
            onBack={closeInvoice}
            onOpenSettleModal={(order) => setSettleTarget(order)}
            onSwitchNetwork={handleSwitchToXLayer}
            onRefresh={refreshAll}
            onNotify={pushNotification}
          />
        ) : (
          <>
            {/* Hero & On-Chain Telemetry Overview */}
            <section id="overview" className="scroll-mt-24 space-y-8">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-8">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-medium text-emerald-400">X Layer Mainnet · Chain 196</span>
                    <span aria-hidden="true">·</span>
                    <span>TapeOut On-Chain Silicon Verifier</span>
                    <span aria-hidden="true">·</span>
                    <span>DeWEB Native</span>
                  </div>
                  <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-100 sm:text-5xl text-balance">
                    Autonomous Proof-of-Delivery Verified by Silicon
                  </h1>
                  <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-400">
                    Lock sUSD into hardware-gated execution vaults without subjective human approvals or platform middlemen. Solv binds capital release directly to deterministic{' '}
                    <span className="text-slate-200">TapeOut</span> NAND-gate circuits on X Layer and settles 99.25% net payouts atomically.
                  </p>
                </div>

                <div className="lg:col-span-4 flex flex-wrap gap-3 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => navigateToSection('create-escrow')}
                    className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Execution Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToSection('circuit-sandbox')}
                    className="rounded-lg border border-[#1E2433] bg-[#0F131C] px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Test Silicon Circuit
                  </button>
                </div>
              </div>

              {/* 4-Column Live Protocol Telemetry Strip */}
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#1E2433] bg-[#1E2433] sm:grid-cols-2 lg:grid-cols-4">
                <div className="bg-[#0F131C] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>TapeOut Circuit #11</span>
                    <Cpu className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
                    {heartbeatOnline ? `ONLINE · ${heartbeatOutput}` : 'OFFLINE'}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    My 4004 #29 processor heartbeat
                  </div>
                </div>

                <div className="bg-[#0F131C] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Protocol Settlement Fee</span>
                    <ShieldCheck className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
                    {(Number(feeBps) / 100).toFixed(2)}%
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    99.25% released atomically to worker
                  </div>
                </div>

                <div className="bg-[#0F131C] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Silicon-Gated Vaults</span>
                    <Layers className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
                    {stats.totalOrders}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {stats.fundedCount} gated / armed · {stats.settledCount} verified
                  </div>
                </div>

                <div className="bg-[#0F131C] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Active Locked Value</span>
                    <Coins className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
                    {formatSUSD(stats.totalLocked)} <span className="text-xs font-normal text-slate-400">sUSD</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Locked in TapeOut-gated Solv Vault
                  </div>
                </div>
              </div>

              {/* Workspace Wallet & DemoUSD Faucet Toolbar */}
              <div
                id="wallet-bar"
                className="flex flex-col gap-4 rounded-xl border border-[#1E2433] bg-[#0F131C] px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-slate-200">
                    <Wallet className="h-4 w-4 text-emerald-400" />
                    <span>
                      {account ? (
                        <span className="font-mono text-emerald-300">{truncateAddress(account)}</span>
                      ) : (
                        'Read-Only Mode (Connect Wallet to Transact)'
                      )}
                    </span>
                  </div>

                  {account && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400">
                        Network:{' '}
                        <span className={isWrongChain ? 'font-semibold text-amber-400' : 'text-slate-200'}>
                          {isWrongChain ? `Chain ${chainId} (Switch to 196)` : 'X Layer Mainnet (196)'}
                        </span>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {formatOKB(okbBalance)} OKB
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-300">
                        {formatSUSD(susdBalance)} sUSD
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {isWrongChain && (
                    <button
                      type="button"
                      onClick={handleSwitchToXLayer}
                      className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Switch to X Layer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleMintDemoUSD}
                    disabled={isMinting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>{isMinting ? 'Minting 1,000 sUSD...' : 'Mint 1,000 Test sUSD'}</span>
                  </button>
                  {account && (
                    <button
                      type="button"
                      onClick={handleDisconnectWallet}
                      aria-label="Disconnect wallet"
                      title="Exit / Disconnect wallet"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2433] bg-[#090B10] px-3 py-2 text-xs font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Exit Wallet</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* 01. Interactive TapeOut Silicon Circuit Sandbox */}
            <TapeOutVisualizer />

            {/* 02. Create Trustless Escrow Panel */}
            <CreateEscrowPanel
              account={account}
              chainId={chainId}
              feeBps={feeBps}
              susdBalance={susdBalance}
              onConnect={handleConnectWallet}
              onSwitchNetwork={handleSwitchToXLayer}
              onNotify={pushNotification}
              onSuccessRefresh={refreshAll}
            />

            {/* 03. Live On-Chain Escrow Board */}
            <EscrowBoard
              escrows={escrows}
              isLoading={isLoadingEscrows}
              loadError={escrowsError}
              account={account}
              chainId={chainId}
              nowUnix={nowUnix}
              onRefresh={refreshAll}
              onOpenSettleModal={(order) => setSettleTarget(order)}
              onOpenInvoice={openInvoice}
              onScrollToCreate={() => navigateToSection('create-escrow')}
              onSwitchNetwork={handleSwitchToXLayer}
              onNotify={pushNotification}
            />
          </>
        )}
      </main>

      {/* Settlement Modal */}
      <SettleProofModal
        escrow={settleTarget}
        account={account}
        chainId={chainId}
        feeBps={feeBps}
        onClose={() => setSettleTarget(null)}
        onConnect={handleConnectWallet}
        onSwitchNetwork={handleSwitchToXLayer}
        onNotify={pushNotification}
        onSettled={refreshAll}
      />

      {/* Minimalist Verification Footer */}
      <footer className="mt-16 border-t border-[#1E2433] bg-[#090B10] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-6 text-xs text-slate-400 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="./solv-logo.webp"
              alt="Solv logo"
              width={20}
              height={20}
              referrerPolicy="no-referrer"
              className="h-5 w-5 rounded border border-[#1E2433] object-cover shrink-0"
            />
            <span className="font-display font-semibold text-slate-200">Solv Protocol</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>X Layer Mainnet (Chain ID 196) · Hosted for X Layer DeWEB</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono">
            <a
              href={explorerAddressUrl(SOLV_ESCROW_ADDRESS)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-emerald-400 transition-colors"
            >
              <span>Solv Vault</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={explorerAddressUrl(DEMO_USD_ADDRESS)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-emerald-400 transition-colors"
            >
              <span>DemoUSD (sUSD)</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={explorerAddressUrl(TAPEOUT_PROCESSOR_ADDRESS)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-emerald-400 transition-colors"
            >
              <span>TapeOut My 4004 #29</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://tapeout.net"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-sky-400 transition-colors"
            >
              <span>TapeOut.net</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
