# Solv — Frontend Architecture & AI Studio Master Prompt

Dokumen ini berisi seluruh spesifikasi teknis, alamat kontrak X Layer Mainnet, ABI, alur *Proof-of-Delivery* (PoD), serta *Master Prompt* siap pakai untuk menghasilkan aplikasi web **Solv** yang kompatibel dengan **X Layer DeWEB**.

---

## 1. Master Prompt untuk Google AI Studio (Copy-Paste Langsung)

Salin seluruh blok teks di bawah ini dan tempelkan ke Google AI Studio (gunakan mode *Build* / *Code*):

```text
Build a complete, production-ready single-page Web3 dApp frontend for "Solv — Trustless Work-to-Pay Protocol with Autonomous Proof-of-Delivery (PoD)" running on X Layer Mainnet (Chain ID: 196) and optimized for static hosting on X Layer DeWEB.

### Tech Stack & Architecture Rules
- Framework: React 18 + Vite (`base: './'` in `vite.config.js` so all relative asset paths work seamlessly on X Layer DeWEB).
- Styling: Tailwind CSS + Lucide React icons. Clean, ultra-modern "Cyber-Industrial Silicon & Fintech" aesthetic (deep obsidian/slate background `#090B10`, subtle NAND gate grid texture, crisp 1px borders `#1E2433`, electric emerald `#10B981` for verified logic signals, and cyan/indigo accents).
- Web3 Library: `viem` (use `createPublicClient` with `http('https://rpc.xlayer.tech')` for instant read-only state & live TapeOut circuit simulation even before wallet connection, and `createWalletClient` with `custom(window.ethereum)` for MetaMask / OKX Wallet transactions + automatic network switch to Chain ID `196` / `0xC4`).
- Keep the codebase clean, modular, and self-contained without unnecessary external UI libraries.

### Live X Layer Mainnet Contracts (Chain ID: 196)
- RPC URL: `https://rpc.xlayer.tech`
- Explorer: `https://www.oklink.com/xlayer`
- `SolvEscrow` Contract: `0x454A171C75C8d633Beb92597350E0A6af4722b96`
- `DemoUSD (sUSD)` ERC-20 Token (6 decimals): `0x27fEb761854854B62A50fbf46d422E08F1C92c6D`
- `TapeOut Processor (My 4004 #29)`: `0x526B96238cc418d909005e2E2D79e327da4BD0f7`
- Active TapeOut `Circuit ID`: `11` (9-bit input vector -> returns active hardware gate output byte e.g. `0x02`)

### Exact Contract ABIs to Implement
1. `SolvEscrow`:
   - `nextEscrowId() view returns (uint256)`
   - `feeBps() view returns (uint256)` (returns `75` = 0.75% protocol fee)
   - `escrows(uint256) view returns (address client, address worker, address token, uint256 amount, uint64 deadline, uint8 moduleType, uint8 status, bytes32 specHash, uint256 circuitId, bytes32 deliveryHash, bytes circuitOutput)`
     - `moduleType`: `0` = Dev & Code Audit PoD, `1` = Content & Design Hash Reveal, `2` = AI Agent & Micro-Task
     - `status`: `0` = NONE, `1` = FUNDED, `2` = SETTLED, `3` = REFUNDED
   - `createEscrow(address worker, address token, uint256 amount, uint64 deadline, uint8 moduleType, bytes32 specHash, uint256 circuitId) returns (uint256 escrowId)`
   - `submitProofAndSettle(uint256 escrowId, bytes32 deliveryHash, bytes circuitInputBits)`
   - `refundExpired(uint256 escrowId)`
2. `DemoUSD (sUSD)` ERC-20:
   - `balanceOf(address) view returns (uint256)`
   - `allowance(address owner, address spender) view returns (uint256)`
   - `approve(address spender, uint256 amount) returns (bool)`
   - `mint(address to, uint256 amount)` (public faucet for judges/testers to mint 1,000 sUSD)
