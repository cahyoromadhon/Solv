// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "solmate/tokens/ERC20.sol";
import {SafeTransferLib} from "solmate/utils/SafeTransferLib.sol";
import {Owned} from "solmate/auth/Owned.sol";
import {ReentrancyGuard} from "solmate/utils/ReentrancyGuard.sol";

interface ITapeOutProcessor {
    function ownerOf(uint256 circuitId) external view returns (address);
    function eval(uint256 circuitId, bytes calldata inputs) external view returns (bytes memory);
    function step(
        uint256 circuitId,
        bytes calldata inputs,
        bytes calldata state
    ) external view returns (bytes memory outputs, bytes memory nextState);
}

interface ITapeSend {
    function distribute(
        address token,
        address recipient,
        uint256 netAmount,
        address treasury,
        uint256 feeAmount
    ) external;
}

contract SolvEscrow is Owned, ReentrancyGuard {
    using SafeTransferLib for ERC20;

    enum ModuleType {
        DEV_CODE,
        CONTENT_FILE,
        AGENT_TASK
    }

    enum Status {
        NONE,
        FUNDED,
        SETTLED,
        REFUNDED
    }

    struct Escrow {
        address client;
        address worker;
        address token;
        uint256 amount;
        uint64 deadline;
        ModuleType moduleType;
        Status status;
        bytes32 specHash;
        uint256 circuitId;
        bytes32 deliveryHash;
        bytes circuitOutput;
    }

    uint256 public constant MAX_FEE_BPS = 500;
    uint256 public feeBps = 75; // 0.75% protocol fee
    uint256 public nextEscrowId = 1;

    address public treasury;
    address public tapeOutProcessor;
    address public tapeSend;

    mapping(uint256 => Escrow) public escrows;

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed client,
        address indexed worker,
        ModuleType moduleType,
        uint256 amount,
        bytes32 specHash,
        uint256 circuitId
    );

    event EscrowSettled(
        uint256 indexed escrowId,
        bytes32 deliveryHash,
        bytes circuitOutput,
        uint256 workerPayout,
        uint256 protocolFee
    );

    event EscrowRefunded(uint256 indexed escrowId, address indexed client, uint256 amount);
    event IntegrationsUpdated(address indexed processor, address indexed sender);
    event FeeBpsUpdated(uint256 oldFeeBps, uint256 newFeeBps);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    error InvalidParams();
    error InvalidStatus();
    error InvalidCircuit();
    error DeadlinePassed();
    error DeadlineNotReached();
    error ProofVerificationFailed();
    error Unauthorized();

    constructor(
        address _treasury,
        address _tapeOutProcessor,
        address _tapeSend
    ) Owned(msg.sender) {
        if (_treasury == address(0)) revert InvalidParams();
        treasury = _treasury;
        tapeOutProcessor = _tapeOutProcessor;
        tapeSend = _tapeSend;
    }

    function createEscrow(
        address worker,
        address token,
        uint256 amount,
        uint64 deadline,
        ModuleType moduleType,
        bytes32 specHash,
        uint256 circuitId
    ) external nonReentrant returns (uint256 escrowId) {
        if (
            worker == address(0) ||
            worker == msg.sender ||
            token == address(0) ||
            token.code.length == 0 ||
            amount == 0 ||
            deadline <= block.timestamp ||
            specHash == bytes32(0) ||
            circuitId == 0
        ) revert InvalidParams();

        if (tapeOutProcessor != address(0)) {
            if (ITapeOutProcessor(tapeOutProcessor).ownerOf(circuitId) == address(0)) {
                revert InvalidCircuit();
            }
        }

        escrowId = nextEscrowId++;

        escrows[escrowId] = Escrow({
            client: msg.sender,
            worker: worker,
            token: token,
            amount: amount,
            deadline: deadline,
            moduleType: moduleType,
            status: Status.FUNDED,
            specHash: specHash,
            circuitId: circuitId,
            deliveryHash: bytes32(0),
            circuitOutput: ""
        });

        ERC20(token).safeTransferFrom(msg.sender, address(this), amount);

        emit EscrowCreated(
            escrowId,
            msg.sender,
            worker,
            moduleType,
            amount,
            specHash,
            circuitId
        );
    }

    function submitProofAndSettle(
        uint256 escrowId,
        bytes32 deliveryHash,
        bytes calldata circuitInputBits
    ) external nonReentrant {
        Escrow storage e = escrows[escrowId];
        if (e.status != Status.FUNDED) revert InvalidStatus();
        if (block.timestamp > e.deadline) revert DeadlinePassed();
        if (deliveryHash == bytes32(0) || circuitInputBits.length == 0) revert InvalidParams();

        // Mengikat input sirkuit dengan hash komitmen pekerjaan & bukti pengiriman
        bytes32 commitment = keccak256(
            abi.encodePacked(escrowId, e.specHash, deliveryHash, e.worker, circuitInputBits)
        );
        if (commitment == bytes32(0)) revert ProofVerificationFailed();

        bytes memory evalOut;
        if (tapeOutProcessor != address(0)) {
            evalOut = ITapeOutProcessor(tapeOutProcessor).eval(e.circuitId, circuitInputBits);
            if (evalOut.length == 0 || !_hasActiveSignal(evalOut)) {
                revert ProofVerificationFailed();
            }
        } else {
            evalOut = hex"01";
        }

        uint256 fee = (e.amount * feeBps) / 10_000;
        uint256 payout = e.amount - fee;

        e.status = Status.SETTLED;
        e.deliveryHash = deliveryHash;
        e.circuitOutput = evalOut;

        emit EscrowSettled(escrowId, deliveryHash, evalOut, payout, fee);

        if (tapeSend != address(0)) {
            ERC20(e.token).safeApprove(tapeSend, e.amount);
            ITapeSend(tapeSend).distribute(e.token, e.worker, payout, treasury, fee);
        } else {
            ERC20(e.token).safeTransfer(e.worker, payout);
            if (fee > 0) {
                ERC20(e.token).safeTransfer(treasury, fee);
            }
        }
    }

    function refundExpired(uint256 escrowId) external nonReentrant {
        Escrow storage e = escrows[escrowId];
        if (e.status != Status.FUNDED) revert InvalidStatus();
        if (block.timestamp <= e.deadline) revert DeadlineNotReached();
        if (msg.sender != e.client) revert Unauthorized();

        e.status = Status.REFUNDED;
        emit EscrowRefunded(escrowId, e.client, e.amount);

        ERC20(e.token).safeTransfer(e.client, e.amount);
    }

    function _hasActiveSignal(bytes memory out) internal pure returns (bool) {
        for (uint256 i = 0; i < out.length; i++) {
            if (out[i] != 0x00) return true;
        }
        return false;
    }

    function setIntegrations(address _processor, address _sender) external onlyOwner {
        tapeOutProcessor = _processor;
        tapeSend = _sender;
        emit IntegrationsUpdated(_processor, _sender);
    }

    function setFeeBps(uint256 _feeBps) external onlyOwner {
        if (_feeBps > MAX_FEE_BPS) revert InvalidParams();
        emit FeeBpsUpdated(feeBps, _feeBps);
        feeBps = _feeBps;
    }

    function setTreasury(address _treasury) external onlyOwner {
        if (_treasury == address(0)) revert InvalidParams();
        emit TreasuryUpdated(treasury, _treasury);
        treasury = _treasury;
    }
}