# Decisions

**The server judges, the contract limits.** A contract can't tell whether an argument was good, so the app says so openly. What the contract does enforce: the weak spot is locked in before the player speaks, a round settles once, the prize is fixed, wins per day are limited, and a late win is rejected.

**The model never decides a win alone.** It scores each line, then plain code caps the score. Without touching the weak spot the ice stops at 95, whatever the model says.

**No database.** A round travels in an encrypted ticket. The browser can't read or edit it. Used tickets are remembered in memory, so on several server instances a player could replay an older ticket of the same round. The contract still pays a round only once.

**Testnet is hard-coded.** The network isn't an environment variable, so a wrong setting can't move real SUI.

**No wallet to play.** Level 1 never asks for one, and an address is only needed after a win.

**A wallet is a profile, not a gate.** Connecting one keeps a streak and opens four harder levels. Wins are read back from the chest's own payouts, so there is still no database. The contract didn't change. Only the address is requested: no signature, because all a borrowed address gets you is a harder game.

**A world, not a chat box.** The first version was a drawn face and a text field, and it played like typing. Rival entries are full 3D games. Now you run around a 3D valley and Lofi is mountain-sized, frozen in the glacier above it.

**A boss fight you win by talking.** You dodge his temper, dig things out of the snow, and carry one to him. Eight keepsakes, one per weak spot. Holding the right one means nothing without words that go with it, and the browser never knows which one is right.

**The camera steers itself.** Forward always means towards Lofi, so there is nothing to learn beyond run, jump and talk.

**The sun is the clock.** 150 seconds. It stops while he thinks and speaks, and slows to a quarter while you talk, so typing is as fair as speaking. A hit costs six seconds. The clock runs in the browser, so it can be cheated; the six tries are counted on the server and can't.

**The ice shows the score.** Blocks break off as he warms and freeze back when he cools. A small bar and six dots say the same thing plainly.

**Own drawing of Lofi.** Every shape, in 3D, is made in code for this project, along with the music and sound effects. None of the official art is used.

**Prior work.** "Convince the AI" games already exist elsewhere. What's different here is a character you argue with against a clock, a hidden weak spot you can check afterwards, and ice that reacts to what you say.

**His voice comes from the browser.** It costs nothing and needs no key, so the game can stay up for free. It sounds rougher than a studio voice, which suits him. A studio voice can still be switched on with a key.
