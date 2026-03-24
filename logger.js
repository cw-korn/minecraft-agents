const fs = require('fs');
const path = require('path');

class Logger {
  constructor(agentName, taskName) {
    this.agentName = agentName;
    this.taskName = taskName;
    this.startTime = Date.now();
    this.events = [];
    this.metrics = {};
  }

  log(message) {
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    const entry = { time: elapsed, message };
    this.events.push(entry);
    console.log(`[${elapsed}s] [${this.agentName}/${this.taskName}] ${message}`);
  }

  setMetric(key, value) {
    this.metrics[key] = value;
    this.log(`Metric: ${key} = ${value}`);
  }

  save() {
    const result = {
      agent: this.agentName,
      task: this.taskName,
      duration: ((Date.now() - this.startTime) / 1000).toFixed(1),
      metrics: this.metrics,
      events: this.events,
      timestamp: new Date().toISOString(),
    };

    const dir = path.join(__dirname, 'results');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);

    const filename = `${this.agentName}_${this.taskName}_${Date.now()}.json`;
    fs.writeFileSync(path.join(dir, filename), JSON.stringify(result, null, 2));
    console.log(`\n✅ Results saved to results/${filename}`);
    return result;
  }
}

module.exports = Logger;