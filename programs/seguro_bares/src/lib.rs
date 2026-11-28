//! Seguro paramétrico para bares (Dev3pack Global Hackathon, Solana devnet).
//!
//! El bar paga una prima antes del partido y recibe un pago fijo en un token
//! SPL (stand-in de USDC en devnet) si el equipo local pierde.
//! Prima = pago * probabilidad_de_perder (precio de Polymarket, publicado por el
//! oráculo) * (1 + margen).
//!
//! MVP: la cuenta `oracle` del pool publica el precio y el resultado. Ver el
//! README para cómo reemplazarla por un feed de Switchboard.
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP");

pub const BPS: u64 = 10_000;
pub const MAX_MATCH_ID: usize = 48;
/// Precio mínimo de "pierde el local" (5%), para que un mercado delgado no
/// deje la prima casi en cero.
pub const MIN_PROB_BPS: u16 = 500;

#[program]
pub mod seguro_bares {
    use super::*;

    pub fn initialize_pool(ctx: Context<InitializePool>, margin_bps: u16, max_payout: u64) -> Result<()> {
        require!(margin_bps as u64 <= BPS, SeguroError::InvalidBps);
        require!(max_payout > 0, SeguroError::InvalidAmount);
        let pool = &mut ctx.accounts.pool;
        pool.authority = ctx.accounts.authority.key();
        pool.oracle = ctx.accounts.oracle.key();
        pool.mint = ctx.accounts.mint.key();
        pool.vault = ctx.accounts.vault.key();
        pool.margin_bps = margin_bps;
        pool.max_payout = max_payout;
        pool.total_liquidity = 0;
        pool.locked = 0;
        pool.bump = ctx.bumps.pool;
        pool.vault_bump = ctx.bumps.vault;
        Ok(())
    }

