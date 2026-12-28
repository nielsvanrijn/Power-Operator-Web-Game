# Power Operator: game design

*Working title. A browser game played entirely through a control-room panel.*

You run the night desk of a small coastal grid. The panel in front of you is the whole game: a board with cables, junctions, breakers, fuses and meters. Read it, plan a route, throw the switches, and deal with whatever goes wrong.

## Core loop

1. **Read.** The board shows every source, cable, rating and load. Nothing needed for the solution is hidden without a way to find it.
2. **Set up.** Turn junctions, seat fuses, open or close switches. Planning on a dead board is always safe.
3. **Energise.** Close a breaker. The board answers at once: current flows, meters move, weak spots warm up.
4. **Respond.** Heat, trips, leaks and shorts give a warning, then a consequence.
5. **Hold.** Once every objective is met and nothing is overloaded, the grid must stay stable for a few seconds. Then the shift report comes up and you can go for a cleaner or faster run.

## Rules of the simulation

The simulation runs in fixed steps of 0.1 s, uses no random numbers and no wall-clock time. The same level, seed and inputs always give the same result.

- **Current** follows a linear network model. Loads draw a fixed current, cables have an impedance, and parallel paths share current. Sources supply their island together.
- **Cables** have a capacity. Above it they heat up, smoke, burn, and finally burn through for good. Heat lags behind load, so there is time to react.
- **Fuses** blow when loaded above their rating; the further over, the faster. A blown fuse is gone. A fuse rated above its cable does not protect that cable, so the shift cannot be signed off with one.
- **Breakers** trip on the same principle but can be reset: off first, then on.
- **Shorts** draw thousands of amps. The smallest protection upstream of the fault opens at once, and two fuses of the same size on that path melt together; if there is none, the source itself trips. Closing onto a short trips again.
- **Junctions** join one common cable to one of several outgoing cables. A path exists only if the junctions at both ends point at it.
- **Water** raises the level in a leaking junction box. Above 60 % a live box shorts. A dead box can be pumped dry and repaired; a live box cannot be opened.
- **Waves** half fill one box after another and leave it leaking, in plain sight: the box shows its water level from then on. The seed picks one of a few fixed orders. In a shift with a clock they only come at **high water**, which is on the plan. A pump station with a hose dries one box at a time, the one the hose lies in.
- **The clock.** Some shifts run by the time of day, a few minutes to the second, and last until a fixed hour. Demand, sun and wind then follow a profile that is on the plan from the start: nothing comes as a surprise.
- **Jobs** are customers that need power for so many minutes between two times. Interrupting one is allowed, but once the time left is shorter than the power it still needs, it is missed.
- **Crews** come and go by the clock. Their cable is an ordinary one until they arrive, and earthed while they are there.
- **Timers** close at their start and open when the job is done. They can be moved until they start, not switched by hand.
- **Sun and wind** feed in what they have, up to what their island uses. They cannot start a dead grid.
- **Battery banks** charge, supply or rest. Charging makes them a customer; supplying works like sun and wind, until they are empty.
- **Storms** drop branches on cables. Each is a short that burns away in the same flash, so it costs whatever protection opened. The plan shows how long the storm lasts, not when or where something falls; the seed picks one of a few fixed orders.
- **Cooling jackets** raise what a cable can take: low by a quarter, full by half. They use coolant from one shared tank; without it a jacket does nothing. A cold store makes more, as a customer of the grid, and stops when the tank is full.
- **Ice** grows when a jacket is colder than the load of its cable asks for, and creeps to the switch or junction beside it. Full ice locks that part until the current has thawed half of it. The load below which this happens is in the details of the jacket.
- **A flywheel** holds a grid together when no source feeds it: it gives what is missing and takes what is left over. Its speed is the **frequency**, which falls with every shortage and rises with every surplus. Balance keeps it where it is. As soon as a source is back, it returns to 50 Hz. Without a source, sun, wind and batteries give all they have, needed or not.
- **Outages** of a source by the plan are on the plan from the start, with the time it comes back.
- **Generators** supply a fixed current as long as there is fuel, and cannot store any.
- **Motors** draw a multiple of their normal current for the first seconds, every time power comes back.
- **Generated nights** follow entirely from their number: the storm, the high water, the crew, the ferry and the demand, and whether the night is calm, busy or rough. The same number is the same night for everyone, down to the last branch, and does not change with the attempts.
- **Loose clamps** look like any other joint and arc only while they carry enough current. A breaker hears an arc anywhere on what it feeds, never where, and opens if it goes on. A joint that carries that current in silence for a moment is sound, and the board marks it. A load bank adds the current for such a test.
- **New clamps** go on a dead joint that is open on both sides. There are only a few, and the seed picks which joints are loose.

## Components