3. `TapeOut Processor`:
   - `eval(uint256 circuitId, bytes inputs) view returns (bytes)`

### Core Features & Interactive UI Sections
1. **Top Navigation & Network Status Bar**:
   - Brand logo: **Solv** with a subtle subtitle *"Autonomous Proof-of-Delivery on X Layer"*.
   - Live On-Chain Telemetry Pill: Displays real-time read-only heartbeat from TapeOut Processor `0x526B...D0f7` (Circuit `#11` status: `ONLINE • 0.75% FEE`).
   - Wallet Connect button supporting OKX Wallet / MetaMask (`window.ethereum`), displaying connected address, OKB gas balance, sUSD balance, and a 1-click **"Mint 1,000 Test sUSD"** faucet button calling `DemoUSD.mint(userAddress, 1000_000000n)`.

2. **Interactive TapeOut Silicon Circuit Visualizer (Live `eval()` Sandbox)**:
   - A dedicated widget showing how Solv verifies work using physical NAND-gate circuits etched on X Layer.
   - Users can toggle 9 input pins (`IN0` to `IN8`, represented as `0x00` or `0x01` bytes -> `9 bytes` total, default `0x010101010101010101`) or click **"Auto-Derive Bits from Delivery Hash"**.
   - Calls `TapeOutProcessor.eval(11n, circuitInputBits)` on-chain via RPC in real time and displays the raw output byte (e.g., `0x02` = `SIGNAL HIGH / PASS` in glowing green, or `0x00` = `SIGNAL LOW / REJECT` in red).

3. **Create Trustless Escrow Panel (3 Vertical Modules Tabs)**:
   - Tab 1: **Dev & Code PoD** (Spec input: GitHub Repo / PR URL + Expected Test Commit SHA -> auto-hashed via `keccak256` into `specHash`).
   - Tab 2: **Content & Design Reveal** (Spec input: File SHA-256 Digest / Watermarked Preview URL -> auto-hashed via `keccak256` into `specHash`).
   - Tab 3: **AI Agent Micro-Task** (Spec input: JSON Schema / API Endpoint Requirement -> auto-hashed via `keccak256` into `specHash`).
   - Common fields:
     - `Worker / Agent Address` (with a quick **"Fill Demo Worker"** helper button using `0x11BccB28A40ee64EA0eebC3199b9B00D5359e7de` so a single user can test escrow creation easily, while preventing `worker === client`).
     - `Amount (sUSD)` with live fee breakdown: e.g., `100.00 sUSD` -> Worker receives `99.25 sUSD` (99.25%), Protocol Treasury receives `0.75 sUSD` (0.75%).
     - `Deadline` selector (`1 Hour`, `24 Hours`, `3 Days`, `7 Days`).
     - `TapeOut Circuit ID` (pre-filled with `11`).
   - Two-step or seamless execution button: Checks `ERC20.allowance(client, solvEscrow)`; if insufficient, prompts **"Approve sUSD"** first, then **"Lock Funds in Escrow"**, with clear transaction toast links to `https://www.oklink.com/xlayer/tx/<hash>`.

4. **Live On-Chain Escrow Board & Proof-of-Delivery Settlement Modal**:
   - Reads `nextEscrowId()` and fetches all existing escrows (`1` to `nextEscrowId - 1`) directly from `SolvEscrow` on X Layer Mainnet (works even without a connected wallet!).
   - Filterable by status (`All`, `Funded`, `Settled`, `Refunded`) and Module Type.
   - Each Escrow Card shows: Escrow ID (`#1`, `#2`, ...), Module Badge, Status Badge, Amount (`sUSD`), Client & Worker truncated addresses, `specHash`, `Circuit #11`, countdown to deadline, and if settled: `deliveryHash` + hardware `circuitOutput` (`0x02`).
   - Action buttons on `FUNDED` escrows:
     - **"Submit Proof & Settle"**: Opens a clean modal where the worker/agent inputs their deliverable proof (Commit Hash / Decryption Key / JSON Output -> hashed via `keccak256` into `deliveryHash`), previews the 9-byte TapeOut circuit input vector (`0x010101010101010101`), runs a pre-flight `eval()` check, and executes `submitProofAndSettle(escrowId, deliveryHash, circuitInputBits)` to release 99.25% funds immediately.
     - **"Refund Expired"**: Enabled if `Date.now() / 1000 > deadline` and connected wallet is `client`.

