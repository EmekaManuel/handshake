pub mod error;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use instructions::*;

declare_id!("EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh");

#[program]
pub mod handshake_escrow {
    use super::*;

    /// Seller locks `amount` tokens in a vault for `expiry_secs` seconds.
    pub fn lock(ctx: Context<Lock>, trade_id: u64, amount: u64, expiry_secs: i64) -> Result<()> {
        instructions::lock::handle_lock(ctx, trade_id, amount, expiry_secs)
    }

    /// Seller releases the tokens to the buyer. Closes the vault and the trade.
    pub fn release(ctx: Context<Release>) -> Result<()> {
        instructions::release::handle_release(ctx)
    }

    /// Buyer walks away. The tokens go back to the seller.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        instructions::cancel::handle_cancel(ctx)
    }

    /// Seller takes the tokens back after the trade has expired.
    pub fn reclaim(ctx: Context<Reclaim>) -> Result<()> {
        instructions::reclaim::handle_reclaim(ctx)
    }
}
