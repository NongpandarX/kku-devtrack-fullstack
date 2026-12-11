import { createApp } from './app.js';
import { config } from './config.js';

const { server } = createApp(config);

server.listen(config.port, () => {
  console.log(`KKU DevTrack running at http://localhost:${config.port}`);
});
