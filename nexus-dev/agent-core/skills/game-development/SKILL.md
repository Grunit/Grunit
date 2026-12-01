# Game Development Skill

Build playable games, not decorative mock screens.

## Workflow
1. Identify engine, target platform, scene/entry point, and existing gameplay.
2. Define player actions, game state, win/lose conditions, progression, and feedback.
3. Keep gameplay logic separate from rendering and input.
4. Implement one playable slice before expanding content.
5. Add responsive input, pause/restart, and saving where appropriate.
6. Test core loop, edge cases, performance, and platform export.
7. Review asset licensing; do not bundle assets with unclear rights.

## Puzzle checks
- Moves are legal and deterministic.
- Match/clear rules have tests.
- Cascades terminate or have a safeguard.
- Objectives and score come from game state, not animation.
- Animation cannot desync state or block input forever.
- Restart resets the complete game state.

Report platforms, commands, controls, bugs, and actual test results. Never claim a build exists unless generated and verified.