    /// Un proveedor de liquidez deposita tokens en la bóveda del pool.
    pub fn deposit_liquidity(ctx: Context<DepositLiquidity>, amount: u64) -> Result<()> {
        require!(amount > 0, SeguroError::InvalidAmount);
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.provider_token.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.provider.to_account_info(),
                },
            ),
            amount,
        )?;
        let pos = &mut ctx.accounts.position;
        pos.pool = ctx.accounts.pool.key();
        pos.provider = ctx.accounts.provider.key();
        pos.deposited = pos.deposited.checked_add(amount).ok_or(SeguroError::Overflow)?;
        let pool = &mut ctx.accounts.pool;
        pool.total_liquidity = pool.total_liquidity.checked_add(amount).ok_or(SeguroError::Overflow)?;
        emit!(LiquidityDeposited { provider: pos.provider, amount });
        Ok(())
    }

    /// El oráculo registra un partido con su hora de inicio y el precio inicial.
    pub fn create_match(ctx: Context<CreateMatch>, match_id: String, kickoff_ts: i64, lose_prob_bps: u16) -> Result<()> {
        require!(!match_id.is_empty() && match_id.len() <= MAX_MATCH_ID, SeguroError::InvalidMatchId);
        require!(lose_prob_bps as u64 <= BPS, SeguroError::InvalidBps);
        let now = Clock::get()?.unix_timestamp;
        let m = &mut ctx.accounts.match_account;
        m.pool = ctx.accounts.pool.key();
        m.match_id = match_id;
        m.kickoff_ts = kickoff_ts;
        m.lose_prob_bps = lose_prob_bps;
        m.price_updated_ts = now;
        m.status = MatchStatus::Open;
        m.local_lost = false;
        m.total_exposure = 0;
        m.bump = ctx.bumps.match_account;
        Ok(())
    }

    /// El oráculo actualiza el precio de "pierde el local" (leído de Polymarket).
    pub fn update_price(ctx: Context<OracleMatch>, lose_prob_bps: u16) -> Result<()> {
        require!(lose_prob_bps as u64 <= BPS, SeguroError::InvalidBps);
        let m = &mut ctx.accounts.match_account;
        require!(m.status == MatchStatus::Open, SeguroError::MatchSettled);
        m.lose_prob_bps = lose_prob_bps;
        m.price_updated_ts = Clock::get()?.unix_timestamp;
        Ok(())
    }

    /// El bar compra una póliza. La prima se calcula en cadena con el precio
    /// guardado; `max_premium` protege al bar si el precio se movió.
    pub fn buy_policy(ctx: Context<BuyPolicy>, payout: u64, max_premium: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let pool = &ctx.accounts.pool;
        let m = &ctx.accounts.match_account;
        require!(m.status == MatchStatus::Open, SeguroError::MatchSettled);
        require!(now < m.kickoff_ts, SeguroError::SalesClosed);
        require!(payout > 0 && payout <= pool.max_payout, SeguroError::InvalidAmount);
        let premium = compute_premium(payout, m.lose_prob_bps, pool.margin_bps)?;
        require!(premium <= max_premium, SeguroError::SlippageExceeded);
        let free = pool.total_liquidity.checked_sub(pool.locked).ok_or(SeguroError::Overflow)?;
        require!(free >= payout, SeguroError::InsufficientLiquidity);

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.buyer_token.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            premium,
        )?;

        let pool = &mut ctx.accounts.pool;
        pool.total_liquidity = pool.total_liquidity.checked_add(premium).ok_or(SeguroError::Overflow)?;
        pool.locked = pool.locked.checked_add(payout).ok_or(SeguroError::Overflow)?;
        let m = &mut ctx.accounts.match_account;
        m.total_exposure = m.total_exposure.checked_add(payout).ok_or(SeguroError::Overflow)?;
        let p = &mut ctx.accounts.policy;
        p.owner = ctx.accounts.buyer.key();
        p.match_account = m.key();
        p.payout = payout;
        p.premium = premium;
        p.claimed = false;
        p.bump = ctx.bumps.policy;
        emit!(PolicyBought { owner: p.owner, match_account: p.match_account, payout, premium });
        Ok(())
    }

    /// El oráculo fija el resultado después del inicio del partido.
    /// Si el local no perdió, se libera la liquidez bloqueada.
    pub fn settle_match(ctx: Context<OracleMatch>, local_lost: bool) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let m = &mut ctx.accounts.match_account;
        require!(m.status == MatchStatus::Open, SeguroError::MatchSettled);
        require!(now >= m.kickoff_ts, SeguroError::MatchNotStarted);
        m.status = MatchStatus::Settled;
        m.local_lost = local_lost;
        if !local_lost {
            let pool = &mut ctx.accounts.pool;
            pool.locked = pool.locked.checked_sub(m.total_exposure).ok_or(SeguroError::Overflow)?;
        }
        emit!(MatchSettledEvent { match_account: m.key(), local_lost });
        Ok(())
    }

    /// El bar reclama el pago si el local perdió. Una sola vez por póliza.
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let m = &ctx.accounts.match_account;
        require!(m.status == MatchStatus::Settled, SeguroError::MatchNotSettled);
        require!(m.local_lost, SeguroError::NoPayout);
        let payout = ctx.accounts.policy.payout;
        require!(!ctx.accounts.policy.claimed, SeguroError::AlreadyClaimed);

        let mint = ctx.accounts.pool.mint;
        let bump = [ctx.accounts.pool.bump];
        let seeds: &[&[u8]] = &[b"pool", mint.as_ref(), &bump];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.owner_token.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[seeds],
            ),
            payout,
        )?;
        ctx.accounts.policy.claimed = true;
        let pool = &mut ctx.accounts.pool;
        pool.locked = pool.locked.checked_sub(payout).ok_or(SeguroError::Overflow)?;
        pool.total_liquidity = pool.total_liquidity.checked_sub(payout).ok_or(SeguroError::Overflow)?;
        emit!(PayoutClaimed { owner: ctx.accounts.owner.key(), payout });
        Ok(())
    }
}

/// prima = pago * max(prob, 5%) * (1 + margen)
pub fn compute_premium(payout: u64, lose_prob_bps: u16, margin_bps: u16) -> Result<u64> {
    let prob = lose_prob_bps.max(MIN_PROB_BPS) as u128;
    let p = (payout as u128)
        .checked_mul(prob)
        .and_then(|v| v.checked_mul(BPS as u128 + margin_bps as u128))
        .ok_or(SeguroError::Overflow)?
        / (BPS as u128 * BPS as u128);
    u64::try_from(p).map_err(|_| error!(SeguroError::Overflow))
}

// ---------- Cuentas ----------

