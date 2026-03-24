const mc = require('mineflayer-pathfinder') // just to check it loads
const mineflayer = require('mineflayer')

const VERSION = '1.21.11'
const PORT = 25565

console.log(`Trying to connect as version ${VERSION} on port ${PORT}...`)

const bot = mineflayer.createBot({
  host: 'localhost',
  port: PORT,
  username: 'DiagBot',
  version: VERSION,
  auth: 'offline',
})

bot.once('spawn', () => {
  console.log('SUCCESS: Bot spawned! Version is correct.')
  bot.quit()
  process.exit(0)
})

bot.on('kicked', (reason) => {
  console.log('KICKED:', reason)
  process.exit(1)
})

bot.on('error', (err) => {
  console.log('ERROR:', err.message)
  process.exit(1)
})

setTimeout(() => {
  console.log('TIMEOUT: no response in 10s')
  process.exit(1)
}, 10000)
