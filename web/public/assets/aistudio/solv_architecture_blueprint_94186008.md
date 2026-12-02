# Solv: Autonomous Proof-of-Delivery (PoD) Escrow Protocol

**Target Event:** X Layer TapeOut Accelerate  
**Network:** X Layer (Mainnet / Testnet)  
**Core Stack:** Solidity (Foundry), TapeOut On-Chain Circuits & Data, TapeSend, TapeKit, React + Vite + Tailwind CSS, X Layer DeWEB  

---

## 1. Ringkasan Eksekutif & Proposisi Nilai

**Solv** adalah protokol *trustless work-to-pay* dan *autonomous escrow* yang menghilangkan ketergantungan pada persetujuan manual maupun mediator pihak ketiga yang mahal. Alih-alih mengunci dana hanya untuk menunggu klik persetujuan subjektif dari klien, **Solv** mengikat pencairan dana secara langsung pada verifikasi **Proof-of-Delivery (PoD)** berbasis komputasi *on-chain* **TapeOut** dan mengeksekusi distribusi pembayaran secara atomik melalui **TapeSend**, dengan antarmuka terdesentralisasi yang di-hosting di **X Layer DeWEB**.

### Perbandingan dengan Solusi Eksisting
| Dimensi | Web2 Escrow (Upwork/Fiverr) | Web3 Invoicing (Request Finance) | Web3 Arbitration (Kleros) | **Solv (Autonomous PoD)** |
| :--- | :--- | :--- | :--- | :--- |
| **Mekanisme Rilis Dana** | Persetujuan manual / CS | Transfer langsung tanpa proteksi | Voting juri manusia (lambat) | **Otomatis berbasis bukti digital (PoD)** |
| **Biaya Platform** | 5% – 20% | Biaya langganan + gas | Biaya arbitrase tinggi | **0,75% per transaksi sukses** |
| **Ketahanan Infrastruktur** | Server terpusat | Server terpusat + on-chain | On-chain | **100% terdesentralisasi (X Layer + DeWEB)** |
| **Dukungan AI Agent** | Tidak ada | Terbatas | Tidak cocok untuk mikro-transaksi | **Native (machine-to-machine settlement)** |

---

## 2. Arsitektur Sistem Tingkat Tinggi

Arsitektur **Solv** dibagi menjadi empat lapisan modular sehingga setiap komponen ekosistem **X Layer** dan **TapeOut** memiliki peran fungsional yang jelas dan terukur.

```text
+-----------------------------------------------------------------------------------+
|                        LAYER 1: DECENTRALIZED CLIENT (DeWEB)                      |
|  [ React + Vite + Tailwind ]  <--->  [ TapeKit SDK (Wallet & X Layer RPC) ]       |
|   - Dashboard Multi-App (Dev, Creator, AI Agent)                                  |
|   - Shareable Invoice & Proof Verification Portal (Hosted on X Layer DeWEB)       |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                     LAYER 2: CORE ESCROW & ROUTING (X LAYER)                      |
|                            [ SolvEscrow.sol (Foundry) ]                           |
|   - Manajemen Siklus Hidup Escrow (Created -> Funded -> Verified -> Settled)      |
|   - Registry Tiga Modul PoD + Fallback Dispute Window                             |
+-------------------+---------------------+---------------------+-------------------+
                    |                     |                     |
                    v                     v                     v
+-----------------------------------------------------------------------------------+
|               LAYER 3: AUTONOMOUS PROOF-OF-DELIVERY MODULES (TapeOut)             |
|  [ Module A: Dev/Code PoD ]   [ Module B: Digital File PoD ]  [ Module C: AI PoD ]|
|   - GitHub PR/Commit Proof     - Hash Commitment & Key Reveal  - Schema/SLA Proof |
|   - Bytecode Deployment Check  - Integrity Verification        - Output Validation|
|                                                                                   |
|         >>> Memanggil / Membaca State TapeOut Circuits & On-Chain Data <<<        |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                      LAYER 4: ATOMIC SETTLEMENT (TapeSend)                        |
|                             [ TapeSend Integration ]                              |
|   - Distribusi Dana Bersih (99,25%) ke Penyedia Jasa / AI Agent Wallet            |
|   - Pemisahan Otomatis Protocol Fee (0,75%) ke Solv Treasury                      |
+-----------------------------------------------------------------------------------+
```

---

## 3. Spesifikasi Tiga Pasar & Modul Proof-of-Delivery (PoD)

