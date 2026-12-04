# Solv — Silicon-Gated Autonomous Escrow Protocol

[![Network: X Layer Mainnet](https://img.shields.io/badge/Network-X%20Layer%20Mainnet%20(Chain%20196)-000000?style=flat-square&logo=okx)](https://www.okx.com/web3/explorer/xlayer)
[![Built For: OKX X Layer Hackathon](https://img.shields.io/badge/Hackathon-OKX%20X%20Layer%20Ecosystem-16a34a?style=flat-square)](https://www.okx.com/xlayer)
[![Verifier: TapeOut Silicon Circuit](https://img.shields.io/badge/Verifier-TapeOut%20Circuit%20%2311-2563eb?style=flat-square)](https://tapeout.net)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

**Solv** is a decentralized, silicon-gated autonomous escrow protocol built on **X Layer Mainnet**. Rather than relying on subjective human arbitration, multisig sign-offs, or centralized platform intermediaries, Solv binds capital release directly to deterministic on-chain NAND-gate logic circuits evaluated via **TapeOut** hardware processors.

> **Hackathon Origin:** This project was conceived, architected, and deployed to X Layer Mainnet for the **OKX X Layer Hackathon**, demonstrating how deterministic on-chain silicon verification can power trustless proof-of-delivery and automated financial settlement.

---

## Live Deployment & Links

- **Live dApp Interface:** [https://cahyoromadhon.github.io/solv/](https://cahyoromadhon.github.io/solv/)
- **Source Repository:** [https://github.com/cahyoromadhon/solv](https://github.com/cahyoromadhon/solv)
- **Target Network:** X Layer Mainnet (`Chain ID: 196`)

---

## Deployed Contracts (X Layer Mainnet)

All core contracts and hardware circuit verifiers are live and verifiable on X Layer Mainnet:

| Component | Address / Identifier | Description |
| :--- | :--- | :--- |
| **`SolvEscrow`** | [`0x454A171C75C8d633Beb92597350E0A6af4722b96`](https://www.okx.com/web3/explorer/xlayer/address/0x454A171C75C8d633Beb92597350E0A6af4722b96) | Core escrow vault manager & atomic settlement contract |
| **TapeOut Processor (`My 4004 #29`)** | [`0x526B96238cc418d909005e2E2D79e327da4BD0f7`](https://www.okx.com/web3/explorer/xlayer/address/0x526B96238cc418d909005e2E2D79e327da4BD0f7) | On-chain silicon processor executing deterministic logic gates |
| **Verification Circuit** | `Circuit ID 11` | Hardware logic circuit evaluated via `eval(11, bits)` |

---

## Core Architecture & How It Works

Traditional escrow protocols suffer from subjective dispute resolution or off-chain oracle bottlenecks. Solv replaces manual approval steps with deterministic hardware-level verification:

1. **Vault Creation & Capital Lock:** A client opens an execution vault on `SolvEscrow`, depositing settlement tokens (`sUSD`) and binding the vault to a specific TapeOut circuit condition (`Circuit ID 11`).
2. **Silicon Sandbox & Proof Submission:** Once deliverables are completed, the worker or automated agent submits the verification bit-vector (`bits`) to the escrow contract.
3. **Deterministic On-Chain Evaluation:** `SolvEscrow` calls `eval(11, bits)` directly on the deployed TapeOut processor (`My 4004 #29`) on X Layer Mainnet.
4. **Atomic Net Settlement:** If the silicon circuit evaluates to the valid state (`0x02`), the vault unlocks atomically—disbursing **99.25%** of the locked capital directly to the worker and retaining a **0.75%** protocol settlement fee.

```text
+------------------+       Lock Capital (sUSD)       +--------------------+
|  Client / Maker  | ------------------------------> |     SolvEscrow     |
+------------------+                                 |   (X Layer 196)    |
                                                     +---------+----------+
                                                               |
                                                      eval(11, bits)
                                                               |
                                                               v
+------------------+    99.25% Atomic Payout         +--------------------+
| Worker / Agent   | <------------------------------ | TapeOut Processor  |
+------------------+    (On Valid Gate Output)       |   My 4004 #29      |
                                                     +--------------------+
```

---

## Repository Structure

```text
solv/
├── contracts/          # Solidity smart contracts (SolvEscrow, DemoUSD) & Foundry deployment scripts
├── web/                # React + TypeScript + Vite + Tailwind CSS v4 frontend application
│   ├── public/         # Static assets and brand icons
│   └── src/            # Components, X Layer Viem client config, and Silicon Sandbox UI
└── README.md           # Project documentation
```

---

## Local Development

### Prerequisites

- **Node.js** `>= 20.x`
- **Foundry** (`forge`, `cast`) for smart contract compilation and testing
- An EVM wallet (OKX Wallet / MetaMask) configured for **X Layer Mainnet** (`RPC: https://rpc.xlayer.tech`, `Chain ID: 196`)

### 1. Clone the Repository

```bash
git clone https://github.com/cahyoromadhon/solv.git
cd solv
```

### 2. Run the Frontend Locally

```bash
cd web
npm install
npm run dev
```

The application will be available at `http://localhost:3000`.

### 3. Build for Production

```bash
cd web
npm run build
```

---

## License

This project is open-source and distributed under the [MIT License](LICENSE). Built with conviction on **X Layer** for the **OKX Hackathon**.