5. **Footer & Verification Links**:
   - Direct clickable OKLink explorer badges for `SolvEscrow`, `DemoUSD`, `TapeOut My 4004 Processor`, and `TapeOut.net`.
   - Zero placeholder mock data—everything reads and writes directly against the live X Layer Mainnet contracts.
```

---

## 2. Arsitektur Teknis & Struktur Berkas Target

Jika Google AI Studio menghasilkan proyek multi-file (atau kamu mengekspornya ke direktori `web/`), pastikan struktur akhirnya mengikuti pola berikut agar siap diunggah ke **X Layer DeWEB**:

```text
web/
├── index.html
├── package.json
├── vite.config.js          # Wajib memiliki `base: './'` untuk X Layer DeWEB
└── src/
    ├── main.jsx
    ├── index.css           # @import "tailwindcss";
    ├── contracts.js        # Alamat kontrak X Layer Mainnet (196) & ABI
    └── App.jsx             # Seluruh state viem, visualizer TapeOut, & UI Escrow
```

### Detail Pengaturan Build untuk X Layer DeWEB

1. **Relative Pathing (`base: './'`)**:
   X Layer DeWEB menyajikan aplikasi statis melalui gateway terdesentralisasi berbasis path/CID. Tanpa `base: './'` pada `vite.config.js`, aset JS/CSS di `dist/index.html` akan gagal dimuat.
2. **Read-Only RPC Fallback**:
   Gunakan `publicClient` yang terhubung langsung ke `https://rpc.xlayer.tech` untuk membaca data `escrows`, `nextEscrowId`, dan memanggil `TapeOutProcessor.eval(11n, ...)` secara otomatis saat halaman dibuka. Dengan demikian, juri hackathon tetap dapat melihat seluruh aktivitas *on-chain* dan mencoba simulator sirkuit meskipun belum menghubungkan dompet.
3. **Aturan Validasi Kontrak `SolvEscrow.sol`**:
   - `worker` tidak boleh sama dengan `client` (`worker == msg.sender` akan *revert* dengan `InvalidParams()`). Sediakan tombol bantu *"Use Demo Worker"* (`0x11BccB28A40ee64EA0eebC3199b9B00D5359e7de`) pada formulir pembuatan *escrow* agar penguji dapat langsung membuat *escrow* dengan satu akun dompet.
   - `circuitInputBits` untuk Circuit ID `11` terdiri dari **9 byte** (`0x010101010101010101`), yang telah terbukti menghasilkan sinyal aktif `0x02` pada prosesor **My 4004** di X Layer Mainnet.

---

## 3. Langkah Deployment ke X Layer DeWEB Setelah Kode Selesai

Setelah kode dari Google AI Studio disalin ke folder `~/code/solv/web`:

```bash
cd ~/code/solv/web
npm install
npm run build
```

Hasil kompilasi statis berada di folder `web/dist/`. Unggah seluruh isi folder `dist/` tersebut ke portal **X Layer DeWEB** (atau CLI DeWEB resmi X Layer) untuk mendapatkan URL publik terdesentralisasi yang siap dilampirkan pada formulir pengumpulan hackathon bersama alamat kontrak:
- **SolvEscrow**: `0x454A171C75C8d633Beb92597350E0A6af4722b96`
- **DemoUSD (sUSD)**: `0x27fEb761854854B62A50fbf46d422E08F1C92c6D`
- **TapeOut Processor (My 4004 #29)**: `0x526B96238cc418d909005e2E2D79e327da4BD0f7` (Circuit ID: `11`)