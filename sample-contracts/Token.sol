// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Sample token with seeded risks for the Night Watch demo.
contract Token {
    mapping(address => uint256) public balanceOf;
    uint256 public totalSupply;
    uint256 public saleEndsAt;

    constructor(uint256 supply, uint256 durationSeconds) {
        totalSupply = supply;
        balanceOf[msg.sender] = supply;
        saleEndsAt = block.timestamp + durationSeconds;
    }

    // SEEDED RISK: unchecked low-level call return value.
    function notify(address target, bytes calldata payload) external {
        target.call(payload);
    }

    // SEEDED RISK: block.timestamp used for a value decision.
    function saleOpen() external view returns (bool) {
        return block.timestamp < saleEndsAt;
    }

    // SEEDED RISK: delegatecall to a caller-supplied address.
    function execute(address impl, bytes calldata data) external returns (bytes memory) {
        (bool ok, bytes memory out) = impl.delegatecall(data);
        require(ok, "delegatecall failed");
        return out;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "insufficient");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}
