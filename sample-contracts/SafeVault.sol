// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Hardened counterpart: checks-effects-interactions + msg.sender auth.
contract SafeVault {
    mapping(address => uint256) public balances;
    address public owner;
    bool private locked;

    modifier nonReentrant() {
        require(!locked, "reentrant");
        locked = true;
        _;
        locked = false;
    }

    constructor() {
        owner = msg.sender;
    }

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) external nonReentrant {
        require(balances[msg.sender] >= amount, "insufficient");
        balances[msg.sender] -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "transfer failed");
    }

    function setOwner(address next) external {
        require(msg.sender == owner, "not owner");
        require(next != address(0), "zero address");
        owner = next;
    }
}
