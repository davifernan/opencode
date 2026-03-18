import { Server } from "../../server/server"
import { cmd } from "./cmd"
import { withNetworkOptions, resolveNetworkOptions } from "../network"
import { Flag } from "../../flag/flag"
import { Workspace } from "../../control-plane/workspace"
import { Project } from "../../project/project"
import { Installation } from "../../installation"
import { Log } from "../../util/log"

const log = Log.create({ service: "serve-command" })

export const ServeCommand = cmd({
  command: "serve",
  builder: (yargs) => withNetworkOptions(yargs),
  describe: "starts a headless opencode server",
  handler: async (args) => {
    if (!Flag.OPENCODE_SERVER_PASSWORD) {
      console.log("Warning: OPENCODE_SERVER_PASSWORD is not set; server is unsecured.")
    }
    const opts = await resolveNetworkOptions(args)
    const server = Server.listen(opts)
    const startedAt = Date.now()
    console.log(`opencode server listening on http://${server.hostname}:${server.port}`)
    log.info("serve started", {
      hostname: server.hostname,
      port: server.port,
    })

    // Keep the Bun event loop alive with a ref'd interval.
    // `await new Promise(() => {})` alone is not sufficient: if the HTTP server handle is
    // dropped (e.g., due to an unhandled exception in a request handler or memory pressure
    // causing Bun to release the socket), the event loop drains and Bun exits with code 0.
    // A ref'd setInterval guarantees at least one active handle remains.
    const keepalive = setInterval(() => {
      log.info("serve heartbeat", {
        uptime_ms: Date.now() - startedAt,
      })
    }, 60_000)

    log.info("serve waiting for termination")

    try {
      await new Promise<void>(() => {})
      log.warn("serve wait resolved unexpectedly", {
        uptime_ms: Date.now() - startedAt,
      })
    } finally {
      clearInterval(keepalive)
      log.warn("serve handler exiting", {
        uptime_ms: Date.now() - startedAt,
      })
      await server.stop()
    }
  },
})