#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub authority: Pubkey,
    pub oracle: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub margin_bps: u16,
    pub max_payout: u64,
    pub total_liquidity: u64,
    pub locked: u64,
    pub bump: u8,
    pub vault_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct LpPosition {
    pub pool: Pubkey,
    pub provider: Pubkey,
    pub deposited: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MatchStatus {
    Open,
    Settled,
}

#[account]
#[derive(InitSpace)]
pub struct MatchAccount {
    pub pool: Pubkey,
    #[max_len(48)]
    pub match_id: String,
    pub kickoff_ts: i64,
    pub lose_prob_bps: u16,
    pub price_updated_ts: i64,
    pub status: MatchStatus,
    pub local_lost: bool,
    pub total_exposure: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Policy {
    pub owner: Pubkey,
    pub match_account: Pubkey,
    pub payout: u64,
    pub premium: u64,
    pub claimed: bool,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: solo se guarda la llave del oráculo.
    pub oracle: UncheckedAccount<'info>,
    pub mint: Account<'info, Mint>,
    #[account(init, payer = authority, space = 8 + Pool::INIT_SPACE, seeds = [b"pool", mint.key().as_ref()], bump)]
    pub pool: Account<'info, Pool>,
    #[account(init, payer = authority, seeds = [b"vault", pool.key().as_ref()], bump, token::mint = mint, token::authority = pool)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct DepositLiquidity<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,
    #[account(mut, has_one = vault)]
    pub pool: Account<'info, Pool>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = pool.mint, token::authority = provider)]
    pub provider_token: Account<'info, TokenAccount>,
    #[account(init_if_needed, payer = provider, space = 8 + LpPosition::INIT_SPACE, seeds = [b"lp", pool.key().as_ref(), provider.key().as_ref()], bump)]
    pub position: Account<'info, LpPosition>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: String)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub oracle: Signer<'info>,
    #[account(has_one = oracle @ SeguroError::Unauthorized)]
    pub pool: Account<'info, Pool>,
    #[account(init, payer = oracle, space = 8 + MatchAccount::INIT_SPACE, seeds = [b"match", pool.key().as_ref(), match_id.as_bytes()], bump)]
    pub match_account: Account<'info, MatchAccount>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OracleMatch<'info> {
    pub oracle: Signer<'info>,
    #[account(mut, has_one = oracle @ SeguroError::Unauthorized)]
    pub pool: Account<'info, Pool>,
    #[account(mut, constraint = match_account.pool == pool.key())]
    pub match_account: Account<'info, MatchAccount>,
}

#[derive(Accounts)]
pub struct BuyPolicy<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(mut, has_one = vault)]
    pub pool: Account<'info, Pool>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, constraint = match_account.pool == pool.key())]
    pub match_account: Account<'info, MatchAccount>,
    #[account(mut, token::mint = pool.mint, token::authority = buyer)]
    pub buyer_token: Account<'info, TokenAccount>,
    #[account(init, payer = buyer, space = 8 + Policy::INIT_SPACE, seeds = [b"policy", match_account.key().as_ref(), buyer.key().as_ref()], bump)]
    pub policy: Account<'info, Policy>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = vault)]
    pub pool: Account<'info, Pool>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(constraint = match_account.pool == pool.key())]
    pub match_account: Account<'info, MatchAccount>,
    #[account(mut, has_one = owner, constraint = policy.match_account == match_account.key())]
    pub policy: Account<'info, Policy>,
    #[account(mut, token::mint = pool.mint)]
    pub owner_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ---------- Eventos y errores ----------

#[event]
pub struct LiquidityDeposited { pub provider: Pubkey, pub amount: u64 }
#[event]
pub struct PolicyBought { pub owner: Pubkey, pub match_account: Pubkey, pub payout: u64, pub premium: u64 }
#[event]
pub struct MatchSettledEvent { pub match_account: Pubkey, pub local_lost: bool }
#[event]
pub struct PayoutClaimed { pub owner: Pubkey, pub payout: u64 }

#[error_code]
pub enum SeguroError {
    #[msg("Valor en puntos básicos inválido")] InvalidBps,
    #[msg("Monto inválido")] InvalidAmount,
    #[msg("Id de partido inválido")] InvalidMatchId,
    #[msg("Solo el oráculo puede hacer esto")] Unauthorized,
    #[msg("El partido ya fue liquidado")] MatchSettled,
    #[msg("La venta cerró: el partido ya empezó")] SalesClosed,
    #[msg("La prima superó el máximo aceptado")] SlippageExceeded,
    #[msg("El pool no tiene liquidez libre suficiente")] InsufficientLiquidity,
    #[msg("El partido no ha empezado")] MatchNotStarted,
    #[msg("El partido no ha sido liquidado")] MatchNotSettled,
    #[msg("El local no perdió: no hay pago")] NoPayout,
    #[msg("La póliza ya fue reclamada")] AlreadyClaimed,
    #[msg("Desbordamiento aritmético")] Overflow,
}