Solv dirancang sebagai *multi-app* dalam satu antarmuka terpadu dengan tiga profil transaksi yang menyesuaikan bentuk bukti digital (*deliverable*) masing-masing industri:

### A. Pasar 1: Developer & Security Auditor (`CodePoDModule`)
* **Masalah:** Developer atau auditor sering menunda penyerahan *source code* sebelum dibayar, sementara klien khawatir membayar sebelum kode terpasang dengan benar.
* **Mekanisme Autonomous PoD:**
  1. Klien membuat *escrow* dengan mengikat parameter target: `repoHash`, `targetCommitHash` / `prNumber`, atau `expectedBytecodeHash` di jaringan X Layer.
  2. Setelah pekerjaan selesai, developer mengirimkan bukti eksekusi (*commit attestation* atau alamat kontrak yang telah di-deploy).
  3. **Verifikasi TapeOut:** Komputasi TapeOut memverifikasi kecocokan *hash* *commit* atau memvalidasi *on-chain bytecode* di X Layer terhadap spesifikasi awal.
  4. Begitu valid, status berubah menjadi `Verified` dan dana otomatis cair tanpa perlu menunggu klien menekan tombol *approve*.

### B. Pasar 2: Konten, Desain & Aset Digital (`AssetPoDModule`)
* **Masalah:** Desainer, penulis, atau kreator *template* rentan terhadap pencurian karya jika mengirim *file* pratinjau resolusi penuh sebelum pelunasan.
* **Mekanisme Autonomous PoD (Fair Exchange / Hash-Reveal):**
  1. Kreator mengunggah paket aset terenkripsi ($C = \text{Enc}_k(\text{File})$) ke penyimpanan terdesentralisasi / DeWEB, lalu mencatat komitmen *hash* file asli ($H(\text{File})$) dan *hash* kunci dekripsi ($H(k)$) ke dalam kontrak Solv.
  2. Klien memeriksa metadata dan mengunci dana ke `SolvEscrow`.
  3. **Verifikasi TapeOut:** Kreator mengirimkan kunci dekripsi $k$ ke dalam transaksi verifikasi. Logika TapeOut memvalidasi bahwa $H(k)$ cocok dengan komitmen awal dan integritas struktur *file* terpenuhi.
  4. **Atomic Swap:** Dalam satu transaksi atomik, kunci dekripsi $k$ dipublikasikan ke *event log* (hanya dapat dibaca oleh klien) bersamaan dengan pencairan dana ke kreator.

### C. Pasar 3: AI Agent & Micro-Task (`AgentPoDModule`)
* **Masalah:** *AI agent* otonom membutuhkan mekanisme pembayaran *machine-to-machine* untuk membeli data, memanggil API berbayar, atau mendelegasikan sub-tugas ke *agent* lain tanpa intervensi manusia.
* **Mekanisme Autonomous PoD:**
  1. *Requester Agent* mengunci pembayaran mikro (misalnya dalam USDC/USDT di X Layer) beserta parameter validasi keluaran (*JSON schema hash*, rentang nilai numerik, atau batas latensi blok).
  2. *Worker Agent* mengeksekusi tugas dan mengirimkan hasil komputasi beserta bukti kriptografisnya.
  3. **Verifikasi TapeOut:** Sirkuit/kontrak TapeOut mengevaluasi apakah *output* mematuhi aturan deterministik yang telah dikunci sebelumnya.
  4. Jika lolos validasi, **TapeSend** langsung menyelesaikan pembayaran mikro ke *wallet* *Worker Agent* dalam hitungan detik.

---

## 4. Arsitektur Smart Contract (`contracts/`)

Struktur kontrak dirancang modular menggunakan **Foundry** agar mudah diaudit, diuji secara terisolasi, dan siap di-deploy ke X Layer.

```text
contracts/
├── src/
│   ├── SolvEscrow.sol              # Kontrak inti manajemen dana, state machine & TapeSend router
│   ├── interfaces/
│   │   ├── ITapeOutProcessor.sol   # Interface ke kontrak/circuit TapeOut di X Layer
│   │   ├── ITapeSend.sol           # Interface distribusi pembayaran atomik TapeSend
│   │   └── IPoDVerifier.sol        # Interface standar untuk semua modul verifikasi PoD
│   └── modules/
│       ├── CodePoDModule.sol       # Verifikasi deployment bytecode & commit attestation
│       ├── AssetPoDModule.sol      # Verifikasi fair-exchange hash & decryption key reveal
│       └── AgentPoDModule.sol      # Verifikasi SLA & deterministic output untuk AI agent
├── script/
│   └── DeploySolv.s.sol            # Script deployment & registrasi modul ke X Layer
└── test/
    └── SolvEscrow.t.sol            # Unit & fuzz testing lengkap untuk ketiga skenario PoD
```

