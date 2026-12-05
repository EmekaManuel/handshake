import * as anchor from "@anchor-lang/core";
import { Program, BN } from "@anchor-lang/core";
import {
  createMint,
  createAssociatedTokenAccount,
  getAccount,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { expect } from "chai";
import { HandshakeEscrow } from "../target/types/handshake_escrow";

const DECIMALS = 6;
const ONE = 10 ** DECIMALS; // 1 token
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("handshake_escrow", () => {
  // Everything runs at "confirmed" so blockhashes, simulation and reads agree with each other.
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(
    new Connection(env.connection.rpcEndpoint, "confirmed"),
    env.wallet,
    { commitment: "confirmed", preflightCommitment: "confirmed" },
  );
  anchor.setProvider(provider);
  const program = anchor.workspace.handshakeEscrow as Program<HandshakeEscrow>;
  const conn = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  const seller = Keypair.generate();
  const buyer = Keypair.generate();
  const attacker = Keypair.generate();
  let mint: PublicKey;
  let sellerAta: PublicKey;
  let nextId = Date.now(); // unique per run, so reruns on devnet never collide

  const tradePda = (id: number, sellerKey = seller.publicKey) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("trade"), sellerKey.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)],
      program.programId,
    )[0];
  const vaultPda = (trade: PublicKey) =>
    PublicKey.findProgramAddressSync([Buffer.from("vault"), trade.toBuffer()], program.programId)[0];

  const bal = async (ata: PublicKey) => Number((await getAccount(conn, ata)).amount);
  const exists = async (k: PublicKey) => (await conn.getAccountInfo(k, "confirmed")) !== null;

  /** The error code of a failed transaction, e.g. "NotSeller". */
  async function codeOf(p: Promise<unknown>): Promise<string> {
    try {
      await p;
    } catch (e: any) {
      const code = e?.error?.errorCode?.code ?? e?.errorCode?.code;
      if (code) return code;
      throw new Error(`failed without an Anchor error code: ${e?.message ?? e}`);
    }
    throw new Error("expected the transaction to fail, but it succeeded");
  }

  async function eventsOf(sig: string): Promise<{ name: string; data: any }[]> {
    const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const parser = new anchor.EventParser(program.programId, program.coder);
    return [...parser.parseLogs(tx!.meta!.logMessages!)];
  }

  /** Lock `amount` base units from the seller. Returns the PDAs and the signature. */
  async function lock(amount: number, expirySecs = 600, id = nextId++) {
    const trade = tradePda(id);
    const vault = vaultPda(trade);
    const sig = await program.methods
      .lock(new BN(id), new BN(amount), new BN(expirySecs))
      .accountsPartial({
        seller: seller.publicKey,
        buyer: buyer.publicKey,
        mint,
        sellerToken: sellerAta,
        trade,
        vault,
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([seller])
      .rpc({ commitment: "confirmed" });
    return { id, trade, vault, sig };
  }

  const release = (trade: PublicKey, vault: PublicKey, signer: Keypair) =>
    program.methods
      .release()
      .accountsPartial({
        seller: signer.publicKey,
        buyer: buyer.publicKey,
        mint,
        trade,
        vault,
        buyerToken: getAssociatedTokenAddressSync(mint, buyer.publicKey),
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
        associatedTokenProgram: anchor.utils.token.ASSOCIATED_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([signer])
      .rpc({ commitment: "confirmed" });

  const cancel = (trade: PublicKey, vault: PublicKey, signer: Keypair) =>
    program.methods
      .cancel()
      .accountsPartial({
        buyer: signer.publicKey,
        seller: seller.publicKey,
        mint,
        trade,
        vault,
        sellerToken: sellerAta,
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
        associatedTokenProgram: anchor.utils.token.ASSOCIATED_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([signer])
      .rpc({ commitment: "confirmed" });

  const reclaim = (trade: PublicKey, vault: PublicKey, signer: Keypair) =>
    program.methods
      .reclaim()
      .accountsPartial({
        seller: signer.publicKey,
        mint,
        trade,
        vault,
        sellerToken: getAssociatedTokenAddressSync(mint, signer.publicKey),
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
        associatedTokenProgram: anchor.utils.token.ASSOCIATED_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([signer])
      .rpc({ commitment: "confirmed" });

  // The trade used for the "reclaim after expiry" test is locked first (shortest expiry, 300 s)
  // so that its clock runs while the other tests execute.
  let expiring: { id: number; trade: PublicKey; vault: PublicKey; expiryTs: number };

  before(async () => {
    // A local validator hands out SOL freely; devnet's faucet is rate limited, so there we use what the wallet has.
    if (/localhost|127\.0\.0\.1/.test(conn.rpcEndpoint) && (await conn.getBalance(payer.publicKey)) < 5 * LAMPORTS_PER_SOL) {
      await conn.confirmTransaction(await conn.requestAirdrop(payer.publicKey, 10 * LAMPORTS_PER_SOL), "confirmed");
    }
    // Fund the actors from the provider wallet.
    const tx = new Transaction();
    for (const kp of [seller, buyer, attacker]) {
      tx.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: kp.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
    }
    await provider.sendAndConfirm(tx, [payer]);

    mint = await createMint(conn, payer, payer.publicKey, null, DECIMALS);
    sellerAta = await createAssociatedTokenAccount(conn, payer, mint, seller.publicKey);
    await mintTo(conn, payer, mint, sellerAta, payer, 1000 * ONE);

    const { id, trade, vault } = await lock(10 * ONE, 300);
    const t = await program.account.trade.fetch(trade);
    expiring = { id, trade, vault, expiryTs: t.expiryTs.toNumber() };
  });

  describe("lock", () => {
    it("moves tokens into the vault and records the trade", async () => {
      const before = await bal(sellerAta);
      const { trade, vault, id, sig } = await lock(25 * ONE, 900);

      expect(await bal(vault)).to.equal(25 * ONE);
      expect(await bal(sellerAta)).to.equal(before - 25 * ONE);

      const t = await program.account.trade.fetch(trade);
      expect(t.seller.toBase58()).to.equal(seller.publicKey.toBase58());
      expect(t.buyer.toBase58()).to.equal(buyer.publicKey.toBase58());
      expect(t.mint.toBase58()).to.equal(mint.toBase58());
      expect(t.amount.toNumber()).to.equal(25 * ONE);
      expect(t.tradeId.toNumber()).to.equal(id);
      const now = Math.floor(Date.now() / 1000);
      expect(t.expiryTs.toNumber()).to.be.within(now + 900 - 120, now + 900 + 120);

      const [ev] = await eventsOf(sig);
      expect(ev.name.toLowerCase()).to.equal("locked");
      expect(ev.data.amount.toNumber()).to.equal(25 * ONE);
      expect(ev.data.trade.toBase58()).to.equal(trade.toBase58());

      await cancel(trade, vault, buyer); // tidy up
    });

    it("rejects a zero amount (InvalidAmount)", async () => {
      expect(await codeOf(lock(0))).to.equal("InvalidAmount");
    });

    it("rejects expiry under 300 s and over 86400 s (InvalidExpiry)", async () => {
      expect(await codeOf(lock(ONE, 299))).to.equal("InvalidExpiry");
      expect(await codeOf(lock(ONE, 86_401))).to.equal("InvalidExpiry");
    });

    it("accepts the boundary values 300 s and 86400 s", async () => {
      for (const secs of [300, 86_400]) {
        const { trade, vault } = await lock(ONE, secs);
        await cancel(trade, vault, buyer);
      }
    });
  });

  describe("release", () => {
    it("pays the buyer, creates their token account, and closes the vault and trade", async () => {
      const { trade, vault } = await lock(40 * ONE);
      const sellerSolBefore = await conn.getBalance(seller.publicKey);

      const sig = await release(trade, vault, seller);

      const buyerAta = getAssociatedTokenAddressSync(mint, buyer.publicKey);
      expect(await bal(buyerAta)).to.equal(40 * ONE);
      expect(await exists(vault)).to.equal(false);
      expect(await exists(trade)).to.equal(false);
      // rent from the closed accounts came back to the seller (net of the buyer's new token account)
      expect(await conn.getBalance(seller.publicKey)).to.be.greaterThan(sellerSolBefore - 0.01 * LAMPORTS_PER_SOL);

      const [ev] = await eventsOf(sig);
      expect(ev.name.toLowerCase()).to.equal("released");
      expect(ev.data.amount.toNumber()).to.equal(40 * ONE);
    });

    it("fails when someone other than the seller signs (NotSeller)", async () => {
      const { trade, vault } = await lock(ONE);
      expect(await codeOf(release(trade, vault, attacker))).to.equal("NotSeller");
      expect(await exists(trade)).to.equal(true); // still locked
      await cancel(trade, vault, buyer);
    });

    it("fails when the buyer tries to release (NotSeller)", async () => {
      const { trade, vault } = await lock(ONE);
      expect(await codeOf(release(trade, vault, buyer))).to.equal("NotSeller");
      await cancel(trade, vault, buyer);
    });

    it("fails the second time: the accounts are closed", async () => {
      const { trade, vault } = await lock(ONE);
      await release(trade, vault, seller);
      expect(await codeOf(release(trade, vault, seller))).to.equal("AccountNotInitialized");
    });
  });

  describe("cancel", () => {
    it("returns the tokens to the seller and closes the vault and trade", async () => {
      const { trade, vault } = await lock(15 * ONE);
      const before = await bal(sellerAta);

      const sig = await cancel(trade, vault, buyer);

      expect(await bal(sellerAta)).to.equal(before + 15 * ONE);
      expect(await exists(vault)).to.equal(false);
      expect(await exists(trade)).to.equal(false);

      const [ev] = await eventsOf(sig);
      expect(ev.name.toLowerCase()).to.equal("cancelled");
      expect(ev.data.amount.toNumber()).to.equal(15 * ONE);
    });

    it("fails when someone other than the buyer signs (NotBuyer)", async () => {
      const { trade, vault } = await lock(ONE);
      expect(await codeOf(cancel(trade, vault, attacker))).to.equal("NotBuyer");
      expect(await codeOf(cancel(trade, vault, seller))).to.equal("NotBuyer"); // the seller can't cancel either
      expect(await exists(trade)).to.equal(true);
      await cancel(trade, vault, buyer);
    });

    it("fails after the trade was released (accounts closed)", async () => {
      const { trade, vault } = await lock(ONE);
      await release(trade, vault, seller);
      expect(await codeOf(cancel(trade, vault, buyer))).to.equal("AccountNotInitialized");
    });
  });

  describe("reclaim", () => {
    it("fails before expiry (NotExpired)", async () => {
      expect(await codeOf(reclaim(expiring.trade, expiring.vault, seller))).to.equal("NotExpired");
      expect(await exists(expiring.trade)).to.equal(true);
    });

    it("fails when someone other than the seller signs (NotSeller)", async () => {
      expect(await codeOf(reclaim(expiring.trade, expiring.vault, attacker))).to.equal("NotSeller");
    });

    it("lets the seller take the tokens back after expiry, and closes everything", async function () {
      // Wait on the cluster's own clock, which is what the program checks.
      for (;;) {
        const blockTime = await conn.getBlockTime(await conn.getSlot("confirmed"));
        if (blockTime !== null && blockTime > expiring.expiryTs + 1) break;
        await sleep(5_000);
      }
      const before = await bal(sellerAta);

      const sig = await reclaim(expiring.trade, expiring.vault, seller);

      expect(await bal(sellerAta)).to.equal(before + 10 * ONE);
      expect(await exists(expiring.vault)).to.equal(false);
      expect(await exists(expiring.trade)).to.equal(false);

      const [ev] = await eventsOf(sig);
      expect(ev.name.toLowerCase()).to.equal("reclaimed");
      expect(ev.data.amount.toNumber()).to.equal(10 * ONE);
    });

    it("cannot be done twice (accounts closed)", async () => {
      expect(await codeOf(reclaim(expiring.trade, expiring.vault, seller))).to.equal("AccountNotInitialized");
    });
  });
});
