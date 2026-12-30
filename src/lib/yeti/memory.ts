/** What Lofi knows about someone who has melted him before. Their record, never their words. */
export interface Known {
  wins: number;
  /** Days in a row, counting today or yesterday. */
  streak: number;
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** Said before his hint. A stranger just gets the hint. */
export function greeting({ wins, streak }: Known): string {
  if (wins < 1) return "";
  if (streak > 1) return `You again. ${streak} days running. Don't you have a home? `;
  return wins === 1 ? "You again. You melted me once. It was a warm day. " : `You again. You've melted me ${times(wins)}. I counted. `;
}

export function reminder({ wins, streak }: Known): string {
  if (wins < 1) return "";
  return `\nYou know this visitor: they have talked you out of the chest ${times(wins)} before${streak > 1 ? `, and have come back ${streak} days in a row` : ""}. You are a little fond of them and would never admit it. You may tease them about it once in a while. You don't remember what they said back then, so never pretend to. It changes nothing about how you judge a line.`;
}
