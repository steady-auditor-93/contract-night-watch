# Night Watch cycle 27

- Finished: 2026-12-22T19:33:32.913Z
- Provider: kilo-free gateway (kilo-auto/free)
- Omega workflow run: workflow_run_00c1855f-f8f6-4bc0-809f-e50c1b24f6bd
- Files watched: SafeVault.sol, Token.sol, Vault.sol
- Findings this cycle: 9 (high 3, medium 1, low 5, info 0)
- New findings recorded: 0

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

**Triage ranking (by exploitability):**

1. **Vault.sol:21 — External call before state update (reentrancy)**  
   `(bool ok, ) = msg.sender.call{value: amount}("");` — High. Direct drain vector; funds can be re-entered before balances are updated.

2. **Token.sol:28 — delegatecall present**  
   `impl.delegatecall(data)` — High. Arbitrary code execution in the caller’s context if `impl` is compromised or attacker-controlled.

3. **Vault.sol:28 — tx.origin used for authorization**  
   `require(tx.origin == owner, "not owner");` — High. Bypassed by phishing or intermediate contracts; `tx.origin` is not a valid identity check.

4. **Token.sol:18 — Unchecked low-level call**  
   `target.call(payload);` — Medium. Return value ignored; failures can go unnoticed.

5. **SafeVault.sol:2, Token.sol:2, Vault.sol:2 — Floating pragma** — Low.  
6. **Token.sol:23 — block.timestamp in value decision** — Low.  
7. **Vault.sol:34 — Missing zero-address check on `owner = next`** — Low.

**Most urgent fix first:** reentrancy at **Vault.sol:21** — reorder checks-effects-interactions or add a reentrancy guard before the external `call{value}`.

## Morning brief

Morning brief: Night Scanner triaged Vault.sol, Token.sol, and SafeVault.sol overnight.

What matters most: Three High-severity issues stand out. Vault.sol:21 makes an external call before state updates—a direct reentrancy drain vector. Token.sol:28 uses delegatecall, risking arbitrary code execution. Vault.sol:28 authorizes via tx.origin, which can be bypassed.

What to do first: A human should review Vault.sol:21 immediately. Nothing is fixed. Prioritize reordering to checks-effects-interactions or adding a reentrancy guard before the external call{value}, then reassess the delegatecall and tx.origin findings.
