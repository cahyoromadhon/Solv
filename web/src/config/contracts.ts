import { createPublicClient, createWalletClient, custom, defineChain, http, type Address, type Hex } from 'viem';

export const XLAYER_CHAIN_ID = 196;
export const XLAYER_RPC_URL = 'https://rpc.xlayer.tech';
export const XLAYER_EXPLORER_URL = 'https://www.oklink.com/xlayer';

export const xlayerMainnet = defineChain({
  id: XLAYER_CHAIN_ID,
  name: 'X Layer Mainnet',
  nativeCurrency: {
    name: 'OKB',
    symbol: 'OKB',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [XLAYER_RPC_URL],
    },
  },
  blockExplorers: {
    default: {
      name: 'OKLink',
      url: XLAYER_EXPLORER_URL,
    },
  },
});

export const SOLV_ESCROW_ADDRESS: Address = '0x454A171C75C8d633Beb92597350E0A6af4722b96';
export const DEMO_USD_ADDRESS: Address = '0x27fEb761854854B62A50fbf46d422E08F1C92c6D';
export const TAPEOUT_PROCESSOR_ADDRESS: Address = '0x526B96238cc418d909005e2E2D79e327da4BD0f7';
export const DEMO_WORKER_ADDRESS: Address = '0x11BccB28A40ee64EA0eebC3199b9B00D5359e7de';
export const ACTIVE_CIRCUIT_ID = 11n;
export const SUSD_DECIMALS = 6;

export const SOLV_ESCROW_ABI = [
  {
    type: 'function',
    name: 'nextEscrowId',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'feeBps',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'escrows',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'uint256' }],
    outputs: [
      { name: 'client', type: 'address' },
      { name: 'worker', type: 'address' },
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'deadline', type: 'uint64' },
      { name: 'moduleType', type: 'uint8' },
      { name: 'status', type: 'uint8' },
      { name: 'specHash', type: 'bytes32' },
      { name: 'circuitId', type: 'uint256' },
      { name: 'deliveryHash', type: 'bytes32' },
      { name: 'circuitOutput', type: 'bytes' },
    ],
  },
  {
    type: 'function',
    name: 'createEscrow',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'worker', type: 'address' },
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'deadline', type: 'uint64' },
      { name: 'moduleType', type: 'uint8' },
      { name: 'specHash', type: 'bytes32' },
      { name: 'circuitId', type: 'uint256' },
    ],
    outputs: [{ name: 'escrowId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'submitProofAndSettle',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'escrowId', type: 'uint256' },
      { name: 'deliveryHash', type: 'bytes32' },
      { name: 'circuitInputBits', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'refundExpired',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'escrowId', type: 'uint256' }],
    outputs: [],
  },
] as const;

export const DEMO_USD_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'mint',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [],
  },
] as const;

export const TAPEOUT_PROCESSOR_ABI = [
  {
    type: 'function',
    name: 'eval',
    stateMutability: 'view',
    inputs: [
      { name: 'circuitId', type: 'uint256' },
      { name: 'inputs', type: 'bytes' },
    ],
    outputs: [{ name: '', type: 'bytes' }],
  },
] as const;

export const publicClient = createPublicClient({
  chain: xlayerMainnet,
  transport: http(XLAYER_RPC_URL),
});

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export function getEthereumProvider(): Eip1193Provider | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as { okxwallet?: Eip1193Provider; ethereum?: Eip1193Provider };
  return win.ethereum ?? win.okxwallet;
}

export function createAppWalletClient(provider: Eip1193Provider) {
  return createWalletClient({
    chain: xlayerMainnet,
    transport: custom(provider),
  });
}

export const MODULE_INFO = [
  {
    id: 0,
    name: 'Code & Audit Gate',
    shortName: 'Code & Audit Gate',
    contractModule: 'CodePoDModule',
    description: 'Bind repository PR URLs, commit SHAs, or bytecode targets for deterministic silicon verification.',
    primaryLabel: 'GitHub Repo or PR URL',
    primaryPlaceholder: 'https://github.com/org/repo/pull/42',
    secondaryLabel: 'Expected Test / Commit SHA',
    secondaryPlaceholder: 'a1b2c3d4e5f67890... or npm test:pass',
    proofLabel: 'Delivered Commit SHA / Contract Address',
    proofPlaceholder: '0x... or verified commit SHA from CI run',
  },
  {
    id: 1,
    name: 'Artifact & Content Gate',
    shortName: 'Artifact & Content Gate',
    contractModule: 'AssetPoDModule',
    description: 'Fair-exchange hash commitment & decryption key reveal for digital artifacts.',
    primaryLabel: 'File SHA-256 Digest (or drop artifact below)',
    primaryPlaceholder: '0x8f4e... or 64-char SHA-256 digest',
    secondaryLabel: 'Watermarked Preview URL',
    secondaryPlaceholder: 'https://deweb.xlayer.tech/preview/asset-42',
    proofLabel: 'Decryption Key (k) / Final Artifact Secret',
    proofPlaceholder: 'Enter decryption key or final unencrypted payload digest',
  },
  {
    id: 2,
    name: 'Agent Task Gate',
    shortName: 'Agent Task Gate',
    contractModule: 'AgentPoDModule',
    description: 'Machine-to-machine SLA settlement validated deterministically on TapeOut silicon.',
    primaryLabel: 'JSON Schema / API Requirement',
    primaryPlaceholder: '{"type":"object","required":["signal","confidence"]}',
    secondaryLabel: 'Endpoint / Latency SLA Target',
    secondaryPlaceholder: 'https://agent.xlayer.node/v1/infer (< 200ms)',
    proofLabel: 'Agent JSON Output / Cryptographic Attestation',
    proofPlaceholder: '{"signal":"verified","confidence":0.994}',
  },
] as const;

export type EscrowStatusCode = 0 | 1 | 2 | 3;

export interface EscrowOrder {
  id: number;
  client: Address;
  worker: Address;
  token: Address;
  amount: bigint;
  deadline: number;
  moduleType: 0 | 1 | 2;
  status: EscrowStatusCode;
  specHash: Hex;
  circuitId: bigint;
  deliveryHash: Hex;
  circuitOutput: Hex;
}

export function getStatusLabel(status: EscrowStatusCode): string {
  switch (status) {
    case 1:
      return 'GATED / ARMED';
    case 2:
      return 'SILICON VERIFIED';
    case 3:
      return 'RECLAIMED';
    default:
      return 'UNKNOWN';
  }
}

export function explorerTxUrl(hash: string): string {
  return `${XLAYER_EXPLORER_URL}/tx/${hash}`;
}

export function explorerAddressUrl(address: string): string {
  return `${XLAYER_EXPLORER_URL}/address/${address}`;
}
