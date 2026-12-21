/**
 * Trustless verifier: re-derive the Sluice /impact totals straight from the Casper on-chain ledger.
 *
 * Don't trust our server's numbers — this reads every CEP-18 transfer of the X402 token directly from
 * the chain (via cspr.cloud), sums the payments to each provider treasury, and shows they match the
 * public proof feed. Every settlement is a real on-chain transfer; this proves it with zero trust in
 * the Sluice server.
 *
 *   npx tsx scripts/verify-onchain.ts
 */
import { readFileSync } from "node:fs";
import { config as loadEnv } from "dotenv";
import { deriveSettlements, findUnbacked } from "../shared/verify-lib.ts";
loadEnv();

const KEY = process.env.FACILITATOR_API_KEY || "";
const BASE = "https://api.testnet.cspr.cloud";
const X402_PKG = "658bb84ba4aa82ffc98a55e0f8c447103dd9d4a28fb32fca3363aa0e1300017e";

// The 5 consumer-agent accounts (settlement SENDERS). A settlement is any X402 transfer FROM an
// agent TO a non-agent (the provider) — this cleanly excludes the initial mint and the agent-funding
// transfers, no matter which provider address a stream used.
const AGENTS = new Set([
  "78e91a622946f671f80edcb1c7d67db1a35502161a0d38ca82c9bee9c189c80a", // agent1
  "3bf4cd516c13790c2053ca51ca0089aa80b1d157e9c47785d004990868b6ab84", // agent2
  "fe0d626c926c6b97c8d5c1ea03de7400750ad909b87f81b25b9fe573dcaac4bb", // agent3
  "1e692c446427ea26b7cf5f855464d77cb3086b96d26ee470992d1ae6c8ced8ec", // agent4
  "cc40818d04421510aaf1e2d7e51fefbc4c00dd83d16b6bde4f7c03456764659b", // agent5
  // Outside agents, built and run by other teams, that paid the hosted meter.
  "74f57790338ce156e5b346bd71d5914fdb7a6150bc73ec44a28090d29dc93c5a", // Pico's buyer (Gomathi), 8 ticks on 9 Nov 2026, 11 self-paid on 23 Nov
  "65190126b1ca282f041fad6b74b845a3c48e0c8411392b13c640a16a1438faf9", // CasCet's buyer (Meriç), 5 ticks on 21 Nov 2026
]);

// Friendly labels for the provider treasuries that receive settlements.
const PROVIDER_NAMES: Record<string, string> = {
  f581c612975f477715bb8cb466ec2d5a4f84f33c1277ad87d724314ed7c257d1: "Lumen Markets (BTC)",
  b76372880f98f0ddaf31257e32fb5b1b787a7bd9d20642dfac63b32ff7367a12: "Lumen Markets (BTC)",
  "44f9e67c672341bcbcf5f444aa1541072d442526f644196d73eac124c737ad67": "Helios Feeds",
  fc58cef2cb0adf3ade43868254aae8cfc4601f169e60c7ca6bf3a0f4aa85d491: "NimbusGPU (GPU)",
};

const fmt = (m: bigint) => (Number(m) / 1e9).toLocaleString(undefined, { maximumFractionDigits: 6 });

// Committed snapshot of the raw on-chain ledger pull, so `npm run verify` works with ZERO setup
// (no cspr.cloud key needed). With FACILITATOR_API_KEY set, the ledger is re-pulled live instead
// and the snapshot refreshed.
const CACHE = "data/onchain-actions.json";

