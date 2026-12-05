use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    close_account, transfer_checked, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::state::{Trade, TRADE_SEED};

/// Moves everything in the vault to `to`, then closes the vault (rent goes to `rent_to`).
/// The Trade PDA signs for the vault. Returns the amount moved.
///
/// Moves the vault's actual balance rather than `trade.amount`, so mints with transfer
/// fees (Token-2022) can't leave tokens stuck.
/// The Trade account itself is closed by the caller's `close = seller` constraint.
pub fn pay_out_and_close_vault<'info>(
    token_program: &Interface<'info, TokenInterface>,
    trade: &Account<'info, Trade>,
    vault: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    to: &InterfaceAccount<'info, TokenAccount>,
    rent_to: &AccountInfo<'info>,
) -> Result<u64> {
    let amount = vault.amount;
    let seller = trade.seller;
    let trade_id = trade.trade_id.to_le_bytes();
    let bump = [trade.bump];
    let seeds: &[&[u8]] = &[TRADE_SEED, seller.as_ref(), &trade_id, &bump];
    let signer = &[seeds];

    transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: vault.to_account_info(),
                mint: mint.to_account_info(),
                to: to.to_account_info(),
                authority: trade.to_account_info(),
            },
            signer,
        ),
        amount,
        mint.decimals,
    )?;

    close_account(CpiContext::new_with_signer(
        token_program.key(),
        CloseAccount {
            account: vault.to_account_info(),
            destination: rent_to.clone(),
            authority: trade.to_account_info(),
        },
        signer,
    ))?;

    Ok(amount)
}
