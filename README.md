# Minecraft agents

Two bots that fight mobs in Minecraft, built to compare a hand-written approach with a learning
one. Both start from the same position with the same gear, fight for 60 seconds, and log the same
kind of results.

[![The FSM agent fighting a group of zombies. Click to watch the video.](docs/preview.jpg)](https://youtu.be/i6j9sf0AAwI)

▶️ [Watch the FSM agent in combat on YouTube](https://youtu.be/i6j9sf0AAwI)

| Agent | How it decides |
|---|---|
| **FSM** (`agents/fsmAgent.js`) | Fixed rules: search, approach, attack, flee or eat, depending on health and distance to the nearest mob. The baseline. |
| **Q-learning** (`agents/qlearningAgent.js`) | Learns from reward which key to press: attack, move, jump or idle. Its Q-table is saved, so it keeps learning across runs. |

This was a small research project at JAIST (Ikeda Laboratory), March and April 2026. The code runs
both agents, but no comparison results are published here. An LLM agent was tried and dropped
because API rate limits and latency made real-time control impractical.

## Setup

You need Node.js and a Minecraft Java **1.21.11** server running in offline mode.

```bash
npm install
cp .env.example .env   # set the server host and port
```

- Make the bots `FSM_combat` and `QL_combat` server operators. Each run resets them with `/tp`,
  `/give`, `/clear` and `/effect`.
- Set `combatArena` in `config.js` to the coordinates of your own arena. You also need a way to
  spawn mobs there.
- The API key in `.env.example` is left over from the LLM agent and isn't used.

If a bot won't connect, `node diagnose.js` checks the version and port on localhost.

## Run

```bash
npm run fsm   # rule-based agent
npm run ql    # Q-learning agent
```

Each run writes a JSON file to `results/` with mobs killed, lowest health reached and a full event
log. The Q-learning agent also stores `qtable_combat.json` and `epsilon.json` there. Delete both to
start learning from scratch.

## How the Q-learning agent works

- **State:** own health, distance to the nearest mob and the mob's health, each in a few buckets.
- **Reward:** +1 for an attack in range, +10 for a kill, −20 for dying, minus any damage taken, and
  −0.1 per tick.
- **Exploration:** 30% random actions at first, reduced by 5% after each run, down to a minimum of 5%.

The learning rate and discount factor are in `config.js`.

## Other files

`minecraft-agents-presentation.pptx` and `presenter-script.docx` are from a progress talk, generated
by `slides.js` and `script.js`. The slides describe the Q-learning agent as planned work.
