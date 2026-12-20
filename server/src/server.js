import env from './config/env.js';
import app from './app.js';

app.listen(env.port, () => {
  console.log(`IncidentDesk API server running in ${env.nodeEnv} mode on port ${env.port}`);
});