### State Machine Siklus Hidup Escrow
```text
[CREATED] --(fundEscrow)--> [FUNDED] --(submitProof + TapeOut Valid)--> [SETTLED (via TapeSend)]
                                |
                                +--(deadline lewat tanpa bukti)-------> [REFUNDED]
                                |
                                +--(sengketa sebelum verifikasi)------> [DISPUTED]
```

### Struktur Data Inti (`SolvEscrow.sol`)
```solidity
enum EscrowCategory { DEV_CODE, DIGITAL_ASSET, AI_AGENT }
enum EscrowStatus   { CREATED, FUNDED, SETTLED, REFUNDED, DISPUTED }

struct Order {
    uint256 id;
    address client;
    address provider;
    address token;            // Native OKB atau ERC-20 (USDT/USDC di X Layer)
    uint256 amount;
    uint256 deadline;
    EscrowCategory category;
    EscrowStatus status;
    address podModule;        // Alamat modul verifikator PoD yang dipilih
    bytes32 specHash;         // Hash spesifikasi pekerjaan / komitmen awal
    bytes32 tapeOutCircuitId; // Referensi circuit/data TapeOut pada X Layer
}
```

---

## 5. Arsitektur Frontend & Hosting DeWEB (`web/`)

Aplikasi web dibangun sebagai *Single-Page Application* (SPA) statis agar dapat di-hosting sepenuhnya di **X Layer DeWEB** tanpa memerlukan *backend* terpusat.

```text
web/
├── src/
│   ├── config/
│   │   ├── xlayer.ts               # Konfigurasi Chain ID, RPC, & alamat kontrak TapeOut/Solv
│   │   └── tapekit.ts              # Inisialisasi TapeKit untuk wallet connection & signing
│   ├── components/
│   │   ├── CreateOrderWizard.tsx   # Form adaptif (pilih mode: Developer / Creator / AI Agent)
│   │   ├── ProofSubmitter.tsx      # Antarmuka unggah bukti / key reveal / verifikasi bytecode
│   │   └── OrderTimeline.tsx       # Pelacak status real-time dari event on-chain X Layer
│   ├── pages/
│   │   ├── Dashboard.tsx           # Ringkasan transaksi aktif & reputasi PoD on-chain
│   │   └── InvoiceView.tsx         # Halaman tautan tagihan publik (DeWEB shareable link)
│   └── utils/
│       └── crypto.ts               # Enkripsi file lokal browser (Web Crypto API) & hashing SHA-256
```

### Alur Pengalaman Pengguna (Zero-Friction UX)
1. **Pembuatan Tautan (`CreateOrderWizard`):** Penyedia jasa memilih kategori pekerjaan, mengisi nominal serta parameter bukti (*specHash*), lalu menandatangani transaksi via **TapeKit**.
2. **Distribusi Tautan DeWEB:** Sistem menghasilkan URL permanen berbasis **X Layer DeWEB** (misal: `solv.deweb/#/invoice/42`) yang dapat dibagikan ke klien melalui Telegram, Discord, Email, maupun X.
3. **Pendanaan & Eksekusi Otomatis:** Klien membuka tautan, memeriksa detail spesifikasi yang tercatat *on-chain*, dan mengunci dana. Begitu penyedia jasa mengirimkan bukti yang lolos validasi **TapeOut**, dana otomatis terdistribusi melalui **TapeSend**.

---

## 6. Model Bisnis & Keberlanjutan Komersial

1. **Transaction Settlement Fee (0,75%):** Dipotong secara otomatis pada lapisan **TapeSend** hanya ketika transaksi berstatus `SETTLED`. Pembuatan *invoice* dan pendanaan awal gratis.
2. **Solv Pro & Agency Workspace ($19/bulan dalam stablecoin X Layer):** Membuka fitur *multi-milestone escrow*, *batch invoicing* untuk pembayaran kontributor DAO, serta kustomisasi identitas *invoice* pada DeWEB.
3. **Agent API & SDK Metering:** Paket *high-throughput* untuk pengembang *AI agent* yang membutuhkan ratusan penyelesaian mikro-transaksi per hari dengan latensi rendah di X Layer.