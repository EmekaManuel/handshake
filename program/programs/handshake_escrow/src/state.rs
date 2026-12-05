use anchor_lang::prelude::*;

pub const TRADE_SEED: &[u8] = b"trade";
pub const VAULT_SEED: &[u8] = b"vault";

pub const MIN_EXPIRY_SECS: i64 = 300;
pub const MAX_EXPIRY_SECS: i64 = 86_400;

/// One escrowed trade. PDA seeds: [b"trade", seller, trade_id.to_le_bytes()].
/// The tokens sit in a vault token account owned by this PDA (seeds: [b"vault", trade]).
#[account]
#[derive(InitSpace)]
pub struct Trade {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub expiry_ts: i64,
    pub trade_id: u64,
    pub bump: u8,
}
