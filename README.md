# Power Operator

A browser game about running a small power grid from its control room. The design is in [GDD.md](GDD.md).

```bash
pnpm install
pnpm dev        # http://localhost:4517
pnpm test       # simulation and level tests
pnpm typecheck
pnpm build
```

- `src/sim`: deterministic circuit simulation, no UI or browser code
- `src/levels`: the levels as data
- `src/composables`: game loop, saved progress, alarm and log texts
- `src/audio`: every sound, generated while it plays
- `src/components`: the control room
- `src/effects`: copied canvas effects, see the [note](src/effects/README.md)

The interface adapts components from `ui-vue`; see [THIRD-PARTY.md](THIRD-PARTY.md).

Keyboard: arrow keys move over the board, Enter operates a part, P pauses, M turns the sound on or off. On a timer in the day plan the left and right arrows move its start by a quarter of an hour, with Shift by an hour.
