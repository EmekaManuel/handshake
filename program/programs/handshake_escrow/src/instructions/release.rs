use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use super::payout::pay_out_and_close_vault;
use crate::error::EscrowError;
use crate::events::Released;
use crate::state::{Trade, TRADE_SEED, VAULT_SEED};

#[derive(Accounts)]
pub struct Release<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,

    /// CHECK: must be the buyer recorded on the trade.
    #[account(address = trade.buyer)]
    pub buyer: UncheckedAccount<'info>,

    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        close = seller,
        has_one = seller @ EscrowError::NotSeller,
        has_one = mint,
        seeds = [TRADE_SEED, trade.seller.as_ref(), &trade.trade_id.to_le_bytes()],
        bump = trade.bump,
    )]
    pub trade: Account<'info, Trade>,

    #[account(
        mut,
        seeds = [VAULT_SEED, trade.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = trade,
        token::token_program = token_program,
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,

    /// The seller pays to create the buyer's token account if it doesn't exist yet.
    #[account(
        init_if_needed,
        payer = seller,
        associated_token::mint = mint,
        associated_token::authority = buyer,
        associated_token::token_program = token_program,
    )]
    pub buyer_token: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_release(ctx: Context<Release>) -> Result<()> {
    let a = &ctx.accounts;
    let amount = pay_out_and_close_vault(
        &a.token_program,
        &a.trade,
        &a.vault,
        &a.mint,
        &a.buyer_token,
        &a.seller.to_account_info(),
    )?;
    emit!(Released {
        trade: a.trade.key(),
        seller: a.trade.seller,
        buyer: a.trade.buyer,
        mint: a.trade.mint,
        amount,
    });
    Ok(())
}
