require('dotenv').config();

module.exports = {
  host:    process.env.MINECRAFT_HOST || 'localhost',
  port:    parseInt(process.env.MINECRAFT_PORT) || 25565,
  version: '1.21.11',

  // Task settings
  tasks: {
    combat: { duration: 60 },  // seconds per episode
  },

  // Combat arena spawn point — both bots teleport here at the start of every run.
  // Set these to the coordinates of your arena in-game.
  combatArena: { x: 7, y: -60, z: -10 },

  // FSM agent — how often it re-evaluates state (ms)
  fsmTickInterval: 500,

  // Q-learning agent settings
  qlearning: {
    tickInterval: 500,
    alpha:   0.1,   // learning rate
    gamma:   0.9,   // discount factor
    epsilon: 0.3,   // initial exploration rate (decays each episode)
  },
};
