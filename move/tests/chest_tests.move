#[test_only]
module talk_to_the_yeti::chest_tests;

use std::hash;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};
use talk_to_the_yeti::chest::{Self, AdminCap, Chest, RefereeCap};

const HOST: address = @0xA;
const PLAYER: address = @0xB;
const PRIZE: u64 = 10_000_000;
const SECRET: vector<u8> = b"salt:he misses his little brother";

public struct World { s: Scenario, chest: Chest, referee: RefereeCap, admin: AdminCap, clock: Clock }

fun start(fund: u64): World {
    let mut s = ts::begin(HOST);
    chest::init_for_testing(s.ctx());
    s.next_tx(HOST);
    let mut chest = s.take_shared<Chest>();
    let referee = s.take_from_sender<RefereeCap>();
    let admin = s.take_from_sender<AdminCap>();
    let mut clock = clock::create_for_testing(s.ctx());
    clock.set_for_testing(1_798_000_000_000);
    if (fund > 0) chest.fill(coin::mint_for_testing<SUI>(fund, s.ctx()));
    World { s, chest, referee, admin, clock }
}

fun finish(w: World) {
    let World { s, chest, referee, admin, clock } = w;
    ts::return_shared(chest);
    s.return_to_sender(referee);
    s.return_to_sender(admin);
    clock.destroy_for_testing();
    s.end();
}

fun rid(n: u8): vector<u8> { vector::tabulate!(16, |_| n) }

fun open(w: &mut World, n: u8) {
    w.chest.open_round(&w.referee, rid(n), hash::sha2_256(SECRET), &w.clock);
}

fun melt(w: &mut World, n: u8, secret: vector<u8>) {
    w.chest.settle_melted(
        &w.referee, rid(n), secret, hash::sha2_256(b"talk"), PLAYER, &w.clock, w.s.ctx(),
    );
}

fun stay_frozen(w: &mut World, n: u8, secret: vector<u8>) {
    w.chest.settle_frozen(&w.referee, rid(n), secret, hash::sha2_256(b"talk"));
}

fun allow_wins(w: &mut World, daily: u64) { w.chest.set_limits(&w.admin, PRIZE, daily) }

fun sweep(w: &mut World, n: u8) { w.chest.sweep_expired(rid(n), &w.clock) }

fun new_referee(w: &mut World): RefereeCap { w.chest.replace_referee(&w.admin, w.s.ctx()) }

fun take_out(w: &mut World, amount: u64): Coin<SUI> { w.chest.withdraw(&w.admin, amount, w.s.ctx()) }

fun open_with(w: &mut World, hash: vector<u8>) { w.chest.open_round(&w.referee, rid(1), hash, &w.clock) }

#[test]
fun melting_him_pays_the_player() {
    let mut w = start(PRIZE * 2);
    open(&mut w, 1);
    assert!(w.chest.is_open(rid(1)));
    melt(&mut w, 1, SECRET);
    assert!(w.chest.funds() == PRIZE && w.chest.melted() == 1 && !w.chest.is_open(rid(1)));
    w.s.next_tx(PLAYER);
    let won = w.s.take_from_sender<Coin<SUI>>();
    assert!(won.value() == PRIZE);
    w.s.return_to_sender(won);
    w.s.next_tx(HOST);
    finish(w);
}

#[test]
fun a_loss_pays_nothing() {
    let mut w = start(PRIZE);
    open(&mut w, 1);
    stay_frozen(&mut w, 1, SECRET);
    assert!(w.chest.funds() == PRIZE && w.chest.stayed_frozen() == 1);
    finish(w);
}

#[test, expected_failure(abort_code = chest::ESecretChanged)]
fun a_swapped_secret_is_rejected_on_a_win() {
    let mut w = start(PRIZE);
    open(&mut w, 1);
    melt(&mut w, 1, b"salt:something else");
    abort
}

#[test, expected_failure(abort_code = chest::ESecretChanged)]
fun a_swapped_secret_is_rejected_on_a_loss() {
    let mut w = start(PRIZE);
    open(&mut w, 1);
    stay_frozen(&mut w, 1, b"nope");
    abort
}

#[test, expected_failure(abort_code = chest::ENoSuchRound)]
fun a_round_cannot_pay_twice() {
    let mut w = start(PRIZE * 2);
    open(&mut w, 1);
    melt(&mut w, 1, SECRET);
    melt(&mut w, 1, SECRET);
    abort
}

#[test, expected_failure(abort_code = chest::ERoundExists)]
fun an_open_round_cannot_be_reopened() {
    let mut w = start(0);
    open(&mut w, 1);
    open(&mut w, 1);
    abort
}

#[test, expected_failure(abort_code = chest::ERoundExpired)]
fun a_late_win_is_rejected() {
    let mut w = start(PRIZE);
    open(&mut w, 1);
    w.clock.increment_for_testing(900_001);
    melt(&mut w, 1, SECRET);
    abort
}

#[test, expected_failure(abort_code = chest::EDailyLimit)]
fun the_daily_limit_holds() {
    let mut w = start(PRIZE * 3);
    allow_wins(&mut w, 1);
    open(&mut w, 1);
    open(&mut w, 2);
    melt(&mut w, 1, SECRET);
    melt(&mut w, 2, SECRET);
    abort
}

#[test]
fun the_daily_limit_resets_the_next_day() {
    let mut w = start(PRIZE * 3);
    allow_wins(&mut w, 1);
    open(&mut w, 1);
    melt(&mut w, 1, SECRET);
    w.clock.increment_for_testing(86_400_000);
    open(&mut w, 2);
    melt(&mut w, 2, SECRET);
    assert!(w.chest.melted() == 2);
    finish(w);
}

#[test, expected_failure(abort_code = chest::EChestEmpty)]
fun an_empty_chest_cannot_pay() {
    let mut w = start(PRIZE - 1);
    open(&mut w, 1);
    melt(&mut w, 1, SECRET);
    abort
}

#[test, expected_failure(abort_code = chest::EWrongReferee)]
fun a_replaced_referee_is_switched_off() {
    let mut w = start(PRIZE);
    let new_cap = new_referee(&mut w);
    transfer::public_transfer(new_cap, HOST);
    open(&mut w, 1);
    abort
}

#[test, expected_failure(abort_code = chest::EBadHash)]
fun a_short_secret_hash_is_rejected() {
    let mut w = start(0);
    open_with(&mut w, b"short");
    abort
}

#[test]
fun anyone_can_sweep_an_expired_round() {
    let mut w = start(0);
    open(&mut w, 1);
    w.clock.increment_for_testing(900_001);
    sweep(&mut w, 1);
    assert!(!w.chest.is_open(rid(1)));
    finish(w);
}

#[test, expected_failure(abort_code = chest::ERoundStillOpen)]
fun a_live_round_cannot_be_swept() {
    let mut w = start(0);
    open(&mut w, 1);
    sweep(&mut w, 1);
    abort
}

#[test]
fun the_admin_can_withdraw() {
    let mut w = start(PRIZE);
    let out = take_out(&mut w, PRIZE);
    assert!(out.value() == PRIZE && w.chest.funds() == 0);
    out.burn_for_testing();
    finish(w);
}
