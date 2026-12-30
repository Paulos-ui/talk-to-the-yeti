import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "How Talk to the Yeti works" };

export default function About() {
  return (
    <main className="page">
      <p><Link href="/">Back to Lofi</Link></p>
      <h1>How it works</h1>
      <p>Lofi is as big as a mountain and frozen around a treasure chest. Every round he has one secret soft spot, and the first thing he says hints at it. Eight old things are buried in the snow. Find one that might matter to him, carry it past the standing stones, and tell him about it. You have until sundown and six tries, or fewer on the harder levels. The sun waits while he thinks and speaks, and slows down while you talk.</p>

      <h2>Levels and streaks</h2>
      <p>Level 1 is open to everyone. If you connect a Sui wallet, your wins open four harder levels and build a streak of days in a row. There is no account: we read your wins from the chest&rsquo;s payouts on Sui testnet. Connecting shares your address and nothing else, and the game never asks your wallet to sign or pay. Lofi greets you by your record if you&rsquo;ve melted him before, and the leaderboard shows the addresses with the most wins.</p>

      <h2>Who decides if you win</h2>
      <p>An AI model plays Lofi and gives its opinion of each line. Our server turns that into melted ice with fixed rules: one line can only do so much, and he never melts unless you reach his soft spot. The Sui contract doesn&rsquo;t judge your argument. It trusts our server for that.</p>

      <h2>What Sui guarantees</h2>
      <ul>
        <li>His soft spot is locked in before you speak. We publish its fingerprint (a SHA-256 hash) when the round opens and must reveal the matching text to settle it, so it can&rsquo;t be swapped. The button at the end of a round checks this in your own browser.</li>
        <li>A round can be settled once, and a win pays one fixed prize.</li>
        <li>There is a daily limit on wins, and a win must be settled within 15 minutes.</li>
        <li>A fingerprint of the conversation is stored with the result.</li>
      </ul>

      <h2>Limits you should know about</h2>
      <ul>
        <li>Prizes are Sui testnet coins. They have no cash value, and playing is free.</li>
        <li>You have to trust the server&rsquo;s verdict. The chest&rsquo;s owner can also change the prize, change the daily limit or withdraw the funds.</li>
        <li>If the chest is empty or unreachable, you play a practice round and the game says so.</li>
        <li>What you say is sent to Anthropic to write Lofi&rsquo;s reply. Please don&rsquo;t tell him anything private.</li>
        <li>If you use the microphone, your browser turns your speech into text. Some browsers, Chrome included, send the audio to their own servers to do that. We only receive the text. Typing works everywhere.</li>
        <li>Lofi speaks with the voice built into your browser. Some browsers send the text of his reply to their own servers to do that.</li>
      </ul>

      <h2>Credits</h2>
      <p>Made by <a href="https://github.com/paulos-ui">paulos-ui</a> for CLAY Hackathon III. Lofi the Yeti belongs to its creators, and this drawing of him was made for this game. The lettering is Shantell Sans, under the SIL Open Font License.</p>
    </main>
  );
}
