require('dotenv').config();
const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const Groq = require('groq-sdk');
const config = require('../config');
const Logger = require('../logger');

// ── Actions per task ────────────────────────────────────────
const TASK_ACTIONS = {
  resourceGathering: ['MINE_BLOCK', 'MOVE_TO_BLOCK', 'WANDER'],
  combat:            ['APPROACH_MOB', 'ATTACK_MOB', 'FLEE', 'WANDER'],
  navigation:        ['EXPLORE', 'AVOID_DANGER'],
};

const VALUABLE_BLOCKS  = ['oak_log', 'birch_log', 'spruce_log', 'stone', 'coal_ore', 'iron_ore'];
const HOSTILE_MOBS     = ['zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'witch'];

function createLLMAgent(taskName, onFinish) {
  const logger     = new Logger('LLMAgent', taskName);
  const taskConfig = config.tasks[taskName];
  const groq       = new Groq({ apiKey: process.env.GROQ_API_KEY });

  const bot = mineflayer.createBot({
    host:     config.host,
    port:     config.port,
    username: `LLM_${taskName}`.slice(0, 16),
    version:  config.version,
    auth:     'offline',
  });

  bot.loadPlugin(pathfinder);

  // ── State ───────────────────────────────────────────────
  let blocksCollected = 0;
  let mobsKilled      = 0;
  let startPos        = null;
  let maxDistance     = 0;
  let actionHistory   = [];
  let isMining        = false;
  let finished        = false;
  let isThinking      = false; // prevents overlapping LLM calls
  let tickInterval    = null;
  let taskTimer       = null;

  // ── Spawn ───────────────────────────────────────────────
  bot.once('spawn', () => {
    logger.log(`LLM Agent spawned for task: ${taskName}`);
    startPos = bot.entity.position.clone();

    const movements = new Movements(bot);
    movements.canDig = true;
    bot.pathfinder.setMovements(movements);

    taskTimer = setTimeout(() => {
      logger.log('Task duration reached.');
      finishTask();
    }, taskConfig.duration * 1000);

    tickInterval = setInterval(() => tick(), config.llmTickInterval);
  });

  // ── Main tick ───────────────────────────────────────────
  async function tick() {
    if (isThinking || finished) return;
    isThinking = true;

    try {
      const state  = getGameState();
      const action = await askLLM(state);
      logger.log(`LLM decided: ${action}`);
      actionHistory.push(action);
      await executeAction(action);
    } catch (err) {
      logger.log(`LLM error: ${err.message}`);
    } finally {
      isThinking = false;
    }

    // Track max distance
    if (startPos) {
      const dist = bot.entity.position.distanceTo(startPos);
      if (dist > maxDistance) maxDistance = dist;
    }
  }

  // ── Build game state snapshot ───────────────────────────
  function getGameState() {
    const nearbyBlocks = [];
    for (const name of VALUABLE_BLOCKS) {
      const block = bot.findBlock({
        matching: bot.registry.blocksByName[name]?.id,
        maxDistance: 16,
      });
      if (block) {
        const dist = bot.entity.position.distanceTo(block.position).toFixed(1);
        nearbyBlocks.push(`${name}(${dist}m)`);
      }
    }

    const nearbyMobs = Object.values(bot.entities)
      .filter(e =>
        e !== bot.entity &&
        HOSTILE_MOBS.includes(e.name) &&
        bot.entity.position.distanceTo(e.position) < 20
      )
      .map(e => `${e.name}(${bot.entity.position.distanceTo(e.position).toFixed(1)}m)`)
      .slice(0, 5);

    const inventory = bot.inventory.items()
      .map(i => `${i.name}x${i.count}`)
      .slice(0, 8);

    return {
      health:      bot.health,
      food:        bot.food,
      nearbyBlocks,
      nearbyMobs,
      inventory,
    };
  }

  // ── Ask Groq (LLaMA) ────────────────────────────────────
  async function askLLM(state) {
    const actions = TASK_ACTIONS[taskName];

    const prompt =
`Task: ${taskName}
Health: ${state.health}/20, Food: ${state.food}/20
Nearby blocks: ${state.nearbyBlocks.length ? state.nearbyBlocks.join(', ') : 'none'}
Nearby mobs:   ${state.nearbyMobs.length   ? state.nearbyMobs.join(', ')   : 'none'}
Inventory:     ${state.inventory.length    ? state.inventory.join(', ')    : 'empty'}

Reply with exactly one action: ${actions.join(', ')}`;

    const response = await groq.chat.completions.create({
      model:      'llama-3.1-8b-instant',
      messages: [
        {
          role:    'system',
          content: 'You are a Minecraft bot controller. Reply with exactly ONE action word from the list given. No explanation, no punctuation — just the single action word.',
        },
        {
          role:    'user',
          content: prompt,
        },
      ],
      max_tokens:  10,
      temperature: 0.2,
    });

    const raw     = response.choices[0]?.message?.content?.trim().toUpperCase() || '';
    const matched = actions.find(a => raw.includes(a));
    return matched || actions[0]; // fallback to first valid action
  }

  // ── Execute the chosen action ───────────────────────────
  async function executeAction(action) {
    const nearestMob   = getNearestMob();
    const nearestBlock = getNearestBlock();

    switch (action) {

      case 'MINE_BLOCK':
        if (!nearestBlock) { wander(); break; }
        if (isMining) break;
        if (bot.entity.position.distanceTo(nearestBlock.position) <= 4) {
          isMining = true;
          bot.dig(nearestBlock)
            .then(() => {
              blocksCollected++;
              logger.log(`Mined block. Total: ${blocksCollected}`);
            })
            .catch(() => {})
            .finally(() => { isMining = false; });
        } else {
          bot.pathfinder.setGoal(
            new goals.GoalBlock(nearestBlock.position.x, nearestBlock.position.y, nearestBlock.position.z)
          );
        }
        break;

      case 'MOVE_TO_BLOCK':
        if (nearestBlock) {
          bot.pathfinder.setGoal(
            new goals.GoalBlock(nearestBlock.position.x, nearestBlock.position.y, nearestBlock.position.z)
          );
        } else {
          wander();
        }
        break;

      case 'APPROACH_MOB':
        if (nearestMob) {
          bot.pathfinder.setGoal(new goals.GoalFollow(nearestMob, 2), true);
        } else {
          wander();
        }
        break;

      case 'ATTACK_MOB':
        if (!nearestMob) { wander(); break; }
        if (bot.entity.position.distanceTo(nearestMob.position) <= 3.5) {
          bot.attack(nearestMob);
        } else {
          bot.pathfinder.setGoal(new goals.GoalFollow(nearestMob, 2), true);
        }
        break;

      case 'FLEE':
      case 'AVOID_DANGER':
        fleeFrom(nearestMob);
        break;

      case 'EXPLORE':
      case 'WANDER':
      default:
        wander();
        break;
    }
  }

  // ── Helpers ─────────────────────────────────────────────
  function getNearestMob() {
    const candidates = Object.values(bot.entities).filter(e =>
      e !== bot.entity &&
      HOSTILE_MOBS.includes(e.name) &&
      bot.entity.position.distanceTo(e.position) < 20
    );
    if (!candidates.length) return null;
    return candidates.reduce((a, b) =>
      bot.entity.position.distanceTo(a.position) <= bot.entity.position.distanceTo(b.position) ? a : b
    );
  }

  function getNearestBlock() {
    for (const name of VALUABLE_BLOCKS) {
      const block = bot.findBlock({
        matching: bot.registry.blocksByName[name]?.id,
        maxDistance: 16,
      });
      if (block) return block;
    }
    return null;
  }

  function wander() {
    const pos = bot.entity.position;
    bot.pathfinder.setGoal(new goals.GoalXZ(
      pos.x + (Math.random() - 0.5) * 20,
      pos.z + (Math.random() - 0.5) * 20,
    ));
  }

  function fleeFrom(entity) {
    if (!entity) { wander(); return; }
    const pos  = bot.entity.position;
    const away = pos.minus(entity.position).normalize().scaled(10).plus(pos);
    bot.pathfinder.setGoal(new goals.GoalXZ(away.x, away.z));
  }

  // ── Events ───────────────────────────────────────────────
  bot.on('entityDead', (entity) => {
    if (HOSTILE_MOBS.includes(entity.name)) {
      mobsKilled++;
      logger.log(`Mob killed: ${entity.name}. Total: ${mobsKilled}`);
    }
  });

  bot.on('death',  ()    => { logger.log('Bot died!'); finishTask(); });
  bot.on('error',  (err) => logger.log(`Error: ${err.message}`));
  bot.on('kicked', (r)   => logger.log(`Kicked: ${r}`));

  // ── Finish ───────────────────────────────────────────────
  function finishTask() {
    if (finished) return;
    finished = true;
    clearInterval(tickInterval);
    clearTimeout(taskTimer);

    const uniqueActions = [...new Set(actionHistory)];

    logger.setMetric('blocksCollected',    blocksCollected);
    logger.setMetric('mobsKilled',         mobsKilled);
    logger.setMetric('maxDistanceTraveled', maxDistance.toFixed(1));
    logger.setMetric('finalHealth',        bot.health);
    logger.setMetric('finalFood',          bot.food);
    logger.setMetric('actionsUsed',        uniqueActions);
    logger.setMetric('totalLLMCalls',      actionHistory.length);

    const result = logger.save();
    bot.quit();
    if (onFinish) onFinish(result);
  }

  return bot;
}

module.exports = { createLLMAgent };
