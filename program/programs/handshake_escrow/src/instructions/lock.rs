use anchor_lang::prelude::*;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::error::EscrowError;
use crate::events::Locked;
use crate::state::{Trade, MAX_EXPIRY_SECS, MIN_EXPIRY_SECS, TRADE_SEED, VAULT_SEED};

#[derive(Accounts)]
#[instruction(trade_id: u64)]
pub struct Lock<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,

    /// CHECK: only the address is stored. The buyer does not sign to lock.
    pub buyer: UncheckedAccount<'info>,

    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = seller,
        token::token_program = token_program,
    )]
    pub seller_token: InterfaceAccount<'info, TokenAccount>,

    #[account(
        init,
        payer = seller,
        space = 8 + Trade::INIT_SPACE,
        seeds = [TRADE_SEED, seller.key().as_ref(), &trade_id.to_le_bytes()],
        bump,
    )]
    pub trade: Account<'info, Trade>,

    #[account(
        init,
        payer = seller,
        seeds = [VAULT_SEED, trade.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = trade,
        token::token_program = token_program,
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_lock(ctx: Context<Lock>, trade_id: u64, amount: u64, expiry_secs: i64) -> Result<()> {
    require!(amount > 0, EscrowError::InvalidAmount);
    require!(
        (MIN_EXPIRY_SECS..=MAX_EXPIRY_SECS).contains(&expiry_secs),
        EscrowError::InvalidExpiry
    );

    let expiry_ts = Clock::get()?
        .unix_timestamp
        .checked_add(expiry_secs)
        .ok_or(EscrowError::InvalidExpiry)?;

    let trade = &mut ctx.accounts.trade;
    trade.seller = ctx.accounts.seller.key();
    trade.buyer = ctx.accounts.buyer.key();
    trade.mint = ctx.accounts.mint.key();
    trade.amount = amount;
    trade.expiry_ts = expiry_ts;
    trade.trade_id = trade_id;
    trade.bump = ctx.bumps.trade;

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.seller_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.seller.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.mint.decimals,
    )?;

    emit!(Locked {
        trade: trade.key(),
        seller: trade.seller,
        buyer: trade.buyer,
        mint: trade.mint,
        amount,
        expiry_ts,
        trade_id,
    });
    Ok(())
}
