// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "solmate/tokens/ERC20.sol";
import {SolvEscrow, ITapeOutProcessor} from "../src/SolvEscrow.sol";

contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "USDC", 6) {}
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract MockTapeOutProcessor is ITapeOutProcessor {
    bool public activeOutput = true;

    function setActiveOutput(bool _active) external {
        activeOutput = _active;
    }

    function ownerOf(uint256 circuitId) external pure returns (address) {
        return circuitId == 11 ? address(0x11BccB28A40ee64EA0eebC3199b9B00D5359e7de) : address(0);
    }

    function eval(uint256, bytes calldata) external view returns (bytes memory) {
        return activeOutput ? bytes(hex"0100") : bytes(hex"0000");
    }

    function step(uint256, bytes calldata, bytes calldata) external pure returns (bytes memory, bytes memory) {
        return (bytes(hex"01"), bytes(hex"00"));
    }
}

contract SolvEscrowTest is Test {
    SolvEscrow public solv;
    MockUSDC public usdc;
    MockTapeOutProcessor public processor;

    address public client = address(0x1111);
    address public worker = address(0x2222);
    address public treasury = address(0x9999);

    function setUp() public {
        usdc = new MockUSDC();
        processor = new MockTapeOutProcessor();
        solv = new SolvEscrow(treasury, address(processor), address(0));

        usdc.mint(client, 10_000e6);
        vm.prank(client);
        usdc.approve(address(solv), type(uint256).max);
    }

    function testAllThreeModulesWithCircuit11() public {
        vm.startPrank(client);
        uint256 devId = solv.createEscrow(
            worker,
            address(usdc),
            1_000e6,
            uint64(block.timestamp + 3 days),
            SolvEscrow.ModuleType.DEV_CODE,
            keccak256("github:cahyoromadhon/solv#pr-1"),
            11
        );

        uint256 contentId = solv.createEscrow(
            worker,
            address(usdc),
            200e6,
            uint64(block.timestamp + 1 days),
            SolvEscrow.ModuleType.CONTENT_FILE,
            keccak256("figma-design-system-sha256"),
            11
        );

        uint256 agentId = solv.createEscrow(
            worker,
            address(usdc),
            50e6,
            uint64(block.timestamp + 1 hours),
            SolvEscrow.ModuleType.AGENT_TASK,
            keccak256("ai-agent-audit-schema"),
            11
        );
        vm.stopPrank();

        // Circuit 11 memiliki 9 pin input (9 byte)
        bytes memory validInput = hex"010101010101010101";

        solv.submitProofAndSettle(devId, keccak256("commit:abc1234"), validInput);
        solv.submitProofAndSettle(contentId, keccak256("aes-key-reveal"), validInput);
        solv.submitProofAndSettle(agentId, keccak256("verified-json-report"), validInput);

        // Total 1250 USDC -> fee 0.75% = 9.375 USDC, worker = 1240.625 USDC
        assertEq(usdc.balanceOf(worker), 1_240_625_000);
        assertEq(usdc.balanceOf(treasury), 9_375_000);
    }

    function testRevertWhenCircuitReturnsZeroSignal() public {
        vm.prank(client);
        uint256 id = solv.createEscrow(
            worker,
            address(usdc),
            100e6,
            uint64(block.timestamp + 1 days),
            SolvEscrow.ModuleType.DEV_CODE,
            keccak256("spec"),
            11
        );

        processor.setActiveOutput(false);
        vm.expectRevert(SolvEscrow.ProofVerificationFailed.selector);
        solv.submitProofAndSettle(id, keccak256("delivery"), hex"000000000000000000");
    }

    function testRefundAfterDeadline() public {
        uint64 deadline = uint64(block.timestamp + 1 days);
        vm.prank(client);
        uint256 id = solv.createEscrow(
            worker,
            address(usdc),
            500e6,
            deadline,
            SolvEscrow.ModuleType.CONTENT_FILE,
            keccak256("spec"),
            11
        );

        vm.warp(deadline + 1);
        vm.prank(client);
        solv.refundExpired(id);

        assertEq(usdc.balanceOf(client), 10_000e6);
    }
}