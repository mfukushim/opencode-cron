import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import * as path from "node:path";
import plugin from "./index";

type RegisteredTool = {
  execute(input: unknown, context: { sessionID: string }): Promise<{ content?: string }>;
};

const tools = new Map<string, RegisteredTool>();
const testConfigRoot = mkdtempSync(path.join(process.cwd(), ".opencode-cron-test-"));
process.env.XDG_CONFIG_HOME = testConfigRoot;

let cleanup: (() => Promise<void> | void) | void;

beforeAll(async () => {
  const context = {
    tool: {
      async transform(callback: (editor: { add(tool: RegisteredTool & { name: string }): void }) => void) {
        callback({ add: (tool) => tools.set(tool.name, tool) });
        return { async dispose() {} };
      },
    },
    event: {
      async *subscribe() {},
    },
    session: {
      async prompt() {},
    },
  };

  cleanup = await plugin.setup(context as never);
});

afterAll(async () => {
  await cleanup?.();
  rmSync(testConfigRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe("OpenCode v2 plugin", () => {
  test("registers all cron tools", () => {
    expect(Array.from(tools.keys()).sort()).toEqual([
      "check_cron_jobs_watch_status",
      "create_cron_job",
      "delete_cron_job",
      "disable_cron_job",
      "enable_cron_job",
      "get_cron_history",
      "list_cron_jobs",
      "start_watching_cron_jobs",
      "stop_watching_cron_jobs",
    ]);
  });

  test("runs the cron job management lifecycle", async () => {
    const toolContext = { sessionID: "ses_test" };
    const owner = "test-owner";
    const job = "test-job";

    const created = await tools.get("create_cron_job")!.execute({
      agent_name: owner,
      name: job,
      schedule: "0 9 * * 1-5",
      message: "Run the scheduled test",
      timezone: "Asia/Tokyo",
    }, toolContext);
    expect(created.content).toContain("created");

    const listed = await tools.get("list_cron_jobs")!.execute({ agent_name: owner }, toolContext);
    expect(listed.content).toContain(job);

    expect((await tools.get("disable_cron_job")!.execute({ agent_name: owner, name: job }, toolContext)).content).toContain("disabled");
    expect((await tools.get("enable_cron_job")!.execute({ agent_name: owner, name: job }, toolContext)).content).toContain("enabled");
    expect((await tools.get("start_watching_cron_jobs")!.execute({ agent_name: owner }, toolContext)).content).toContain("started");
    expect((await tools.get("check_cron_jobs_watch_status")!.execute({ agent_name: owner }, toolContext)).content).toContain("ACTIVE");
    expect((await tools.get("stop_watching_cron_jobs")!.execute({ agent_name: owner }, toolContext)).content).toContain("stopped");
    expect((await tools.get("get_cron_history")!.execute({ agent_name: owner, name: job }, toolContext)).content).toContain("No execution history");
    expect((await tools.get("delete_cron_job")!.execute({ agent_name: owner, name: job }, toolContext)).content).toContain("deleted");
  });
});
