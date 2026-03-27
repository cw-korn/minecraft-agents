require('dotenv').config();

module.exports = {
  host:    process.env.MINECRAFT_HOST || 'localhost',
  port:    parseInt(process.env.MINECRAFT_PORT) || 25565,
  version: '1.21.11',

  // Task settings
  tasks: {
    combat: { duration: 60 },  // seconds per episode
  },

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
