# Night Watch cycle 1

- Finished: 2026-12-22T13:09:05.651Z
- Provider: kilo-free gateway (kilo-auto/free)
- Omega workflow run: workflow_run_ee857635-73a6-49c7-b178-6c42a0fa92d8
- Files watched: SafeVault.sol, Token.sol, Vault.sol
- Findings this cycle: 9 (high 3, medium 1, low 5, info 0)
- New findings recorded: 9

## Findings

- [low] SafeVault.sol:2 NW009 Floating pragma — `pragma solidity ^0.8.20;`
- [low] Token.sol:2 NW009 Floating pragma — `pragma solidity ^0.8.20;`
- [medium] Token.sol:18 NW003 Unchecked low-level call — `target.call(payload);`
- [low] Token.sol:23 NW005 block.timestamp in a value decision — `return block.timestamp < saleEndsAt;`
- [high] Token.sol:28 NW002 delegatecall present — `(bool ok, bytes memory out) = impl.delegatecall(data);`
- [low] Vault.sol:2 NW009 Floating pragma — `pragma solidity ^0.8.20;`
- [high] Vault.sol:21 NW004 External call before state update (reentrancy pattern) — `(bool ok, ) = msg.sender.call{value: amount}("");`
- [high] Vault.sol:28 NW001 tx.origin used for authorization — `require(tx.origin == owner, "not owner");`
- [low] Vault.sol:34 NW008 Missing zero-address check on address assignment — `owner = next;`

## Night Scanner triage

**Triage by exploitability**

1. `Vault.sol:28` — `tx.origin` used for authorization (high). A phishing/middleman contract can forward calls and bypass this entirely. Replace with `msg.sender` / Ownable before any funds move.
2. `Token.sol:28` — `delegatecall` present (high). Arbitrary code execution if the implementation address is controllable.
3. `Vault.sol:21` — external call before state update (high). Classic reentrancy; funds can be drained if balances aren't decremented first.
4. `Token.sol:18` — unchecked low-level call (medium). Silent failure may leave state inconsistent.
5–9. Low: floating pragma (`SafeVault.sol:2`, `Token.sol:2`, `Vault.sol:2`), `block.timestamp` value decision (`Token.sol:23`), missing zero-address check (`Vault.sol:34`).

**Single most urgent fix:** `Vault.sol:28` — change `require(tx.origin == owner, ...)` to `require(msg.sender == owner, ...)` (or an Ownable `_onlyOwner` modifier).

## Morning brief

Morning Brief — Night Scanner Triage

Checked: Vault.sol, Token.sol, and SafeVault.sol across nine findings.

Matters most: Three high-severity issues. Vault.sol:28 authorizes via tx.origin, which a phishing or middleman contract can bypass. Token.sol:28 contains a delegatecall that could allow arbitrary code execution if the implementation address is controllable. Vault.sol:21 makes an external call before updating state, a classic reentrancy path that can drain funds.

Do first: Before any funds move, a human should review Vault.sol:28 and replace require(tx.origin == owner) with msg.sender or an Ownable _onlyOwner modifier. Nothing has been fixed yet; these are open risks requiring manual review and patching.
