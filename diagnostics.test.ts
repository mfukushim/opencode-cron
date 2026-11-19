import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import plugin from "./index";

test("diagnostics preserve lifecycle, blocked execution, correlation and rotation", async () => {
  const root = mkdtempSync(path.join(process.cwd(), ".opencode-cron-test-"));
  const previousRoot = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = root;
  const logFile = path.join(root, "opencode", "cron-diagnostics.jsonl");
  const entries = () => readFileSync(logFile, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const tools = new Map<string, { execute(input: unknown, ctx: { sessionID: string }): Promise<unknown> }>();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  let cleanup: (() => Promise<void> | void) | void;
  try {
    cleanup = await plugin.setup({
      tool: { async transform(cb: any) { cb({ add: (tool: any) => tools.set(tool.name, tool) }); } },
      event: { async *subscribe() {} },
      session: { async prompt() { await pending; } },
    } as never);
    const call = (name: string, input: unknown) => tools.get(name)!.execute(input, { sessionID: "ses_diagnostic" });
    await call("create_cron_job", {
      agent_name: "diagnostic", name: "blocked", schedule: "* * * * * *", message: "PRIVATE_MESSAGE_CONTENT",
    });
    await call("start_watching_cron_jobs", { agent_name: "diagnostic" });
    const deadline = Date.now() + 4000;
    while (!entries().some((e) => e.event === "job execution skipped because previous run is busy")) {
      if (Date.now() > deadline) throw new Error("No blocked execution diagnostic received");
      await Bun.sleep(25);
    }
    await call("stop_watching_cron_jobs", { agent_name: "diagnostic" });
    release();
    while (!entries().some((e) => e.event === "cron job executed successfully")) {
      if (Date.now() > deadline) throw new Error("Execution did not complete after release");
      await Bun.sleep(25);
    }
    await cleanup?.();
    cleanup = undefined;
    const logs = entries();
    expect(new Set(logs.map((e) => e.instanceId)).size).toBe(1);
    expect(logs.every((e) => e.timestamp && e.pid && e.instanceId)).toBe(true);
    const execution = logs.find((e) => e.event === "executing cron job");
    const success = logs.find((e) => e.event === "cron job executed successfully");
    expect(execution.runId).toBe(success.runId);
    expect(logs.find((e) => e.event === "stop watch requested").reason).toBe("tool request");
    expect(logs.at(-1).event).toBe("plugin cleanup completed");
    expect(readFileSync(logFile, "utf8")).not.toContain("PRIVATE_MESSAGE_CONTENT");

    // A new setup rotates a full file and uses a fresh instance ID.
    writeFileSync(logFile, "x".repeat(5 * 1024 * 1024));
    cleanup = await plugin.setup({
      tool: { async transform() {} }, event: { async *subscribe() {} },
    } as never);
    expect(readFileSync(logFile + ".1", "utf8").length).toBe(5 * 1024 * 1024);
    expect(entries()[0].instanceId).not.toBe(execution.instanceId);
  } finally {
    release();
    await cleanup?.();
    if (previousRoot === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previousRoot;
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 10_000);
