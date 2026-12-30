import { isOpen, LEVELS, type Level } from "@/lib/yeti/levels";

const Lock = () => <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3" /></svg>;

/** The path up the mountain. Locked climbs show what they need. */
export function LevelPicker({ wins, counted, chosen, choose, connected }: { wins: number; counted: boolean; chosen: Level; choose: (level: Level) => void; connected: boolean }) {
  const next = LEVELS.find((level) => !isOpen(level, wins));
  return (
    <fieldset className="levels">
      <legend className="sr-only">Level</legend>
      <div className="climb">
        {LEVELS.map((level) => {
          const open = isOpen(level, wins);
          return (
            <label key={level.id} data-locked={!open || undefined}>
              <input type="radio" name="level" checked={level === chosen} disabled={!open} onChange={() => choose(level)} />
              <span aria-hidden="true">{open ? level.id : <Lock />}</span>
              <span className="sr-only">{`Level ${level.id}, ${level.name}${open ? "" : `, opens after ${level.wins} wins`}`}</span>
            </label>
          );
        })}
      </div>
      <p>
        <b>{chosen.name}</b>: {chosen.seconds} seconds, {chosen.tries} tries.
        {!connected ? " Connect a wallet to open harder levels." : counted && next && ` ${next.name} opens at ${next.wins} ${next.wins === 1 ? "win" : "wins"}.`}
      </p>
    </fieldset>
  );
}
