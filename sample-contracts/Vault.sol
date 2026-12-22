// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Sample vault with seeded risks for the Night Watch demo.
/// @dev Deliberately unsafe patterns are marked so the scanner has real work.
contract Vault {
    mapping(address => uint256) public balances;
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    // SEEDED RISK: external call before state update (reentrancy pattern).
    function withdraw(uint256 amount) external {
        require(balances[msg.sender] >= amount, "insufficient");
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "transfer failed");
        balances[msg.sender] -= amount;
    }

    // SEEDED RISK: tx.origin used for authorization.
    function sweep() external {
        require(tx.origin == owner, "not owner");
        payable(owner).transfer(address(this).balance);
    }

    function setOwner(address next) external {
        require(msg.sender == owner, "not owner");
        owner = next;
    }
}
