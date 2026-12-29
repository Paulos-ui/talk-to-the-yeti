/// The chest Lofi is frozen around.
///
/// A referee (our server) opens a round by locking in the SHA-256 of Lofi's
/// secret weak spot. When the round ends it must reveal that same secret, so
/// the weak spot cannot be swapped after the player has started talking.
///
/// The contract does not judge the argument. The referee does. What the
/// contract guarantees is listed in the README: a fixed prize, one settlement
/// per round, a daily limit, a time limit, and an unchanged secret.
module talk_to_the_yeti::chest;

use std::hash;
use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;
use sui::table::{Self, Table};

const DAY_MS: u64 = 86_400_000;
/// A win must be settled within this long of the round opening.
const ROUND_LIFETIME_MS: u64 = 900_000;
const HASH_LENGTH: u64 = 32;

const EWrongReferee: u64 = 0;
const ERoundExists: u64 = 1;
const ENoSuchRound: u64 = 2;
const ESecretChanged: u64 = 3;
const ERoundExpired: u64 = 4;
const EDailyLimit: u64 = 5;
const EChestEmpty: u64 = 6;
const EBadHash: u64 = 7;
const EBadRoundId: u64 = 8;
const ERoundStillOpen: u64 = 9;

public struct AdminCap has key, store { id: UID }

public struct RefereeCap has key, store { id: UID }

public struct Chest has key {
    id: UID,
    funds: Balance<SUI>,
    prize: u64,
    daily_wins: u64,
    day: u64,
    wins_today: u64,
    referee: ID,
    rounds: Table<vector<u8>, Round>,
    melted: u64,
    stayed_frozen: u64,
}

public struct Round has drop, store {
    secret_hash: vector<u8>,
    opened_at: u64,
}

public struct RoundOpened has copy, drop {
    round_id: vector<u8>,
    secret_hash: vector<u8>,
}

public struct RoundSettled has copy, drop {
    round_id: vector<u8>,
    melted: bool,
    secret: vector<u8>,
    transcript_hash: vector<u8>,
    winner: Option<address>,
    prize: u64,
}

fun init(ctx: &mut TxContext) {
    let referee = RefereeCap { id: object::new(ctx) };
    transfer::share_object(Chest {
        id: object::new(ctx),
        funds: balance::zero(),
        prize: 10_000_000, // 0.01 SUI
        daily_wins: 25,
        day: 0,
        wins_today: 0,
        referee: object::id(&referee),
        rounds: table::new(ctx),
        melted: 0,
        stayed_frozen: 0,
    });
    transfer::transfer(referee, ctx.sender());
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
}

/// Anyone can top up the chest.
public fun fill(chest: &mut Chest, coin: Coin<SUI>) {
    chest.funds.join(coin.into_balance());
}

/// Lock in the secret before the player says a word.
public fun open_round(
    chest: &mut Chest,
    cap: &RefereeCap,
    round_id: vector<u8>,
    secret_hash: vector<u8>,
    clock: &Clock,
) {
    chest.assert_referee(cap);
    assert!(round_id.length() == 16, EBadRoundId);
    assert!(secret_hash.length() == HASH_LENGTH, EBadHash);
    assert!(!chest.rounds.contains(round_id), ERoundExists);
    chest.rounds.add(round_id, Round { secret_hash, opened_at: clock.timestamp_ms() });
    event::emit(RoundOpened { round_id, secret_hash });
}

/// The player melted him. Pays the fixed prize to `winner`.
public fun settle_melted(
    chest: &mut Chest,
    cap: &RefereeCap,
    round_id: vector<u8>,
    secret: vector<u8>,
    transcript_hash: vector<u8>,
    winner: address,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let opened_at = chest.close_round(cap, round_id, secret, transcript_hash);
    let now = clock.timestamp_ms();
    assert!(now <= opened_at + ROUND_LIFETIME_MS, ERoundExpired);

    let today = now / DAY_MS;
    if (today != chest.day) {
        chest.day = today;
        chest.wins_today = 0;
    };
    assert!(chest.wins_today < chest.daily_wins, EDailyLimit);
    assert!(chest.funds.value() >= chest.prize, EChestEmpty);

    chest.wins_today = chest.wins_today + 1;
    chest.melted = chest.melted + 1;
    let prize = chest.prize;
    transfer::public_transfer(coin::take(&mut chest.funds, prize, ctx), winner);
    event::emit(RoundSettled {
        round_id,
        melted: true,
        secret,
        transcript_hash,
        winner: option::some(winner),
        prize,
    });
}

/// He stayed frozen. Still reveals the secret, so a loss can be checked too.
public fun settle_frozen(
    chest: &mut Chest,
    cap: &RefereeCap,
    round_id: vector<u8>,
    secret: vector<u8>,
    transcript_hash: vector<u8>,
) {
    chest.close_round(cap, round_id, secret, transcript_hash);
    chest.stayed_frozen = chest.stayed_frozen + 1;
    event::emit(RoundSettled {
        round_id,
        melted: false,
        secret,
        transcript_hash,
        winner: option::none(),
        prize: 0,
    });
}

/// Clears a round nobody finished. Open to anyone once it has expired.
public fun sweep_expired(chest: &mut Chest, round_id: vector<u8>, clock: &Clock) {
    assert!(chest.rounds.contains(round_id), ENoSuchRound);
    let opened_at = chest.rounds.borrow(round_id).opened_at;
    assert!(clock.timestamp_ms() > opened_at + ROUND_LIFETIME_MS, ERoundStillOpen);
    chest.rounds.remove(round_id);
}

// === Admin ===

public fun set_limits(chest: &mut Chest, _: &AdminCap, prize: u64, daily_wins: u64) {
    chest.prize = prize;
    chest.daily_wins = daily_wins;
}

/// Issues a new referee and switches the old one off.
public fun replace_referee(chest: &mut Chest, _: &AdminCap, ctx: &mut TxContext): RefereeCap {
    let cap = RefereeCap { id: object::new(ctx) };
    chest.referee = object::id(&cap);
    cap
}

public fun withdraw(chest: &mut Chest, _: &AdminCap, amount: u64, ctx: &mut TxContext): Coin<SUI> {
    coin::take(&mut chest.funds, amount, ctx)
}

// === Views ===

public fun funds(chest: &Chest): u64 { chest.funds.value() }

public fun prize(chest: &Chest): u64 { chest.prize }

public fun melted(chest: &Chest): u64 { chest.melted }

public fun stayed_frozen(chest: &Chest): u64 { chest.stayed_frozen }

public fun is_open(chest: &Chest, round_id: vector<u8>): bool { chest.rounds.contains(round_id) }

// === Internal ===

fun assert_referee(chest: &Chest, cap: &RefereeCap) {
    assert!(object::id(cap) == chest.referee, EWrongReferee);
}

fun close_round(
    chest: &mut Chest,
    cap: &RefereeCap,
    round_id: vector<u8>,
    secret: vector<u8>,
    transcript_hash: vector<u8>,
): u64 {
    chest.assert_referee(cap);
    assert!(transcript_hash.length() == HASH_LENGTH, EBadHash);
    assert!(chest.rounds.contains(round_id), ENoSuchRound);
    let Round { secret_hash, opened_at } = chest.rounds.remove(round_id);
    assert!(hash::sha2_256(secret) == secret_hash, ESecretChanged);
    opened_at
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }
