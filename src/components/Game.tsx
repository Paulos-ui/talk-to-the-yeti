"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Attack, GameEngine } from "@/game/engine";
import { profileOf } from "@/lib/player/profile";
import { usePlayer } from "@/lib/player/usePlayer";
import type { EndedRound, OpenedRound, Problem, SaidLine } from "@/lib/round/reply";
import { drawCard, shareCard } from "@/lib/share/card";
import { playMusic } from "@/lib/sound/music";
import { isMuted, mime, setMuted, sounds, speak, wakeSound } from "@/lib/sound/sound";
import { sayAloud, warmVoices } from "@/lib/voice/aloud";
import { canListen, listen } from "@/lib/voice/ears";
import { KEEPSAKES, type KeepsakeId } from "@/lib/yeti/keepsakes";
import { isOpen, LEVELS, type Level } from "@/lib/yeti/levels";
import { MAX_LINE_LENGTH } from "@/lib/yeti/rules";
import { Leaderboard } from "./Leaderboard";
import { LevelPicker } from "./LevelPicker";
import { PlayerCard, shortAddress, WalletChoices } from "./PlayerCard";
import { RoundProof } from "./RoundProof";
import { Stick } from "./Stick";

type Phase = "title" | "opening" | "yourTurn" | "hisTurn" | "melted" | "frozen";

const WARNINGS: Record<Attack, string> = { slam: "Jump the wave!", blow: "Run into the wind!", icicles: "Keep moving!" };
const TIME_UP = "Sun's down. You're staying for a very, very long dinner.";

class RoundProblem extends Error {
  constructor(message: string, readonly canRetry: boolean) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new RoundProblem("The mountain has no signal. Check your connection and try again.", true);
  }
  const data = (await response.json().catch(() => null)) as T | Problem | null;
  if (response.ok && data) return data as T;
  const fail = data as Problem | null;
  throw new RoundProblem(fail?.problem ?? "Something broke on the mountain. Try again.", fail?.canRetry ?? true);
}

const txLink = (digest: string) => `https://suiscan.xyz/testnet/tx/${digest}`;
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const MicIcon = () => (
  <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><path d="M16 4a5 5 0 0 0-5 5v7a5 5 0 0 0 10 0V9a5 5 0 0 0-5-5Z" /><path d="M7 15v1a9 9 0 0 0 18 0v-1M16 25v4" /></svg>
);

export function Game() {
  const [phase, setPhase] = useState<Phase>("title");
  const [ready, setReady] = useState<"loading" | "yes" | "no">("loading");
  const [ticket, setTicket] = useState("");
  const [openedTx, setOpenedTx] = useState<string | null>(null);
  const [practice, setPractice] = useState(false);
  const [words, setWords] = useState("");
  const [warmth, setWarmth] = useState(LEVELS[0].start);
  const [turns, setTurns] = useState(0);
  const [seconds, setSeconds] = useState(LEVELS[0].seconds);
  const [holding, setHolding] = useState<KeepsakeId | null>(null);
  const [near, setNear] = useState(false);
  const [attack, setAttack] = useState<Attack | null>(null);
  const [hurt, setHurt] = useState(0);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [said, setSaid] = useState("");
  const [best, setBest] = useState({ you: "", him: "", gain: -Infinity });
  const [trouble, setTrouble] = useState("");
  const [ended, setEnded] = useState<EndedRound | null>(null);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [chosen, setChosen] = useState<Level>(LEVELS[0]);
  /** The level of the round on screen. */
  const [level, setLevel] = useState<Level>(LEVELS[0]);

  const player = usePlayer();
  const wins = player.wins?.length ?? 0;
  const pick = isOpen(chosen, wins) ? chosen : LEVELS[0];
  const profile = player.wins && profileOf(player.wins, Date.now());
  const harder = LEVELS.find((l) => l.id === level.id + 1 && isOpen(l, wins));

  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GameEngine | null>(null);
  const speech = useRef<AbortController | null>(null);
  const ear = useRef<ReturnType<typeof listen> | null>(null);
  const music = useRef<ReturnType<typeof playMusic> | null>(null);
  const pressedAt = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const endingTitle = useRef<HTMLHeadingElement>(null);

  const playing = phase === "yourTurn" || phase === "hisTurn";
  const over = phase === "melted" || phase === "frozen";

  /** He says a line out loud, or mouths it when there is no voice. */
  const voice = useCallback(async (text: string, spokenTicket?: string) => {
    speech.current?.abort();
    const mine = new AbortController();
    speech.current = mine;
    const jaw = (open: number) => engine.current?.setJaw(open);
    setTalking(true);
    try {
      let audio: ArrayBuffer | null = null;
      if (spokenTicket) {
        const response = await fetch("/api/voice", { method: "POST", body: JSON.stringify({ ticket: spokenTicket }), signal: mine.signal }).catch(() => null);
        if (response?.status === 200) audio = await response.arrayBuffer();
      }
      if (audio) await speak(audio, jaw, mine.signal);
      else if (isMuted() || !(await sayAloud(text, jaw, mine.signal))) await mime(text, jaw, mine.signal);
    } catch {
      jaw(0);
    } finally {
      if (speech.current === mine) setTalking(false);
    }
  }, []);

  const reveal = useCallback(async (finalTicket: string, winner?: string) => {
    setBusy(true);
    setTrouble("");
    try {
      const result = await post<EndedRound>("/api/round/end", { ticket: finalTicket, winner });
      setEnded(result);
      return result;
    } catch (error) {
      setTrouble((error as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const timeUp = () => {
    if (phase !== "yourTurn") return;
    ear.current?.cancel();
    setHearing(false);
    setTyping(false);
    setPhase("frozen");
    setWords(TIME_UP);
    sounds.freeze();
    engine.current?.setFace("amused");
    engine.current?.end("frozen");
    void voice(TIME_UP);
    void reveal(ticket);
  };

  const start = async (climb: Level) => {
    wakeSound();
    sounds.knock();
    music.current ??= playMusic();
    speech.current?.abort();
    setPhase("opening");
    setTrouble("");
    try {
      const round = await post<OpenedRound>("/api/round", player.address ? { level: climb.id, address: player.address } : {});
      setLevel(climb);
      setChosen(climb);
      setTicket(round.ticket);
      setOpenedTx(round.openedTx);
      setPractice(round.openedTx === null);
      setWords(round.mood);
      setWarmth(climb.start);
      setTurns(0);
      setDraft("");
      setSaid("");
      setBest({ you: "", him: "", gain: -Infinity });
      setTyping(false);
      setAttack(null);
      setEnded(null);
      engine.current?.reset("playing", climb);
      setPhase("yourTurn");
      void voice(round.mood);
    } catch (error) {
      setTrouble((error as Error).message);
      setPhase("title");
      engine.current?.reset("title");
    }
  };

  const claim = async (to: string) => {
    const paid = await reveal(ticket, to);
    if (paid?.settledTx && to.trim().toLowerCase() === player.address?.toLowerCase()) player.won();
  };

  const toLevels = () => {
    speech.current?.abort();
    setTrouble("");
    setPhase("title");
    engine.current?.reset("title");
  };

  const say = async (spoken?: string) => {
    const line = (spoken ?? draft).trim();
    if (!line || phase !== "yourTurn") return;
    if (!near) {
      setDraft(line);
      setTyping(true);
      setTrouble("He can't hear you from here. Get past the standing stones, then say it.");
      return;
    }
    ear.current?.cancel();
    speech.current?.abort();
    setHearing(false);
    setTyping(false);
    setPhase("hisTurn");
    setSaid(line);
    setDraft("");
    setTrouble("");
    engine.current?.shout(Math.min(1.5, 0.7 + line.length / 160));
    engine.current?.setThinking(true);
    try {
      const answer = await post<SaidLine>("/api/round/say", { ticket, line, holding });
      engine.current?.setThinking(false);
      engine.current?.setFace(answer.face);
      setTicket(answer.ticket);
      setWords(answer.reply);
      setTurns((t) => t + 1);
      const gain = answer.outcome === "melted" ? Infinity : answer.warmth - warmth;
      if (gain >= best.gain) setBest({ you: line, him: answer.reply, gain });
      if (answer.outcome === "melted") sounds.shatter();
      else if (answer.warmth > warmth) sounds.crack((answer.warmth - warmth) / 42);
      else sounds.freeze();
      setWarmth(answer.warmth);
      if (answer.outcome !== "melted") engine.current?.setWarmth(answer.warmth, answer.warmth > warmth);
      void voice(answer.reply, answer.ticket);
      if (answer.outcome === "talking") {
        setPhase("yourTurn");
        return;
      }
      setPhase(answer.outcome);
      engine.current?.end(answer.outcome);
      if (answer.outcome === "frozen" || practice) void reveal(answer.ticket);
    } catch (error) {
      const fail = error as RoundProblem;
      engine.current?.setThinking(false);
      setTrouble(fail.message);
      setSaid("");
      if (fail.canRetry) {
        setDraft(line);
        setTyping(true);
        setPhase("yourTurn");
      } else {
        setPhase("title");
        engine.current?.reset("title");
      }
    }
  };

  const keepPicture = async () => {
    if (!engine.current) return;
    try {
      const melted = phase === "melted";
      const card = await drawCard(engine.current.snapshot(), { you: best.you, him: best.him || words, melted });
      await shareCard(card, melted ? "I talked a mountain-sized yeti out of his treasure." : "A mountain-sized yeti turned me into ice.");
    } catch {
      setTrouble("The picture couldn't be made. A screenshot works too.");
    }
  };

  const openMic = () => {
    speech.current?.abort();
    engine.current?.letGo();
    setTrouble("");
    setTyping(false);
    setHearing(true);
    ear.current = listen({
      words: (text) => setDraft(text.slice(0, MAX_LINE_LENGTH)),
      trouble: setTrouble,
      done: (text) => {
        setHearing(false);
        if (text) void latest.current.say(text);
      },
    });
  };
  /** Hold to talk. A quick tap keeps it open until the next tap. */
  const pressTalk = () => {
    if (phase !== "yourTurn") return;
    if (hearing) return ear.current?.stop();
    if (!near) return setTrouble("He can't hear you from here. Get past the standing stones.");
    if (!hasMic) return setTyping(true);
    pressedAt.current = performance.now();
    openMic();
  };
  const releaseTalk = () => {
    if (hearing && pressedAt.current && performance.now() - pressedAt.current > 350) ear.current?.stop();
    pressedAt.current = 0;
  };

  // Listeners made once always reach the newest version of these.
  const latest = useRef({ say, timeUp, pressTalk, releaseTalk, phase, typing });
  useEffect(() => { latest.current = { say, timeUp, pressTalk, releaseTalk, phase, typing }; });

  useEffect(() => {
    setHasMic(canListen());
    warmVoices();
    let gone = false;
    void import("@/game/engine").then(({ GameEngine }) => document.fonts.load('800 54px "Shantell Sans"').catch(() => []).then(() => GameEngine)).then((Engine) => {
      if (gone || !canvas.current) return;
      engine.current = new Engine(canvas.current, {
        hold: setHolding, earshot: setNear, clock: setSeconds, attack: setAttack,
        timeUp: () => latest.current.timeUp(),
        hurt: () => setHurt((n) => n + 1),
      });
      if (process.env.NODE_ENV === "development") Object.assign(window, { yeti: engine.current });
      setReady("yes");
    }).catch(() => { if (!gone) setReady("no"); });
    return () => {
      gone = true;
      engine.current?.dispose();
      engine.current = null;
      speech.current?.abort();
      ear.current?.cancel();
      music.current?.stop();
      music.current = null;
    };
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { phase: now, typing: open } = latest.current;
      if (e.key === "Escape" && open) return setTyping(false);
      if (now !== "yourTurn" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest?.("input, textarea, button, a")) return;
      if (e.code === "KeyT") latest.current.pressTalk();
      if (e.key === "Enter") { e.preventDefault(); setTyping(true); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "KeyT") latest.current.releaseTalk(); };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);

  // The sun waits while he thinks and speaks, and crawls while you do.
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.clockRunning = phase === "yourTurn" && !talking;
    e.slow = typing || hearing || phase === "hisTurn";
    e.shouting = hearing || typing || phase === "hisTurn";
    music.current?.soften(hearing || talking);
  }, [phase, talking, typing, hearing]);

  useEffect(() => {
    if (typing) { engine.current?.letGo(); input.current?.focus(); }
  }, [typing]);
  useEffect(() => { if (over) endingTitle.current?.focus(); }, [over]);

  const aim = holding
    ? near ? `Tell him about ${KEEPSAKES[holding]}.` : `Carry ${KEEPSAKES[holding]} past the stones, so he can hear you.`
    : turns === 0 ? "He's hinting at something. Dig it out of the snow and take it to him." : "Try another thing from the snow, or just talk to him.";

  return (
    <main className="world" data-phase={phase}>
      <canvas ref={canvas} aria-label="A snowy valley. Lofi the Yeti, as big as a mountain, is frozen in the glacier at the end of it." role="img" />
      {hurt > 0 && playing && <div className="hurt" key={hurt} aria-hidden="true" />}

      <button type="button" className="mute" onClick={(e) => { setMuted(!quiet); if (!quiet) speech.current?.abort(); setQuiet(!quiet); e.currentTarget.blur(); }}>
        {quiet ? "Sound on" : "Sound off"}
      </button>

      {(phase === "title" || over) && <PlayerCard player={player} />}

      {(phase === "title" || phase === "opening") && (
        <section className="title">
          <h1>Talk to the Yeti</h1>
          <p><span className="wide-only">He&rsquo;s as big as a mountain and he won&rsquo;t let go of your treasure. </span>Dodge his temper, find what he misses, and talk him round before sundown.</p>
          <LevelPicker wins={wins} counted={player.wins !== null} chosen={pick} choose={setChosen} connected={player.address !== null} />
          <div className="title-row">
          <button type="button" className="go" onClick={() => void start(pick)} disabled={phase === "opening" || ready !== "yes"}>
            {phase === "opening" ? "Waking him…" : ready === "loading" ? "Building the mountain…" : "Wake him up"}
          </button>
          <Leaderboard me={player.address} />
          </div>
          {ready === "no" && <p className="trouble" role="alert">This browser can&rsquo;t draw the mountain. Turn on graphics acceleration, or try another browser.</p>}
          {trouble && <p className="trouble" role="alert">{trouble}</p>}
          <p className="small">Free, and level 1 needs no wallet. Prizes are Sui testnet coins with no cash value. <a href="/about">How it works</a></p>
        </section>
      )}

      {playing && (
        <>
          <div className="dials">
            <p className="sun" data-low={seconds <= 20 || undefined}><span className="sr-only">Time until sundown: </span>{clockText(seconds)}</p>
            {level.id > 1 && <p className="level-name">{level.name}</p>}
            <div className="melt" role="img" aria-label={`The ice is ${warmth}% melted. ${level.tries - turns} tries left.`}>
              <span className="melt-name">Ice melted</span>
              <span className="melt-bar"><i style={{ transform: `scaleX(${warmth / 100})` }} /></span>
              <span className="tries">{Array.from({ length: level.tries }, (_, i) => <b key={i} data-used={i < turns || undefined} />)}</span>
            </div>
          </div>
          {attack && phase === "yourTurn" && !typing && !hearing && <p className="warn" key={attack} role="alert">{WARNINGS[attack]}</p>}
          <Stick move={(x, y) => { if (engine.current) { engine.current.input.x = x; engine.current.input.y = y; } }} />
          <button type="button" className="jump" onPointerDown={(e) => { e.preventDefault(); engine.current?.jump(); }} tabIndex={-1} aria-hidden="true">Jump</button>

          <p className="keys"><span><kbd>W A S D</kbd> run</span> <span><kbd>Space</kbd> jump</span> <span><kbd>T</kbd> hold to talk</span> <span><kbd>Enter</kbd> type</span></p>
          <div className="speak-area" data-typing={typing || undefined}>
            {(said && phase === "hisTurn") || hearing ? <p className="your-words">{hearing ? draft || "Say it to his face…" : said}</p> : <p className="aim">{aim}</p>}
            {typing ? (
              <form onSubmit={(e) => { e.preventDefault(); void say(); }}>
                <label className="sr-only" htmlFor="line">What do you say to Lofi?</label>
                <input id="line" ref={input} value={draft} maxLength={MAX_LINE_LENGTH} placeholder="Say something to him" autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
                <button type="submit" className="go small-go" disabled={!draft.trim()}>Shout it</button>
                <button type="button" className="plain" onClick={() => setTyping(false)}>Close</button>
              </form>
            ) : (
              <div className="talk-row">
                <button
                  type="button" className="talk" data-hearing={hearing || undefined} data-far={!near || undefined} disabled={phase === "hisTurn"}
                  onPointerDown={(e) => { e.preventDefault(); pressTalk(); }} onPointerUp={releaseTalk} onPointerCancel={releaseTalk}
                  onClick={(e) => { if (e.detail === 0) { pressedAt.current = 0; if (hearing) ear.current?.stop(); else pressTalk(); } }}
                >
                  <MicIcon />
                  <span>{phase === "hisTurn" ? "He's thinking…" : hearing ? "Listening…" : hasMic ? "Hold to talk" : "Talk to him"}</span>
                </button>
                <button type="button" className="plain" onClick={() => setTyping(true)} disabled={phase === "hisTurn"}>Type<span className="wide-only"> instead</span></button>
              </div>
            )}
            {trouble && <p className="trouble" role="alert">{trouble}</p>}
            {practice && <p className="small practice">Practice round: the prize chest isn&rsquo;t connected, so nothing is paid out.</p>}
          </div>
        </>
      )}

      {(playing || over) && (
        <p className="his-words" key={words} role="status" data-long={words.length > 85 || undefined}>
          <span className="sr-only">Lofi says: </span>{words}
        </p>
      )}

      {over && (
        <section className="ending">
          <h2 ref={endingTitle} tabIndex={-1}>{phase === "melted" ? "You melted him!" : "You're ice now."}</h2>
          {ended && <p>His weak spot: {ended.spot}</p>}
          {phase === "melted" && !practice && !ended && (
            <form className="claim" onSubmit={(e) => { e.preventDefault(); void claim(address); }}>
              {player.address ? (
                <button type="button" className="go small-go" disabled={busy} onClick={() => void claim(player.address!)}>{busy ? "Opening the chest…" : `Send 0.01 testnet SUI to ${shortAddress(player.address)}`}</button>
              ) : player.wallets.length > 0 && <WalletChoices player={player} />}
              {!player.address && player.trouble && <p className="trouble" role="alert">{player.trouble}</p>}
              <label htmlFor="address">{player.address ? "Or paste a different address" : player.wallets.length ? "Or paste an address for your 0.01 testnet SUI" : "Where should the chest send your 0.01 testnet SUI?"}</label>
              <input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false} />
              <button type="submit" className={player.address ? "plain" : "go small-go"} disabled={busy || !address.trim()}>{busy ? "Opening the chest…" : "Open the chest"}</button>
            </form>
          )}
          {ended?.settledTx && (
            <p><a href={txLink(ended.settledTx)} target="_blank" rel="noreferrer">{phase === "melted" ? "See the payout on Sui" : "See this round on Sui"}</a></p>
          )}
          {ended && openedTx && <RoundProof key={openedTx} openedTx={openedTx} link={txLink(openedTx)} salt={ended.salt} spot={ended.spot} />}
          {phase === "melted" && ended?.settledTx && profile && profile.wins > 0 && (
            <p><b>{profile.streak} {profile.streak === 1 ? "day" : "days"} in a row, {profile.wins} {profile.wins === 1 ? "win" : "wins"}.</b>{!harder && profile.next && ` ${profile.next.name} opens at ${profile.next.wins}.`}</p>
          )}
          {phase === "melted" && practice && <p className="small">This was a practice round, so there was no payout.</p>}
          {trouble && <p className="trouble" role="alert">{trouble}</p>}
          <div className="ending-row">
            <button type="button" className={phase === "melted" && !practice && !ended ? "plain" : "go small-go"} onClick={() => void start(phase === "melted" && harder ? harder : isOpen(level, wins) ? level : LEVELS[0])}>
              {phase !== "melted" ? "Try him again" : harder ? `Climb to ${harder.name}` : "Freeze him again"}
            </button>
            {profile && profile.highest.id > 1 && <button type="button" className="plain" onClick={toLevels}>Levels</button>}
            <button type="button" className="plain" onClick={keepPicture}>Keep the picture</button>
          </div>
        </section>
      )}
    </main>
  );
}
