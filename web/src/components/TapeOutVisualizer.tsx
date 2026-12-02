import React, { useCallback, useEffect, useState } from 'react';
import { Cpu, ExternalLink, RefreshCw, RotateCcw, ShieldCheck, ShieldX } from 'lucide-react';
import {
  ACTIVE_CIRCUIT_ID,
  TAPEOUT_PROCESSOR_ABI,
  TAPEOUT_PROCESSOR_ADDRESS,
  explorerAddressUrl,
  publicClient,
} from '../config/contracts';
import {
  DEFAULT_CIRCUIT_BITS,
  bitsToCircuitHex,
  deriveBitsFromHexOrText,
  isOutputSignalPass,
} from '../utils/crypto';

export const TapeOutVisualizer: React.FC = () => {
  const [bits, setBits] = useState<boolean[]>(DEFAULT_CIRCUIT_BITS);
  const [hashInput, setHashInput] = useState<string>('');
  const [evalOutput, setEvalOutput] = useState<string>('0x02');
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('Initial check');

  const circuitHex = bitsToCircuitHex(bits);

  const runOnChainEval = useCallback(async (targetBits: boolean[]) => {
    const inputHex = bitsToCircuitHex(targetBits);
    setIsEvaluating(true);
    setRpcError(null);
    try {
      const result = await publicClient.readContract({
        address: TAPEOUT_PROCESSOR_ADDRESS,
        abi: TAPEOUT_PROCESSOR_ABI,
        functionName: 'eval',
        args: [ACTIVE_CIRCUIT_ID, inputHex],
      });
      setEvalOutput(result);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : 'Failed to query TapeOut Processor');
    } finally {
      setIsEvaluating(false);
    }
  }, []);

  useEffect(() => {
    runOnChainEval(bits);
  }, [bits, runOnChainEval]);

  const toggleBit = (index: number) => {
    setBits((prev) => prev.map((v, i) => (i === index ? !v : v)));
  };

  const handleSetAllHigh = () => {
    setBits([...DEFAULT_CIRCUIT_BITS]);
  };

  const handleDeriveFromHash = () => {
    const derived = deriveBitsFromHexOrText(hashInput || `solv-proof-${Date.now()}`);
    setBits(derived);
  };

  const isPass = isOutputSignalPass(evalOutput);

  return (
    <section id="circuit-sandbox" className="scroll-mt-24">
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-emerald-400">
            01. Hardware Logic Verification
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
            TapeOut Silicon Circuit Sandbox
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Toggle the 9 hardware input pins or derive bits from a delivery hash to run a live read-only{' '}
            <code className="text-slate-200">eval(11, inputs)</code> call against the My 4004 #29 NAND-gate processor on X Layer Mainnet.
          </p>
        </div>

        <a
          href={explorerAddressUrl(TAPEOUT_PROCESSOR_ADDRESS)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-sky-400 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Processor 0x526B...D0f7</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="rounded-xl border border-[#1E2433] bg-[#0F131C] p-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Column: 9-Pin Input Matrix & Controls */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Cpu className="h-4 w-4 text-sky-400" />
                <span>Circuit #11</span>
                <span aria-hidden="true">·</span>
                <span>9-Byte Input Vector</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-300">{lastUpdated}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSetAllHigh}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2433] bg-[#141925] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset All High</span>
                </button>
                <button
                  type="button"
                  onClick={() => runOnChainEval(bits)}
                  disabled={isEvaluating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2433] bg-[#141925] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
                  <span>Re-Eval RPC</span>
                </button>
              </div>
            </div>

            {/* 9 Hardware Pins */}
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-9">
              {bits.map((active, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleBit(idx)}
                  aria-pressed={active}
                  className={`flex flex-col items-center justify-center rounded-lg border py-3 px-2 font-mono transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#1E2433] bg-[#090B10] text-slate-500 hover:border-slate-700 hover:text-slate-300'
                  }`}
                >
                  <span className="text-[11px] font-medium">IN{idx}</span>
                  <span className="mt-1 text-sm font-semibold tabular-nums">
                    {active ? '0x01' : '0x00'}
                  </span>
                </button>
              ))}
            </div>

            {/* Derive from Hash */}
            <div className="border-t border-[#1E2433] pt-5">
              <label htmlFor="derive-hash-input" className="block text-xs font-medium text-slate-300 mb-2">
                Auto-Derive 9-Bit Vector from Delivery Proof or Hash
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="derive-hash-input"
                  type="text"
                  value={hashInput}
                  onChange={(e) => setHashInput(e.target.value)}
                  placeholder="Enter commit SHA, decryption key, or 0x... deliveryHash"
                  className="flex-1 rounded-lg border border-[#1E2433] bg-[#090B10] px-3.5 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleDeriveFromHash}
                  className="rounded-lg bg-sky-500/15 border border-sky-500/40 px-4 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Derive Bits
                </button>
              </div>
            </div>

            {/* Raw Input & Output Bytes */}
            <div className="grid grid-cols-1 gap-3 border-t border-[#1E2433] pt-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-400">Encoded Input Vector (9 bytes)</div>
                <div className="mt-1 truncate rounded-md bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-200 border border-[#1E2433]">
                  {circuitHex}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">On-Chain Gate Output Byte</div>
                <div
                  className={`mt-1 flex items-center justify-between rounded-md px-3 py-2 font-mono text-xs font-semibold border ${
                    rpcError
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : isPass
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/50 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span>{rpcError ? 'RPC Error' : evalOutput}</span>
                  <span className="inline-flex items-center gap-1">
                    {isPass ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>SIGNAL HIGH · PASS</span>
                      </>
                    ) : (
                      <>
                        <ShieldX className="h-3.5 w-3.5" />
                        <span>SIGNAL LOW · REJECT</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {rpcError && (
              <p className="text-xs text-amber-400 font-mono">{rpcError}</p>
            )}
          </div>

          {/* Right Column: Interactive Etched Silicon NAND-Gate Diagram */}
          <div className="lg:col-span-6">
            <div className="rounded-lg border border-[#1E2433] bg-[#090B10] p-4">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                <span>My 4004 #29 Gate Topology</span>
                <span className="font-mono text-slate-300">
                  {isEvaluating ? 'Querying X Layer...' : `eval(11) -> ${evalOutput}`}
                </span>
              </div>

              <svg
                viewBox="0 0 560 270"
                className="w-full h-auto"
                role="img"
                aria-label="Interactive TapeOut silicon NAND-gate verification circuit diagram"
              >
                {/* Silicon die frame */}
                <rect
                  x="8"
                  y="8"
                  width="544"
                  height="254"
                  rx="8"
                  fill="#0B0E16"
                  stroke="#1E2433"
                  strokeWidth="1"
                />

                {/* 9 Input pin traces (IN0..IN8) */}
                {bits.map((active, i) => {
                  const y = 26 + i * 27;
                  const groupY = i < 3 ? 53 : i < 6 ? 134 : 215;
                  const traceColor = active ? '#10B981' : '#334155';
                  return (
                    <g key={i}>
                      <circle cx="30" cy={y} r="5" fill={active ? '#10B981' : '#1E293B'} />
                      <text
                        x="42"
                        y={y + 4}
                        fill={active ? '#A7F3D0' : '#64748B'}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        IN{i}={active ? '1' : '0'}
                      </text>
                      <path
                        d={`M 90 ${y} L 155 ${y} L 195 ${groupY}`}
                        fill="none"
                        stroke={traceColor}
                        strokeWidth={active ? '2' : '1.25'}
                        strokeOpacity={active ? '0.9' : '0.6'}
                      />
                    </g>
                  );
                })}

                {/* Stage 1 Gate Blocks (3 Clusters) */}
                {[0, 1, 2].map((clusterIdx) => {
                  const cy = 53 + clusterIdx * 81;
                  const slice = bits.slice(clusterIdx * 3, clusterIdx * 3 + 3);
                  const clusterActive = slice.every(Boolean);
                  const strokeCol = clusterActive ? '#38BDF8' : '#334155';
                  return (
                    <g key={clusterIdx}>
                      <rect
                        x="195"
                        y={cy - 20}
                        width="86"
                        height="40"
                        rx="6"
                        fill="#111726"
                        stroke={strokeCol}
                        strokeWidth="1.5"
                      />
                      <text
                        x="238"
                        y={cy - 2}
                        textAnchor="middle"
                        fill={clusterActive ? '#7DD3FC' : '#64748B'}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        NAND-{clusterIdx + 1}
                      </text>
                      <text
                        x="238"
                        y={cy + 12}
                        textAnchor="middle"
                        fill={clusterActive ? '#10B981' : '#475569'}
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {slice.filter(Boolean).length}/3 HIGH
                      </text>
                      <path
                        d={`M 281 ${cy} L 345 ${cy} L 378 135`}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth={clusterActive ? '2' : '1.25'}
                      />
                    </g>
                  );
                })}

                {/* Stage 2 Final Output Register */}
                <rect
                  x="378"
                  y="95"
                  width="148"
                  height="80"
                  rx="8"
                  fill="#111726"
                  stroke={isPass ? '#10B981' : '#EF4444'}
                  strokeWidth="1.75"
                />
                <text
                  x="452"
                  y="118"
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  CIRCUIT #11 OUT
                </text>
                <text
                  x="452"
                  y="142"
                  textAnchor="middle"
                  fill={isPass ? '#34D399' : '#F87171'}
                  fontSize="20"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {evalOutput}
                </text>
                <text
                  x="452"
                  y="162"
                  textAnchor="middle"
                  fill={isPass ? '#A7F3D0' : '#FCA5A5'}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isPass ? 'PASS / SETTLE' : 'REJECT / HOLD'}
                </text>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
