// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {ERC20} from "solmate/tokens/ERC20.sol";
import {SolvEscrow} from "../src/SolvEscrow.sol";

contract DemoUSD is ERC20 {
    constructor() ERC20("Solv Demo USD", "sUSD", 6) {
        _mint(msg.sender, 1_000_000e6);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract DeploySolv is Script {
    address constant TAPEOUT_MY4004_PROCESSOR = 0x526B96238cc418d909005e2E2D79e327da4BD0f7;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        address treasury = vm.envOr("TREASURY_ADDRESS", deployer);
        address processor = vm.envOr("TAPEOUT_PROCESSOR", TAPEOUT_MY4004_PROCESSOR);
        address tapeSend = vm.envOr("TAPESEND_ADDRESS", address(0));

        vm.startBroadcast(deployerKey);

        DemoUSD susd = new DemoUSD();
        SolvEscrow solv = new SolvEscrow(treasury, processor, tapeSend);

        console2.log("DemoUSD (sUSD) deployed at:", address(susd));
        console2.log("SolvEscrow deployed at:", address(solv));
        console2.log("Connected TapeOut Processor:", processor);

        vm.stopBroadcast();
    }
}