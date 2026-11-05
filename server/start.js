// Entry point. Checks the Node version and loads .env before starting the server.
// Kept free of other imports so the version message shows even on old Node.
const major = Number(process.versions.node.split('.')[0]);
if (major < 24) {
  console.error(`CyberSpace needs Node.js 24 or newer. You have ${process.versions.node}.`);
  console.error('Download the LTS version from https://nodejs.org, then run the command again.');
  process.exit(1);
}

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

await import('./server.js');