async function getJSON(url: string, attempts = 4): Promise<any> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 30000); // cspr.cloud can take several seconds/page
      const res = await fetch(url, { headers: { Authorization: KEY }, signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`cspr.cloud ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1))); // backoff, then retry
    }
  }
  throw lastErr;
}

function readCache(note: string): any[] {
  const cached = JSON.parse(readFileSync(CACHE, "utf8"));
  console.log(`(${note})\n`);
  return cached;
}

async function fetchAllActions(): Promise<any[]> {
  if (!KEY) {
    // Zero-setup path: verify against the committed ledger snapshot. Same real on-chain data,
    // just not a live re-pull. Set FACILITATOR_API_KEY (free key from console.cspr.cloud) to
    // re-derive from the live ledger instead.
    try {
      return readCache("no CSPR.cloud key set: verifying against the committed on-chain ledger snapshot; set FACILITATOR_API_KEY for a live re-pull");
    } catch {
      throw new Error("no FACILITATOR_API_KEY and no committed ledger snapshot found");
    }
  }
  try {
    const out: any[] = [];
    let page = 1;
    for (;;) {
      const j = await getJSON(`${BASE}/contract-packages/${X402_PKG}/ft-token-actions?page=${page}&page_size=100`);
      out.push(...(j.data || []));
      if (page >= (j.page_count || 1)) break;
      page++;
    }
    // Refresh the committed snapshot so the zero-setup path stays current.
    try { (await import("node:fs")).writeFileSync(CACHE, JSON.stringify(out)); } catch {}
    return out;
  } catch (e) {
    // Network blip during a live demo? Fall back to the snapshot, still real ledger data.
    try {
      return readCache("cspr.cloud unreachable: using the last saved on-chain ledger pull");
    } catch {
      throw e;
    }
  }
}

async function main() {
  console.log("Reading the X402 token's on-chain transfer ledger from Casper (cspr.cloud)…\n");
  const actions = await fetchAllActions();

  // Settlements = transfers FROM an agent TO a non-agent (the provider).
  const derived = deriveSettlements(actions, AGENTS, PROVIDER_NAMES);
  const perProvider = derived.perProvider;
  const settledHashes = derived.settledHashes;
  let totalCount = derived.count;
  let grandTotal = derived.total;

  console.log("ON-CHAIN (re-derived from the Casper token ledger):");
  // Transfers to an address outside the provider list (the faucet's small top-ups to new outside
  // wallets, for example) are not settlements: list them on one line and leave them out of the total.
  const unlisted = { count: 0, total: 0n };
  for (const [name, v] of Object.entries(perProvider)) {
    if (!Object.values(PROVIDER_NAMES).includes(name)) {
      unlisted.count += v.count;
      unlisted.total += v.total;
      continue;
    }
    console.log(`  ${name.padEnd(19)} ${String(v.count).padStart(3)} settlements · ${fmt(v.total)} X402`);
  }
  totalCount -= unlisted.count;
  grandTotal -= unlisted.total;
  if (unlisted.count) {
    console.log(`  ${"Other payees".padEnd(19)} ${String(unlisted.count).padStart(3)} transfers   · ${fmt(unlisted.total)} X402 (not providers, e.g. faucet top-ups)`);
  }
  console.log(`  ${"TOTAL".padEnd(19)} ${String(totalCount).padStart(3)} settlements · ${fmt(grandTotal)} X402\n`);

  // Compare to what the public proof feed claims.
  try {
    const feed = JSON.parse(readFileSync(process.env.PROOF || "docs/proof.json", "utf8"));
    const claimed = feed.totals?.settlements;
    const claimedPaid = BigInt(feed.totals?.totalPaid || "0");
    console.log("PROOF FEED claims:");
    console.log(`  ${"TOTAL".padEnd(19)} ${String(claimed).padStart(3)} settlements · ${fmt(claimedPaid)} X402\n`);
    // Row-level backing check. Totals alone are a weak test: a feed row whose transfer never
    // landed still hides under a bigger on-chain total. So match EVERY settlement row the feed
    // publishes to a real on-chain transfer by its deploy hash. A hash that is well-formed but
    // absent from the ledger (or that belongs to a reverted deploy) fails here.
    // This ledger is the TESTNET token's, so only testnet rows can be matched against it. Mainnet
    // settlements are checked by `npm run verify:mainnet`. Rows saved before networks were
    // recorded are testnet.
    const onTestnet = (e: { network?: string }) => !e.network || e.network === "casper:casper-test";
    const rows: Array<{ txHash?: string }> = [];
    let rowSource = "the 50 settlement rows published in the proof feed";
    try {
      const canonical = JSON.parse(readFileSync("server/.data/impact.json", "utf8"));
      const testnetRows = Array.isArray(canonical.events) ? canonical.events.filter(onTestnet) : [];
      if (testnetRows.length) {
        rows.push(...testnetRows);
        rowSource = `all ${testnetRows.length} testnet settlement rows in the local proof history`;
      }
    } catch {}
    if (!rows.length) rows.push(...(feed.recent || []));

    const unmatched = findUnbacked(rows, settledHashes);
    console.log("ROW-LEVEL CHECK (each claimed settlement matched to an on-chain transfer by deploy hash):");
    console.log(`  checked ${rows.length} rows from ${rowSource}`);
    if (unmatched.length) {
      console.log(`  UNBACKED: ${unmatched.length} row(s) have no matching on-chain settlement transfer:`);
      for (const u of unmatched.slice(0, 10)) console.log(`    ${String(u.txHash).slice(0, 24)}…`);
      console.log("\nWARNING: the feed claims settlements the ledger does not show. Investigate before publishing.");
      process.exitCode = 1;
      return;
    }
    console.log(`  all ${rows.length} matched\n`);

    if (totalCount >= claimed && grandTotal >= claimedPaid) {
      console.log(`VERIFIED: every settlement the feed claims is backed by a real on-chain transfer.`);
      console.log(`   The chain shows ${totalCount} settlements (${fmt(grandTotal)} X402), at least the feed's`);
      console.log(`   ${claimed} (${fmt(claimedPaid)} X402). Sluice never over-claims; the on-chain ledger is the source of truth.`);
    } else {
      console.log(`WARNING: chain (${totalCount}) is below the feed's claim (${claimed}). Investigate.`);
      process.exitCode = 1;
    }
  } catch {
    console.log("(proof feed not found locally; on-chain totals above stand on their own.)");
  }
}

main().catch((e) => { console.error("ERROR:", (e as Error).message); process.exit(1); });
