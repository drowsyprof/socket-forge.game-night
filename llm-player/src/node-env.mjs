// Drivers start the seat's MCP bridge with the Node that runs them (process.execPath). In the built
// desktop app that is Electron itself, which runs as plain Node only with ELECTRON_RUN_AS_NODE set,
// so the bridge must get that variable too.

/** The variables the bridge needs to run on this process's Node: ELECTRON_RUN_AS_NODE, if set. */
export function nodeEnv(env = process.env) {
  return env.ELECTRON_RUN_AS_NODE ? { ELECTRON_RUN_AS_NODE: env.ELECTRON_RUN_AS_NODE } : {};
}