| Component | You can | It tells you |
| --- | --- | --- |
| Source | – | output against capacity, tripped or not, or when it is back from an outage |
| Junction | turn it | which cable is connected, drawn as a solid line on the knob |
| Breaker | open, close, reset | load against rating, off / on / tripped, and whether it hears an arc |
| Fuse holder | pull or seat a fuse from stock | rating, load, intact / blown / empty |
| Switch | open, close | open or closed contact, no protection |
| Junction box | inspect, repair | insulation, water level, live or dead, and whether the hose lies in it |
| Pump station with a hose | lay the hose in a box | demand, supplied or not |
| Load | – | demand, supplied or not, backup battery left |
| Earthed site | keep it dead | crew at work, or from when to when: energising it is a dead short |
| Timer | move its start | when it closes and opens |
| Solar field, wind farm | – | what it gives now |
| Battery bank | charge, supply, rest | how full it is, and the current in or out |
| Diesel set | run, stop | fuel left, and what it gives |
| Flywheel | – | the frequency, which way it goes, and how much is short or over |
| Cooling jacket | off, low, full | what the cable takes now, and when it is too cold |
| Cold store | make coolant, rest | litres in the tank, and how long they last |
| Clamp joint | replace the clamp | current, and untested / sound / new; never that it is loose |
| Load bank | on, off | what it draws, only for testing |

## Winning and losing

**Win** by meeting all objectives with nothing overloaded or shorted and no fuse larger than its cable, and holding that for the time the level asks.

**Lose** when a cable burns through, a backup battery runs empty, a cellar floods, a job runs out of time, the frequency reaches 48 or 52 Hz, or the remaining fuses or clamps can no longer solve the level. Every loss names its cause and gives one concrete tip; a retry is one press away. A tripped breaker alone never ends a shift.

**Grade**, up to three lamps: shift completed, clean work (no more trips and blown fuses than the level allows, no clamp wasted on a sound joint, and the frequency always between 49 and 51 Hz), and finished under par time. Shifts with a clock always last as long, so there the third lamp asks for something else, such as customers that hardly had to wait, or coolant or fuel left in the tank.

**Score**, only in Night Shift: a point for every Ah that reaches a customer, 40 for a finished job or a repaired box, and 10 off for every trip. The third lamp asks for 96 % of what the night is worth at most, which is everyone supplied all night and one trip per branch. The score runs along at the top of the screen, counts for a lost night too, up to that moment, and the best one is kept for every night.

## What the effects mean

| Effect | Meaning |
| --- | --- |
| Electric arcs | contacts opening or closing under load, trips, a blown fuse, power leaving the intake |
| Lightning running along a cable | power arriving, from the side it comes from |
| Red lightning from a breaker or fuse | the way to a short, such as a fallen branch; it stops at the device while the fault is unknown |
| Short crackles on a cable | current; more load crackles more often |
| Pale flicker on a cable | this cable just went dead |
| Current running round a load | this load just got power |
| Amber or green current running round the flywheel | the frequency leaves its band, or is back in it |
| Steady amber crackling | this device or its cable is above its limit |
| Amber lightning over a whole feeder, red sparks on its breaker | a loose clamp arcs somewhere on it; drawn everywhere, because the breaker cannot tell where |
| Smoke | a cable is above its capacity; first warning |
| Fire | that cable is about to burn through |
| Water | this junction box is leaking; a big splash is a wave breaking over it |
| Light frost | this jacket is cooling, or ice is growing on this switch or junction |
| A block of ice with icicles | this switch or junction is frozen and does not move |
| Ice breaking | it moves again |
| Fireworks | shift completed |

Every effect repeats something the board also says in text, shape and icon. Labels and the position of a switch or junction stay in front of the ice. Starlight, psychic force and sand have no meaning on a grid, so they stay out.

## What the sounds mean

All sound is generated in the browser, there are no recordings. Like the effects, a sound always repeats something the board shows, so the game is complete without it.

| Sound | Meaning |
| --- | --- |
| Clicks, clacks and a heavier thunk | your hand on a switch, junction, fuse or breaker |
| Hum | the mains; fuller with more load, and higher or lower with the frequency |
| Rough buzz over the hum | something is above its limit, right now |
| Rising rush | power flowing into dead cables |
| Snaps | a loaded cable; faster when overloaded |
| Uneven spitting | a breaker hears an arc on its feeder |
| Rising or falling notes | customers gaining or losing power, one note each |
| Horn, chime, tick | something arrives, a job is done, a timer switches |
| Motor running up | a motor starting |
| Wood cracking | a branch comes down |
| Bang | a short; its direction stays out of it while the box is unopened |
| Two beeps, three beeps | a cable smokes or the frequency leaves its band, a cable burns |
| Drip | water in a junction box |
| Surf | a wave breaks over a junction box |
| Hiss of a valve | your hand on a cooling jacket or the hose |
| Ticking, then a sharp crack | ice growing on a part, then locking it |
| Glass falling | the ice lets go |

Sound comes from the side of the screen where it happens, starts with the first press, and can be switched off anywhere.

## Look

A quiet, modern control room in the style of the agent components from `ui-vue`: dark cards with thin edges, small type and rounded cable runs. Colour is reserved for electricity and trouble.

