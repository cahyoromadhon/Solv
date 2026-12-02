import { formatUnits, keccak256, parseUnits, stringToHex, type Hex } from 'viem';
import { SUSD_DECIMALS } from '../config/contracts';

export const DEFAULT_CIRCUIT_BITS: boolean[] = [true, true, true, true, true, true, true, true, true];

export function bitsToCircuitHex(bits: boolean[]): Hex {
  const bytes = bits.slice(0, 9).map((b) => (b ? '01' : '00'));
  while (bytes.length < 9) bytes.push('01');
  return `0x${bytes.join('')}` as Hex;
}

export function circuitHexToBits(hex: string): boolean[] {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const bits: boolean[] = [];
  for (let i = 0; i < 9; i++) {
    const byteHex = clean.slice(i * 2, i * 2 + 2);
    bits.push(byteHex !== '00');
  }
  return bits;
}

export function deriveBitsFromHexOrText(input: string): boolean[] {
  const trimmed = input.trim();
  const digest = trimmed.startsWith('0x') && trimmed.length === 66
    ? trimmed
    : keccak256(stringToHex(trimmed || 'solv-pod'));
  const clean = digest.slice(2);
  const bits: boolean[] = [];
  for (let i = 0; i < 9; i++) {
    const byteVal = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    bits.push((byteVal & 1) === 1);
  }
  return bits;
}

export function computeSpecHash(moduleType: number, primary: string, secondary: string): Hex {
  const payload = JSON.stringify({
    protocol: 'solv-pod-v1',
    moduleType,
    primary: primary.trim(),
    secondary: secondary.trim(),
  });
  return keccak256(stringToHex(payload));
}

export function computeDeliveryHash(input: string): Hex {
  const trimmed = input.trim();
  if (/^0x[a-fA-F0-9]{64}$/.test(trimmed)) {
    return trimmed as Hex;
  }
  return keccak256(stringToHex(trimmed));
}

export async function sha256FileHex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return '0x' + hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function truncateAddress(addr: string, start = 6, end = 4): string {
  if (!addr || addr.length < start + end + 2) return addr;
  return `${addr.slice(0, start)}...${addr.slice(-end)}`;
}

export function truncateHex(hex: string, start = 10, end = 6): string {
  if (!hex || hex.length < start + end + 2) return hex;
  return `${hex.slice(0, start)}...${hex.slice(-end)}`;
}

export function formatSUSD(amount: bigint): string {
  const num = Number(formatUnits(amount, SUSD_DECIMALS));
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseSUSD(value: string): bigint {
  const cleaned = value.trim();
  if (!cleaned || Number.isNaN(Number(cleaned)) || Number(cleaned) <= 0) {
    return 0n;
  }
  try {
    return parseUnits(cleaned, SUSD_DECIMALS);
  } catch {
    return 0n;
  }
}

export function formatOKB(amount: bigint): string {
  const num = Number(formatUnits(amount, 18));
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

export function formatCountdown(deadlineUnix: number, nowUnix: number): string {
  const diff = deadlineUnix - nowUnix;
  if (diff <= 0) return 'Expired';
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export function isOutputSignalPass(outputHex: string | undefined | null): boolean {
  if (!outputHex || outputHex === '0x') return false;
  const clean = outputHex.startsWith('0x') ? outputHex.slice(2) : outputHex;
  if (!clean) return false;
  return parseInt(clean, 16) > 0;
}
