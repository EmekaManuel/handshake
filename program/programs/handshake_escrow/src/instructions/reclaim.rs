use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use super::payout::pay_out_and_close_vault;
use crate::error::EscrowError;
use crate::events::Reclaimed;
use crate::state::{Trade, TRADE_SEED, VAULT_SEED};

#[derive(Accounts)]
pub struct Reclaim<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,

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

    #[account(
        init_if_needed,
        payer = seller,
        associated_token::mint = mint,
        associated_token::authority = seller,
        associated_token::token_program = token_program,
    )]
    pub seller_token: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_reclaim(ctx: Context<Reclaim>) -> Result<()> {
    let a = &ctx.accounts;
    require!(Clock::get()?.unix_timestamp > a.trade.expiry_ts, EscrowError::NotExpired);
    let amount = pay_out_and_close_vault(
        &a.token_program,
        &a.trade,
        &a.vault,
        &a.mint,
        &a.seller_token,
        &a.seller.to_account_info(),
    )?;
    emit!(Reclaimed {
        trade: a.trade.key(),
        seller: a.trade.seller,
        buyer: a.trade.buyer,
        mint: a.trade.mint,
        amount,
    });
    Ok(())
}
