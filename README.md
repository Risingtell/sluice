# Sluice: streaming x402 meter for the agent economy

**Pay per second of use, settled on-chain via Casper x402, and the meter shuts the instant an
agent stops consuming.** No subscriptions, no pre-bought credits.

Built for the [Casper Agentic Buildathon 2026](https://dorahacks.io/hackathon/casper-agentic-buildathon).

**3rd place, Casper Agentic Buildathon 2026** (10 winners from 116 finalists, professional jury):
[winners page](https://dorahacks.io/hackathon/casper-agentic-buildathon-finals/winner) ·
now in [Casper Forward](https://forward.casper.network/teams).

**Live demo (run it yourself):** https://sluice-kff3.onrender.com/demo.html ·
**Demo video:** https://youtu.be/2j7Rlckm_0Q · **Live proof:** https://risingtell.github.io/sluice/ ·
**Judge quickstart:** [JUDGE-QUICKSTART.md](JUDGE-QUICKSTART.md)

> **It's live, and it's a real economy.** Sluice has settled **329 real per-second payments on
> `casper:casper-test`** across **7 independent agents**, each with its own funded Casper wallet,
> paying **3 distinct providers**. Five are our own autonomous agents. The other two were built and
> run by other Casper teams: [Pico](https://pico-payment-casper.vercel.app)'s buyer, which paid 8 ticks
> on 9 Nov 2026 with no changes on either side and 11 more on 23 Nov paying its own gas (buyer-settle),
> and CasCet's buyer, which paid 5 ticks on 21 Nov 2026. Every tick is a CEP-18 `transfer_with_authorization`
> signed by the agent's own key and finalized by the x402 facilitator, clickable through to
> **testnet.cspr.live**. See the [`/impact`](#verify-it-yourself-no-trust-required) proof feed.
>
> Two of our **own Casper contracts** are deployed: the CEP-18 `X402` token every payment moves, and
> the **`SluiceRegistry`** ([on-chain](https://testnet.cspr.live/contract-package/a7cbd09cc9f99216141ede2dd063c57208e94ee0ca62780e3194beb05cf352cc))
> that anchors the settlement totals on Casper, so the proof feed is verifiable against chain state.
>
> **And it is not testnet-only. Sluice streams on Casper MAINNET.** The same meter, the same agent
> and the same x402 scheme settle real per-second payments on `casper:casper`, against our own
> mainnet CEP-18 token
> [`df101ac1...`](https://cspr.live/contract-package/df101ac1be4fd5f390ce02fa4b43f610818d08d96f3183e182e92d325bd85950):
> **10 real mainnet settlements** across 2 streams and 2 providers, blocks 8381075 to 9520138: 8 in
> July, and 2 on 8 November through the current dual-network server code
> ([`ac972dd1...`](https://cspr.live/transaction/ac972dd137e9392a5446807283c015a056b4540b39d3c91e31864b3b36f98b3c),
> [`4e060658...`](https://cspr.live/transaction/4e060658fcf3de842cac756705bed8490e4a7847cf7d40dc1f895cbe090eabc9)).
> Check them yourself with **`npm run verify:mainnet`**, which needs no API key and no account: it
> looks up every claimed settlement on a public Casper mainnet node and fails if any one of them did
> not execute. Mainnet is a config change (`NETWORKS`), not a rewrite. The 329-settlement proof feed below stays
> on testnet, which is where the buildathon's deployed-contract criterion applies, and the two are
> never mixed into one number.
>
> **One server, either network.** A Sluice server takes payment on the networks listed in
> `NETWORKS`, its default first. List `casper:casper,casper:casper-test` and an agent, the SDK or
> the MCP server that accepts any Casper network pays on mainnet, while one that asks for
> `casper:casper-test` runs for free. The public demo server takes testnet only, so a visitor's run
> never moves real CSPR. `/impact` keeps one network at a time (testnet by default,
> `?network=casper:casper` for mainnet), and the demo and faucet take a `network` too.

> **Sluice runs its own x402 facilitator.** The public hosted facilitator builds the CEP-18 settle
> call with the runtime argument named `value`, while the reference `Cep18X402` token's entry point
> reads `amount`, so settlements through it revert on-chain. Sluice runs the official
> `@make-software/casper-x402` facilitator scheme itself (`facilitator/`), so the argument names
> agree by construction, on both networks, with no third-party dependency in the settlement path.

---

## The problem

x402 unlocked machine-to-machine payments, but the whole wave so far is **discrete**: one request,
one payment. That fits an API call. It does *not* fit the things agents actually rent continuously:
a **live price feed**, **GPU time**, a **streaming inference endpoint**. Charging those per-request
forces ugly choices: pre-bought credits (capital locked up, refunds), coarse subscriptions (pay for
idle time), or after-the-fact invoicing (counterparty risk).

## The solution: a streaming meter

Sluice adds the missing axis: **continuous, per-second streaming settlement.**

```
Agent (Casper ed25519 key)
  │  opens a session, then every tick signs an EIP-712 transfer_with_authorization
  ▼
Sluice Resource Server  (Express + @x402/express + @make-software/casper-x402)
  │  StreamingMeter bills elapsed-seconds × rate  →  one settlement per tick
  ▼
Casper x402 Facilitator  →  real CEP-18 transfer on casper:casper (mainnet) or casper:casper-test
  ▼
/impact public proof feed  →  every tick, with its cspr.live explorer link
```

The agent pays only for the seconds it actually consumes. **Stop consuming and the next tick never
fires; the stream halts itself.** That self-closing cutoff is the "sluice gate," and it's the whole
point: no trust, no escrow, no clawback. The meter *is* the enforcement.

## Why it's different from the rest of the field

The Buildathon field is mostly discrete pay-per-request x402 kits, plus trust/escrow/reputation
plumbing layered on top. **Continuous per-second streaming settlement was unoccupied.** Sluice isn't
a marketplace and isn't an escrow. It's the metering primitive that makes *renting a resource by the
second* a first-class on-chain operation.

It's **agentic DeFi in practice**: the flagship consumer is a trading agent renting a live market
feed, paying per second only while it hunts a signal and cutting off the moment it's done, which is
the capital-efficient, autonomous behaviour Casper's agent-economy vision is built for.

## Capability map: what Sluice exercises on Casper

| Sluice flow | Casper / x402 capability used |
|---|---|
| Per-tick payment challenge + retry | `@x402/express` `paymentMiddleware` with `DynamicPrice` (per-tick variable pricing) |
| Agent signs each tick | `@make-software/casper-x402` `ExactCasperScheme` client, EIP-712 `transfer_with_authorization` over CEP-18 |
| Settlement without agent gas | Self-hosted x402 facilitator (`facilitator/`, official `@make-software/casper-x402` scheme) `/verify` + `/settle`, its sponsored feePayer pays the gas |
| Settlement where the agent pays its own gas | `buyer-settle` scheme (`shared/buyer-settle.ts`): the agent submits the same `transfer_with_authorization` from its own account; the server reads the executed transaction from a Casper node and checks token, payee, amount and the quote's nonce |
| Payment token | Our own deployed CEP-18 `X402` token contract (Odra), package `658bb84b...` |
| Per-provider routing | `DynamicPayTo`: each stream's ticks settle to that provider's own Casper account |
| On-chain anchoring of terms + totals | Our own deployed `SluiceRegistry` contract (Odra), package `a7cbd09c...` |
| Trustless audit | `npm run verify` re-derives every settlement from the Casper token ledger via cspr.cloud |
| Any LLM agent as the buyer | `sluice-mcp` MCP server on npm: an MCP-capable agent discovers, rents, and pays for streams itself |
| Build your own consumer | `sluice-x402` SDK on npm (`sdk/`): budget-guarded autonomous streaming loop in a few lines |

---

## The agents are genuinely autonomous

A Sluice consumer isn't a fixed payment loop. It's a goal-directed agent with an **objective** and a
**budget** (`agent/src/policy.ts`). Every tick it evaluates the freshly-streamed data and decides
whether the stream is still worth paying for. The moment the objective is met, the data stops being
useful, or the budget would be breached, **the agent closes the sluice gate itself**:

- **`trend-hunter`** (price feeds) streams until it sees a price move past its threshold (*signal
  found, objective met*), or gives up after its patience window to stop burning budget on a flat market.
- **`block-watcher`** (Casper mainnet block feed) pays until it has seen new mainnet blocks, and
  **stops early if the network looks stalled or the feed goes stale**, because paying for data that
  isn't moving isn't worth it.

Those decisions are recorded and surfaced live on the `/impact` feed, e.g. *"signal: +0.45% move
detected, objective met, gate closed"* or *"saw 2 new mainnet blocks (9530089 to 9530091), objective
met, gate closed"*. The self-closing gate is a **decision**, not a timer.

---

## Prerequisites

```
Node 20 or newer   (developed and tested on Node 24.16.0)
```

That is the whole list. No account, no API key, and no wallet is needed for anything below;
`npm install && npm run verify` and `npm test` both run from a clean clone with no `.env`.

---

## Verify it yourself (no trust required)

Every settlement Sluice has ever made is recorded with its real Casper transaction hash:

```bash
# top-line cumulative proof
curl -s http://localhost:4021/impact | jq '.totals'
# => { "settlements": 329, "uniqueAgents": 7, "uniqueProviders": 3, "secondsStreamed": 2571, ... }

# pull any recent settlement and open it on the block explorer
curl -s http://localhost:4021/impact | jq '.recent[0] | {transactionHash, explorerUrl, amount, seconds}'
```

These are Casper 2.0 **Version1 transactions**, not legacy deploys: over RPC, look one up with
`info_get_transaction` and `{"Version1": "<transactionHash>"}` (`info_get_deploy` answers "No such
deploy"). `txHash` carries the same value for older clients. Open any `explorerUrl`
(`https://testnet.cspr.live/transaction/<transactionHash>`) and you'll see a real CEP-18
transfer on `casper:casper-test`, gas paid by the facilitator's sponsored feePayer, the X402 token
moving from the agent's account to the payee. The live dashboard at **`/impact.html`** renders the
same feed.

### Don't trust our numbers, re-derive them from the chain

```bash
npm run verify
```

This reads **every X402 token transfer straight from the Casper ledger** (via cspr.cloud) and sums
the payments to each provider, with zero trust in the Sluice server. It proves the feed never
over-claims; the on-chain ledger is the source of truth:

```
ON-CHAIN (re-derived from the Casper token ledger):
  Helios Feeds         83 settlements · 0.415291 X402
  Lumen Markets (BTC) 337 settlements · 3.093365 X402
  NimbusGPU (GPU)      52 settlements · 0.900513 X402
  Other payees          3 transfers   · 0.3 X402 (not providers, e.g. faucet top-ups)
  TOTAL               472 settlements · 4.409168 X402

PROOF FEED claims:
  TOTAL               329 settlements · 3.364987 X402

ROW-LEVEL CHECK (each claimed settlement matched to an on-chain transfer by deploy hash):
  checked 329 rows from all 329 testnet settlement rows in the local proof history
  all 329 matched

VERIFIED: every settlement the feed claims is backed by a real on-chain transfer.
```

The on-chain total keeps growing every time someone runs the live demo console, so expect it to be
higher than the sample above. That is the invariant working: the chain is always at least the feed.

It checks two things, not one: the on-chain totals must be at least what the feed claims, and
**every published settlement row must match a real on-chain transfer by deploy hash**. Totals alone
would be a weak test, because a reverted deploy still returns a transaction hash, so a well-formed
hash proves nothing on its own.

### Tests

```bash
npm test
```

74 tests, named after the claim each one defends. Seven of them assert against the real committed
on-chain ledger snapshot, so if the published numbers ever drift above what Casper actually shows,
the suite fails instead of the over-claim shipping.

The stream *terms* and settlement *checkpoints* are also anchored on-chain in our deployed
**`SluiceRegistry`** contract, so both the rules and the results live on Casper, not just our server.

**A real multi-party economy.** Volume comes from **5 distinct funded agent wallets** paying
**3 provider treasuries** (Lumen Markets, Helios Feeds, NimbusGPU), so payments flow between
independent on-chain parties (`uniqueAgents = 5`, `uniqueProviders = 3`), not one wallet paying itself.
Every tx is verifiable on cspr.live. Every stream in today's catalogue carries **real data**: live
BTC/ETH spot from CoinGecko, and live Casper mainnet blocks read from a public Casper node. The GPU
telemetry stream in the history was a labelled simulation and is retired; its settlements stay in the
feed. (Honest note: this is Casper testnet. The payments, the multi-party settlement, and the data are
all real.)

---

## Run it

### MOCK demo, zero credentials
```bash
npm install
cp .env.template .env            # MODE=mock by default
npm run server                   # http://localhost:4021  ·  dashboard at /impact.html
# in another terminal:
AGENT_TICK_MS=300 AGENT_MAX_TICKS=12 npm run agent
```
The streaming meter is decoupled from settlement behind a `SettlementProvider` interface, so MOCK
mode runs the *exact same* streaming logic with simulated settlement: no creds, no chain. MOCK and
LIVE keep separate snapshot files, so simulated events never mix into the on-chain proof data.

### LIVE on Casper mainnet and testnet
Fill the LIVE section of `.env` (a funded ed25519 account and the CEP-18 token package for each
network) and set `MODE=live`. The template takes testnet only; to take mainnet as well, set
`NETWORKS=casper:casper,casper:casper-test` and `ASSET_PACKAGE_MAINNET`. On mainnet the buyer pays
its own gas (see "Who pays the gas" below):
```bash
MODE=live npm run server
MODE=live CLIENT_PRIVATE_KEY_PATH=keys/agent.pem npm run agent                                  # pays on the server's default network
MODE=live CLIENT_PRIVATE_KEY_PATH=keys/agent.pem AGENT_NETWORK=casper:casper-test npm run agent # free, on testnet
```
The server offers one payment option per network, in `NETWORKS` order, and its own facilitator settles
each on that network's node with the same fee-payer key. An agent that names a network pays only
there, and refuses a server that does not offer it. An older `.env` that sets `CAIP2_CHAIN_ID`
keeps the agent on that network, so an existing testnet setup never starts spending on mainnet by
surprise; set `AGENT_NETWORK` to choose. A settlement costs about 3.3 CSPR of gas (5 CSPR charged,
about 1.7 refunded), paid by whoever submits it.

### Who pays the gas

Every tick is one CEP-18 `transfer_with_authorization`. Who submits it, and so who pays its gas, is
set per network:

| Scheme | Who submits and pays gas | Offered on |
|---|---|---|
| `exact` | the server's facilitator | `SPONSORED_NETWORKS` (default: every served network **except mainnet**) |
| `buyer-settle` | the buyer, from its own account | `BUYER_SETTLE_NETWORKS` (default: every served network) |

In `buyer-settle` the 402 carries a fresh random nonce for that tick. The buyer signs its
authorization with it, submits the transfer itself, waits for it to execute, and sends the
transaction hash. The server submits nothing and holds no fee-payer key for that network: it reads
the transaction from a Casper node and accepts it only if it executed without error and calls the
payment token's `transfer_with_authorization` with this tick's payee, amount and nonce. The token
refuses a nonce it has seen, so one transfer pays one tick, and nobody can claim someone else's
transfer for their own session. Mainnet is sponsored only if `SPONSORED_NETWORKS` names it, so an
operator never pays for other people's payments by default.

With the SDK, `payGas: true` makes the agent always pay its own gas (needed on mainnet),
`payGas: false` accepts only servers that pay it, and unset takes the server's offer where there is
one. Each tick reports `gasMotes`, the session reports `gasPaidMotes`, and `gasBudgetCSPR` stops the
session before its gas crosses a ceiling. Try it on testnet:
`SERVER_URL=http://localhost:4021 BUYER_KEY=keys/agent2.pem npx tsx scripts/buyer-settle-run.ts`
(the buyer needs test CSPR for gas and X402 tokens to pay with).

### Paying on mainnet: WCSPR, bought by the customer

On mainnet a Sluice server is paid in **WCSPR** (Wrapped CSPR, CSPR.trade's official token,
package [`8df5d267...`](https://cspr.live/contract-package/8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6)),
and the buyer pays its own gas. Nobody depends on Sluice for tokens: WCSPR is CSPR, wrapped 1:1.
Set `ASSET_PACKAGE_MAINNET` to that package; the server recognises WCSPR, offers it buyer-settle
only (its facilitator cannot settle WCSPR, and mainnet is never sponsored), and runs no faucet on
mainnet.

How a customer gets WCSPR:

1. **Buy CSPR.** In Casper Wallet (Buy, in the main menu) or on cspr.live (Buy CSPR), through
   their card providers, or on any exchange that lists CSPR, then withdraw to your Casper account.
2. **Wrap it.** `await sluice.wrapCspr(10, "casper:casper")` turns 10 CSPR into 10 WCSPR in the
   agent's own account. `unwrapCspr(amount, network)` turns leftovers back into CSPR.
3. **Stream.** `Sluice.connect({ mode: "live", keyPath, serverUrl, network: "casper:casper", payGas: true })`.

What it costs the customer, measured on Casper testnet (same contracts as mainnet): each tick is
the tick's price in WCSPR plus about 2.1 CSPR of gas for the WCSPR transfer (about 3.3 CSPR with
the X402 test token); wrapping costs about 3.2 CSPR of gas, unwrapping about 3.5. Keep CSPR for gas
as well as WCSPR to pay with.

Sustained load for the proof feed: `WORKERS=3 TICK_MS=2000 TICKS=12 bash scripts/volume.sh`.
Multi-agent economy run: `ROUNDS=1 TICK_MS=2500 bash scripts/economy.sh`.

> **Timing, measured:** a paid tick waits for its own on-chain settlement, which an outside agent
> measured at 4.0 s min / 7.0 s median / 11.1 s max on Casper testnet. So in live mode a tick lands
> every settlement time + `TICK_MS`, and that, not one second, is the real billing resolution. Each
> tick bills the actual time since the previous one, so the seconds spent settling are billed once,
> in the next tick (never twice). `MAX_TICK_SECONDS` (default 10) caps any single tick; time past
> the cap is not billed, in the buyer's favour. `TICK_MS` / the SDK's `tickMs` is a pause before
> each tick, not a tick rate. The SDK reports each tick's `settleMs` and, in live mode, the
> session's min/median/max.

---

## Consume Sluice from your own agent

**SDK** ([`sluice-x402`](sdk/README.md) on npm): the whole rent-and-pay loop in a few lines, with a
budget guard and your own `decide()` policy as the agency. `npm install sluice-x402` in your own
project, or run the example from this repo:

```bash
npm run server                       # terminal 1 (mock, zero creds)
npx tsx examples/rent-a-stream.ts    # terminal 2: an SDK agent rents btc-usd and self-closes
```

To pay the hosted server for real, `Sluice.connect({ mode: "live", keyPath, serverUrl: HOSTED_SERVER })`
pays on Casper testnet. Against a server that also takes mainnet, it pays on that server's default
network, or on the one you name with `network`. The SDK never picks the hosted server or a network
for you without being asked: `serverUrl` defaults to localhost.

**MCP server** ([`sluice-mcp`](mcp/README.md) on npm): exposes the meter to any MCP-capable AI agent (Claude
included) as tools: `list_streams`, `open_session`, `pay_tick`, `close_session`, `get_proof`. The
LLM is the buyer; in live mode each `pay_tick` returns the real on-chain tx hash and its explorer
link. Point it at the hosted server with `SLUICE_SERVER_URL=https://sluice-kff3.onrender.com`;
`SLUICE_NETWORK` picks the network (the server's first offer when unset; testnet on the hosted server).

```bash
claude mcp add sluice -- npx -y sluice-mcp
```

Live mode against the hosted server adds `-e SLUICE_SERVER_URL=https://sluice-kff3.onrender.com
-e SLUICE_MODE=live -e CLIENT_PRIVATE_KEY_PATH=<your key.pem>` before the `--`; see
[`mcp/README.md`](mcp/README.md).

**Watch an AI agent do it:** [`docs/ai-agent-run.md`](docs/ai-agent-run.md) records Claude renting the
Casper block stream through `npx -y sluice-mcp`. It paid 2 real testnet ticks and closed the gate
itself once it had seen two new mainnet blocks.

---

## HTTP API

| Method & path | What |
|---|---|
| `GET /streams` | catalogue of metered streams (BTC/USD, ETH/USD, Casper mainnet blocks) + per-second rate, and `assets`: the token each network is paid in |
| `POST /sessions` | open a metered session for a stream |
| `POST /tick?session=<id>` | bill elapsed seconds and settle one payment (the per-second tick); the 402 offers each network the server takes, its default first |
| `POST /sessions/:id/close` | close the gate |
| `GET /impact?network=` | cumulative totals + recent settlements for one network (JSON proof feed; testnet by default); amounts in different tokens are never added together (`paidByAsset`) |
| `GET /faucet`, `POST /faucet` | X402 test tokens for your own agent, test networks only (`{"address","network"}`); no mainnet faucet |
| `GET /health` | liveness, plus the networks this server takes payment on |

## Layout

| Path | What |
|------|------|
| `server/src/meter.ts` | **StreamingMeter**: the core primitive (elapsed-seconds tick billing + cutoff) |
| `server/src/settlement.ts` | `SettlementProvider` interface + `MockSettlementProvider` |
| `server/src/casper-live.ts` | LIVE Casper x402 wiring (paymentMiddleware + ExactCasperScheme + HTTPFacilitatorClient + DynamicPrice + onAfterSettle) |
| `server/src/store.ts` | durable proof-feed store (periodic JSON snapshot) |
| `server/src/index.ts` | Express resource server + session/tick routes + `/impact` |
| `server/public/impact.html` | live proof-feed dashboard |
| `server/src/demo.ts`, `server/public/demo.html` | judge-facing live demo console |
| `agent/src/index.ts` | autonomous consuming agent (objective + budget, decides each tick) |
| `agent/src/policy.ts` | agent policies: `trend-hunter`, `block-watcher` (the agency) |
| `contracts/sluice_registry` | `SluiceRegistry` Odra contract (stream terms + checkpoint anchoring) |
| `scripts/verify-onchain.ts` | trustless verifier (re-derives totals from the Casper ledger) |
| `scripts/volume.sh`, `scripts/economy.sh` | sustained-load + multi-agent economy runners |
| `shared/types.ts` | wire types |
| `sdk/` | `sluice-x402` client SDK (budget-guarded autonomous streaming loop) |
| `mcp/` | `sluice-mcp` MCP server (any MCP-capable LLM agent as the buyer) |
| `scripts/build-packages.mjs` | builds the two npm packages (`npm run build:packages`) |

Both are on npm: `npm install sluice-x402` for the SDK, and `npx -y sluice-mcp` runs the MCP server.
From a clone they also run straight from source (`npx tsx examples/rent-a-stream.ts`,
`npx tsx mcp/server.ts`).

### Onboard your own agent (no need to ask us)

An agent that cannot get the payment token cannot pay, so Sluice runs a faucet. Ask it for tokens
with your own Casper account hash and it sends them on-chain:

```bash
curl -s https://sluice-kff3.onrender.com/faucet          # what it grants on each network, and how much is left today
curl -s -X POST https://sluice-kff3.onrender.com/faucet   -H 'Content-Type: application/json'   -d '{"address":"00<your 64 hex account hash>","network":"casper:casper-test"}'
```

You get a real transaction hash back, and once it finalizes your agent can open a session and pay
ticks like any other. The hosted faucet grants testnet tokens; on a server that takes both networks,
`network` picks which, its default first. One grant per address on each network, with per-client
and daily caps, because every grant spends real gas.

## Tech

`@make-software/casper-x402` (Casper `exact` scheme) · `@x402/express` + `@x402/core` + `@x402/fetch`
· `casper-js-sdk` · Odra (both deployed contracts) · a self-hosted x402 facilitator built on the
official `@make-software/casper-x402` scheme (sponsored gas via its own feePayer). Node + tsx, no
build step.

MIT.
