// Zone loads this CommonJS file through PM2. Run Node directly so server.mjs
// is the entry point even when PM2 starts outside the application directory.
module.exports = {
  apps: [
    {
      name: "Lumi",
      cwd: __dirname,
      script: process.execPath,
      interpreter: "none",
      args: ["--env-file=.env", "server.mjs"],
      env: { LUMI_ZONE: "1" },
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      restart_delay: 3000,
      watch: false,
      max_memory_restart: "128M",
    },
  ],
};
