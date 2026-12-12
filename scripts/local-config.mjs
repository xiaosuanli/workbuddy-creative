import { fileURLToPath } from 'node:url';

const config = {
  mcpServers: {
    'xiaosuanli-director': {
      type: 'stdio',
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/server.mjs', import.meta.url))],
      timeout: 90000
    }
  }
};
console.log(JSON.stringify(config, null, 2));
