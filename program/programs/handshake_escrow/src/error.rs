use anchor_lang::prelude::*;

#[error_code]
pub enum EscrowError {
    #[msg("Only the seller can do this")]
    NotSeller,
    #[msg("Only the buyer can do this")]
    NotBuyer,
    #[msg("The trade has not expired yet")]
    NotExpired,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Expiry must be between 300 and 86400 seconds")]
    InvalidExpiry,
}
