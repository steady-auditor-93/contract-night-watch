# Contract Night Watch — morning report

- Night: night-2026-12-22T13-08-34-377Z
- Started: 2026-12-22T13:08:34.377Z
- Ended: 2026-12-22T19:48:13.126Z
- Patrol cycles completed: 27
- Crash recoveries: 0
- Unique findings: 9 (high 3, medium 1, low 5, info 0)

## Findings ledger

- [low] SafeVault.sol:2 NW009 Floating pragma (first seen cycle 1)
  - Evidence: `pragma solidity ^0.8.20;`
  - Fix: Pin an exact compiler version for reproducible builds before production deployment.
- [low] Token.sol:2 NW009 Floating pragma (first seen cycle 1)
  - Evidence: `pragma solidity ^0.8.20;`
  - Fix: Pin an exact compiler version for reproducible builds before production deployment.
- [medium] Token.sol:18 NW003 Unchecked low-level call (first seen cycle 1)
  - Evidence: `target.call(payload);`
  - Fix: Capture and check the boolean return value of low-level calls; silent failure hides broken transfers.
- [low] Token.sol:23 NW005 block.timestamp in a value decision (first seen cycle 1)
  - Evidence: `return block.timestamp < saleEndsAt;`
  - Fix: Timestamps can drift by seconds. Avoid tight time-based value decisions or document the tolerance.
- [high] Token.sol:28 NW002 delegatecall present (first seen cycle 1)
  - Evidence: `(bool ok, bytes memory out) = impl.delegatecall(data);`
  - Fix: delegatecall runs foreign code in your storage context. Restrict targets to an allowlist and review storage layout.
- [low] Vault.sol:2 NW009 Floating pragma (first seen cycle 1)
  - Evidence: `pragma solidity ^0.8.20;`
  - Fix: Pin an exact compiler version for reproducible builds before production deployment.
- [high] Vault.sol:21 NW004 External call before state update (reentrancy pattern) (first seen cycle 1)
  - Evidence: `(bool ok, ) = msg.sender.call{value: amount}("");`
  - Fix: Apply checks-effects-interactions: update balances before sending value, and add a reentrancy guard.
- [high] Vault.sol:28 NW001 tx.origin used for authorization (first seen cycle 1)
  - Evidence: `require(tx.origin == owner, "not owner");`
  - Fix: Use msg.sender for authorization; tx.origin breaks with account abstraction and enables phishing-style forwarding.
- [low] Vault.sol:34 NW008 Missing zero-address check on address assignment (first seen cycle 1)
  - Evidence: `owner = next;`
  - Fix: Reject address(0) when rotating owners or critical addresses.

## What to do first

Fix high-severity items in file order, re-run `node src/night.mjs once`, and confirm the ledger stops growing.