- **Board** (after Agent Board, Agent Consensus and Agent Loop): cards joined by cables that meet them in a port. Each feeder has its own colour, which everything behind it takes over, so a rerouted load visibly changes hands. A wider glow and faster pulses mean more current; hollow ports are dead.
- **Work order** (after Model Router): the total load fans out to the customers, and a branch lights up once it has power.
- **Load** (after Agent Timing): what each breaker and fuse carried during the shift, with its limit as a dotted line, overload hatched and trips crossed.
- **Day plan** (after Run Window): in shifts with a clock, a lane for every crew, storm, high water, job and profile, with the load of each breaker below it on the same time axis. The dashed part is a forecast: what the breaker will carry if the board stays as it is. Timers are bars that can be dragged, and the forecast moves along.
- **Frequency**: on an island, a lane between the plan and the breakers draws the frequency so far, with the same dashed forecast. The band to stay in is marked, and a cross shows where everything would shut down.
- **Energy spread** (after Token Flow): with more than one origin, the work order shows bands from each source, field and bank to the customers, as wide as their current.
- **Faults** (after Taint Flow): one pill per kind of trouble, a shield on whatever opened, and a red dashed edge around earthed sites.

The sources and their licence are in [THIRD-PARTY.md](THIRD-PARTY.md).

## Interface principles

- State before spectacle: current, rating and status are always readable, with effects around a component and never over its text for long.
- Danger is never colour alone: always an icon, a word or a shape as well.
- Mouse, touch and keyboard are equal. The board has a wide layout and a tall one for phones, and parts keep a minimum gap on every width, so there is always some cable to see between them.
- Reduced motion replaces particles with a brief glow. No full-screen flashing.
- The clock can be paused or run at half speed, and planning is never punished. In long shifts it can skip ahead; it slows down by itself before anything that needs a hand.

## Teaching

Fifteen short training levels introduce the parts one by one, and with them the panels around the board. A guide points at one thing at a time: it explains with the clock stopped, or asks for an action and moves on once the board shows the result. Where time would run out while someone is still reading, the clock waits for that action too. Working ahead is fine, the guide skips what is already done, and it can be closed. Training has no lamps, only a list of what was learned.

| Training | Parts | Panels |
| --- | --- | --- |
| 1 **Power on** | source, breaker, customer | part details, work order |
| 2 **Junctions** | junction, switch, earthed site | hints |
| 3 **Overload** | feeders, tripping and resetting | load, faults, desk log |
| 4 **Fuses** | fuse holder, cable limit, gauge | picking a fuse in the details |
| 5 **Leaks** | junction box, pump station | repairing in the details, the clock |
| 6 **Day plan** | jobs and crews by the clock | day plan, skipping ahead |
| 7 **Sun and storage** | solar field, battery bank | energy spread |
| 8 **Motors** | starting current, restarting after a trip | load |
| 9 **Timers** | timer | planning first, moving bars, the forecast |
| 10 **Fuse order** | two fuses in a row | faults |
| 11 **Cooling** | cooling jacket, cold store, a frozen switch | faults |
| 12 **Arcs** | clamp joint, load bank, a breaker that hears an arc | faults, replacing in the details |
| 13 **One Hose** | pump station with a hose, two wet boxes | – |
| 14 **Flywheel** | flywheel, a source that goes out, wind and a bank in balance | frequency |
| 15 **Open ring** | a ring in a storm: where to open it, and when to close it | faults |

Each shift names the training that prepares for it, and its briefing offers that one as long as it has not been done.

In the shifts each level introduces one idea and combines it with the previous ones. The briefing names the idea in two or three sentences; hints reveal the reasoning one step at a time.

## Levels

| # | Level | New idea | Status |
| --- | --- | --- | --- |
| 1 | **First Light** | Route power through the right junctions, around two earthed sites | playable |
| 2 | **Short Supply** | Divide loads over limited cables and fit the right fuse in each holder | playable |
| 3 | **Wet Feet** | A leaking junction box shorts a ring: find, isolate, reroute, pump dry, repair | playable |
| 4 | **Two Hands** | Two generators; parallel cables share load, so one overloaded line can be relieved | playable |
| 5 | **By the Clock** | A day plan: customers and a cable crew that come and go at fixed times | playable |
| 6 | **Evening Peak** | Demand rises while the sun goes down; fill a battery bank early, use it late | playable |
| 7 | **Cold Start** | Restart a dead grid from one small generator; motors draw extra on starting | playable |
| 8 | **Night Program** | Everything is planned beforehand: move the timers until the load fits, then watch | playable |
| 9 | **First to Trip** | Selectivity: choose ratings so a fault takes out one street, not the town | playable |
| 10 | **Deep Freeze** | Coolant keeps an undersized cable alive; too much freezes the junction beside it | playable |
| 11 | **Loose Contact** | An intermittent fault: arcing shows up only under load, so test section by section | playable |
| 12 | **Salt Storm** | Wet Feet at scale: several leaks, one pump, and a choice about who goes dark first | playable |
| 13 | **Island Mode** | The mainland cable is out for a night; balance wind, a battery and flexible work on a flywheel | playable |
| 14 | **Night Shift** | A whole night from generated faults, another one for every number, to replay for a score | playable |

## Outside the first version

A level editor, more effects and online scores. The level format is plain data, so an editor or generator can come later without changing the simulation.
