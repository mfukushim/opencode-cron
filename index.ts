import { Plugin } from "@opencode/plugin";
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import * as path from "path";
import { Database } from "bun:sqlite";
import { Cron } from "croner";

// =============================================================================
// Types
// =============================================================================

interface CronJob {
  name: string;
  agent_name: string;
  schedule: string;
  timezone: string | null;
  message: string;
  enabled: number;
  created_at: number;
  last_run: number | null;
}

interface CronHistory {
  job_name: string;
  executed_at: number;
  success: number;
  error_message: string | null;
}

// =============================================================================
// Database
// =============================================================================

let dbFile: string | null = null;
let db: Database | null = null;

// Track active Croner job instances per agent
const activeCronJobs = new Map<string, Map<string, Cron>>();
const activeCronSessions = new Map<string, string>();

type LogLevel = "debug" | "info" | "warn" | "error";
type LogDetails = Record<string, unknown>;
type CronClient = Plugin.Context;

const diagnostics = new WeakMap<CronClient, {
  instanceId: string; logFile: string; startedAt: number;
  timers: Set<ReturnType<typeof setInterval>>;
}>();

function jobSnapshot(agentName: string) {
  return Array.from(activeCronJobs.get(agentName)?.entries() ?? []).map(([name, job]) => ({
    name,
    running: job.isRunning(),
    busy: job.isBusy(),
    stopped: job.isStopped(),
    nextRun: job.nextRun()?.toISOString() ?? null,
  }));
}

function writeCronLog(
  client: CronClient,
  level: LogLevel,
  message: string,
  extra?: LogDetails
): void {
  const details = {
    timestamp: new Date().toISOString(),
    pid: process.pid,
    instanceId: diagnostics.get(client)?.instanceId,
    ...extra,
  };
  console[level](`[opencode-cron] ${message}`, details);
  const diagnostic = diagnostics.get(client);
  if (!diagnostic) return;
  try {
    // Bound disk usage to the current file plus one previous file (about 10 MiB).
    let size = 0;
    try { size = statSync(diagnostic.logFile).size; } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (size >= 5 * 1024 * 1024) renameSync(diagnostic.logFile, `${diagnostic.logFile}.1`);
    appendFileSync(diagnostic.logFile, JSON.stringify({ level, event: message, ...details }) + "\n", { mode: 0o600 });
  } catch (error) {
    // Diagnostic failures must not stop scheduling or obscure the original error.
    console.error("[opencode-cron] diagnostic file write failed", error);
  }
}

function cronLog(client: CronClient, message: string, details?: LogDetails): void {
  writeCronLog(client, "info", message, details);
}

function cronWarn(client: CronClient, message: string, details?: LogDetails): void {
  writeCronLog(client, "warn", message, details);
}

function cronError(
  client: CronClient,
  message: string,
  error: unknown,
  details?: LogDetails
): void {
  writeCronLog(client, "error", message, {
    ...details,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
}

async function getDbFile(_client: CronClient): Promise<string> {
  if (!dbFile) {
    const configRoot = process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config");
    const configDirectory = path.join(configRoot, "opencode");
    mkdirSync(configDirectory, { recursive: true });
    dbFile = path.join(configDirectory, "cron.db");
  }
  return dbFile;
}

async function getDatabase(client: CronClient): Promise<Database> {
  if (!db) {
    const file = await getDbFile(client);
    db = new Database(file);
    
    // Enable WAL mode for better concurrency
    // db.run("PRAGMA journal_mode = WAL");
    
    // Create the cron_jobs table (with timezone column)
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        owner TEXT NOT NULL,
        schedule TEXT NOT NULL,
        timezone TEXT,
        message TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        last_run INTEGER
      )
    `);
    
    // Add timezone column if it doesn't exist (migration)
    try {
      db.exec(`ALTER TABLE cron_jobs ADD COLUMN timezone TEXT`);
    } catch (e) {
      // Column already exists, ignore error
    }
    
    // Create unique index on name+agent_name for fast lookups and uniqueness
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_cron_jobs_name_owner ON cron_jobs(name, owner)
    `);
    
    // Create index on agent_name for filtering by agent_name
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_jobs_owner ON cron_jobs(owner)
    `);
    
    // Create index on enabled for watch queries
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_jobs_enabled ON cron_jobs(enabled)
    `);
    
    // Create the execution history table
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_name TEXT NOT NULL,
        executed_at INTEGER NOT NULL,
        success INTEGER NOT NULL DEFAULT 1,
        error_message TEXT,
        FOREIGN KEY (job_name) REFERENCES cron_jobs(name)
      )
    `);
    
    // Create index on job_name for history lookups
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_history_job_name ON cron_history(job_name)
    `);
    
    // Create index on executed_at for sorting
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_history_executed_at ON cron_history(executed_at DESC)
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_watches (
        scope TEXT NOT NULL,
        owner TEXT NOT NULL,
        session_id TEXT NOT NULL,
        PRIMARY KEY (scope, owner)
      )
    `);
  }
  return db;
}

async function createCronJob(
  client: CronClient,
  agent_name: string,
  name: string,
  schedule: string,
  timezone: string | null,
  message: string
): Promise<void> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    INSERT INTO cron_jobs (name, owner, schedule, timezone, message, enabled, created_at, last_run)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
  `);
  try {
    stmt.run(name, agent_name, schedule, timezone, message, 1, Date.now());
  } finally {
    stmt.finalize();
  }
}

async function getCronJob(
  client: CronClient,
  agent_name: string,
  name: string
): Promise<CronJob | null> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT name, owner as agent_name, schedule, timezone, message, enabled, created_at, last_run
    FROM cron_jobs
    WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.get(name, agent_name) as CronJob | undefined;
    return result || null;
  } finally {
    stmt.finalize();
  }
}

async function listCronJobs(
  client: CronClient,
  agent_name: string
): Promise<CronJob[]> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT name, owner as agent_name, schedule, timezone, message, enabled, created_at, last_run
    FROM cron_jobs
    WHERE owner = ?
    ORDER BY name ASC
  `);
  try {
    return stmt.all(agent_name) as CronJob[];
  } finally {
    stmt.finalize();
  }
}

async function deleteCronJob(
  client: CronClient,
  agent_name: string,
  name: string
): Promise<boolean> {
  const database = await getDatabase(client);
  
  // First delete history (only for jobs owned by this agent)
  const deleteHistoryStmt = database.prepare(`
    DELETE FROM cron_history WHERE job_name = ? AND EXISTS (
      SELECT 1 FROM cron_jobs WHERE name = ? AND owner = ?
    )
  `);
  try {
    deleteHistoryStmt.run(name, name, agent_name);
  } finally {
    deleteHistoryStmt.finalize();
  }
  
  // Then delete job
  const stmt = database.prepare(`
    DELETE FROM cron_jobs WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}

async function enableCronJob(
  client: CronClient,
  agent_name: string,
  name: string
): Promise<boolean> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET enabled = 1 WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}

async function disableCronJob(
  client: CronClient,
  agent_name: string,
  name: string
): Promise<boolean> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET enabled = 0 WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}

async function updateLastRun(
  client: CronClient,
  agent_name: string,
  name: string,
  timestamp: number
): Promise<void> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET last_run = ? WHERE name = ? AND owner = ?
  `);
  try {
    stmt.run(timestamp, name, agent_name);
  } finally {
    stmt.finalize();
  }
}

async function addHistoryEntry(
  client: CronClient,
  jobName: string,
  executedAt: number,
  success: boolean,
  errorMessage: string | null = null
): Promise<void> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    INSERT INTO cron_history (job_name, executed_at, success, error_message)
    VALUES (?, ?, ?, ?)
  `);
  try {
    stmt.run(jobName, executedAt, success ? 1 : 0, errorMessage);
  } finally {
    stmt.finalize();
  }
}

async function getCronHistory(
  client: CronClient,
  agent_name: string,
  name: string,
  limit: number = 10
): Promise<CronHistory[]> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT ch.job_name, ch.executed_at, ch.success, ch.error_message
    FROM cron_history ch
    INNER JOIN cron_jobs cj ON ch.job_name = cj.name
    WHERE ch.job_name = ? AND cj.owner = ?
    ORDER BY ch.executed_at DESC
    LIMIT ?
  `);
  try {
    return stmt.all(name, agent_name, limit) as CronHistory[];
  } finally {
    stmt.finalize();
  }
}

async function getEnabledJobs(
  client: CronClient,
  agent_name: string
): Promise<CronJob[]> {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT name, owner as agent_name, schedule, timezone, message, enabled, created_at, last_run
    FROM cron_jobs
    WHERE enabled = 1 AND owner = ?
    ORDER BY name ASC
  `);
  try {
    return stmt.all(agent_name) as CronJob[];
  } finally {
    stmt.finalize();
  }
}

// =============================================================================
// Cron Scheduling (using croner library native scheduling)
// =============================================================================

/**
 * Calculate the next run time for a cron schedule with optional timezone.
 * Returns ISO string or null if schedule is invalid.
 */
function getNextRunTime(schedule: string, timezone?: string | null): string | null {
  try {
    const options: { timezone?: string } = {};
    if (timezone) {
      options.timezone = timezone;
    }
    const job = new Cron(schedule, options);
    const nextRun = job.nextRun();
    return nextRun?.toISOString() || null;
  } catch (error) {
    return null;
  }
}

/**
 * Validate a cron schedule expression.
 */
function isValidSchedule(schedule: string): boolean {
  try {
    new Cron(schedule);
    return true;
  } catch (error) {
    return false;
  }
}

// =============================================================================
// Native Cron Watch System (Croner-based)
// =============================================================================

/**
 * Start the cron scheduler using Croner's native scheduling for a specific agent_name.
 * Creates actual Cron instances that run at the exact scheduled time.
 */
async function startCronWatch(
  client: CronClient,
  agent_name: string,
  sessionId: string
): Promise<void> {
  cronLog(client, "start watch requested", { agent_name, sessionId });

  // If the watcher already exists, reconcile DB state into the active Croner jobs.
  if (activeCronJobs.has(agent_name)) {
    await syncActiveCronJobs(client, agent_name, sessionId);
    return;
  }

  const agentJobs = new Map<string, Cron>();
  activeCronJobs.set(agent_name, agentJobs);
  activeCronSessions.set(agent_name, sessionId);

  // Get all enabled jobs for this agent_name
  updateSavedWatchSession(client, agent_name, sessionId);
  const jobs = await getEnabledJobs(client, agent_name);
  
  for (const job of jobs) {
    try {
      const cronJob = createCronerJob(client, sessionId, job);
      if (cronJob) {
        agentJobs.set(job.name, cronJob);
      }
    } catch (error) {
      cronError(client, "failed to create job while starting watch", error, { agent_name, jobName: job.name });
    }
  }

  cronLog(client, "watch started", { agent_name, dbEnabledJobs: jobs.length, activeJobs: agentJobs.size });
}

/**
 * Reconcile enabled database jobs with Croner instances for an already-active watcher.
 */
async function syncActiveCronJobs(
  client: CronClient,
  agent_name: string,
  sessionId: string
): Promise<void> {
  const agentJobs = activeCronJobs.get(agent_name);
  if (!agentJobs) {
    cronLog(client, "sync skipped because watcher is not active", { agent_name, sessionId });
    return;
  }

  const activeSessionId = activeCronSessions.get(agent_name);
  if (activeSessionId && activeSessionId !== sessionId) {
    cronWarn(client, "watch session changed; rebuilding active jobs for new session", {
      agent_name,
      previousSessionId: activeSessionId,
      sessionId,
      activeJobs: agentJobs.size,
    });

    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job for session rebuild", { agent_name, jobName });
    }
    agentJobs.clear();
  }
  activeCronSessions.set(agent_name, sessionId);
  updateSavedWatchSession(client, agent_name, sessionId);

  const enabledJobs = await getEnabledJobs(client, agent_name);
  const enabledJobNames = new Set(enabledJobs.map((job) => job.name));
  let created = 0;
  let stopped = 0;

  for (const [jobName, cronJob] of agentJobs.entries()) {
    if (!enabledJobNames.has(jobName)) {
      cronJob.stop();
      agentJobs.delete(jobName);
      stopped++;
      cronLog(client, "stopped inactive job during sync", { agent_name, jobName });
    }
  }

  for (const job of enabledJobs) {
    if (agentJobs.has(job.name)) {
      continue;
    }

    const cronJob = createCronerJob(client, sessionId, job);
    if (cronJob) {
      agentJobs.set(job.name, cronJob);
      created++;
    }
  }

  cronLog(client, "watch sync completed", {
    agent_name,
    sessionId,
    dbEnabledJobs: enabledJobs.length,
    activeJobs: agentJobs.size,
    created,
    stopped,
  });
}

function stopActiveCronJob(
  client: CronClient,
  agent_name: string,
  name: string
): boolean {
  const agentJobs = activeCronJobs.get(agent_name);
  const cronJob = agentJobs?.get(name);
  if (!agentJobs || !cronJob) {
    cronLog(client, "no active job to stop", { agent_name, jobName: name });
    return false;
  }

  cronJob.stop();
  agentJobs.delete(name);
  cronLog(client, "stopped active job", { agent_name, jobName: name, activeJobs: agentJobs.size });
  return true;
}

/**
 * Create a Croner job instance for a database job.
 */
function createCronerJob(
  client: CronClient,
  sessionId: string,
  job: CronJob
): Cron | null {
  try {
    const options: {
      timezone?: string;
      protect: (cron: Cron) => void;
      start: boolean;
    } = {
      protect: (cron) => cronWarn(client, "job execution skipped because previous run is busy", {
        agent_name: job.agent_name, jobName: job.name, sessionId,
        currentRun: cron.currentRun()?.toISOString() ?? null,
        nextRun: cron.nextRun()?.toISOString() ?? null,
      }),
      start: true,    // Start immediately
    };

    if (job.timezone) {
      options.timezone = job.timezone;
    }

    const cronJob = new Cron(
      job.schedule,
      options,
      async () => {
        await executeCronJob(client, sessionId, job);
      }
    );

    const nextRun = cronJob.nextRun()?.toISOString() || null;
    cronLog(client, "created Croner job", {
      agent_name: job.agent_name,
      jobName: job.name,
      schedule: job.schedule,
      timezone: job.timezone,
      sessionId,
      nextRun,
    });

    return cronJob;
  } catch (error) {
    cronError(client, "error creating Croner job", error, { agent_name: job.agent_name, jobName: job.name });
    return null;
  }
}

/**
 * Stop the cron scheduler for a specific agent_name.
 * Stops all Croner job instances.
 */
function stopCronWatch(client: CronClient, agent_name: string, reason = "tool request"): void {
  db?.query("DELETE FROM cron_watches WHERE scope = ? AND owner = ?").run(watchScope(client), agent_name);
  cronLog(client, "stop watch requested", {
    agent_name, reason, sessionId: activeCronSessions.get(agent_name), jobs: jobSnapshot(agent_name),
  });
  const agentJobs = activeCronJobs.get(agent_name);
  if (agentJobs) {
    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job while stopping watch", { agent_name, jobName });
    }
    agentJobs.clear();
    activeCronJobs.delete(agent_name);
    activeCronSessions.delete(agent_name);
    cronLog(client, "watch stopped", { agent_name });
  } else {
    cronLog(client, "stop watch requested but watcher was not active", { agent_name });
  }
}

/**
 * Stop all cron watches.
 */
function stopAllCronWatches(client: CronClient): void {
  for (const [agent_name, agentJobs] of activeCronJobs.entries()) {
    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job during global shutdown", { agent_name, jobName });
    }
    agentJobs.clear();
  }
  activeCronJobs.clear();
  activeCronSessions.clear();
  cronLog(client, "all watches stopped");
}

/**
 * Check if a cron watch is active for a specific agent_name.
 */
function isCronWatchActive(agent_name: string): boolean {
  return activeCronJobs.has(agent_name);
}

/**
 * Execute a cron job: update last_run, add history, and inject message.
 */
async function executeCronJob(
  client: CronClient,
  sessionId: string,
  job: CronJob
): Promise<void> {
  const executedAt = Date.now();
  const runId = randomUUID();
  let phase = "update last run";
  const pendingWarning = setInterval(() => {
    cronWarn(client, "job execution still pending", {
      agent_name: job.agent_name, jobName: job.name, sessionId, runId,
      phase, elapsedMs: Date.now() - executedAt,
    });
  }, 60_000);
  pendingWarning.unref();
  diagnostics.get(client)?.timers.add(pendingWarning);
  
  try {
    cronLog(client, "executing cron job", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      scheduledAt: executedAt,
      runId,
    });
    
    // Update last run time
    await updateLastRun(client, job.agent_name, job.name, executedAt);

    // Inject the message into the session
    phase = "session.prompt";
    await injectCronMessage(client, sessionId, job, runId);

    // Add history entry only after injection and wake-up succeed
    phase = "write success history";
    await addHistoryEntry(client, job.name, executedAt, true);
    cronLog(client, "cron job executed successfully", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId, elapsedMs: Date.now() - executedAt,
    });
    
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    cronError(client, "failed to execute cron job", error, {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId, phase, elapsedMs: Date.now() - executedAt,
    });
    try {
      await addHistoryEntry(client, job.name, executedAt, false, errorMessage);
    } catch (historyError) {
      cronError(client, "failed to record execution failure", historyError, { runId, jobName: job.name });
    }
  } finally {
    clearInterval(pendingWarning);
    diagnostics.get(client)?.timers.delete(pendingWarning);
  }
}

/**
 * Inject a cron message into a session.
 */
async function injectCronMessage(
  client: CronClient,
  sessionId: string,
  job: CronJob,
  runId: string
): Promise<void> {
  const timestamp = new Date().toISOString();
  
  // Format the injected message
  const injectedText = `[CRON JOB: ${job.name} - ${timestamp}]
${job.message}`;

  try {
    cronLog(client, "injecting cron message", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
    });
    await client.session.prompt({
      sessionID: sessionId,
      text: injectedText,
      delivery: "queue",
      resume: true,
      metadata: {
        source: "opencode-cron",
        cronJob: job.name,
      },
    });
    cronLog(client, "cron message injected and session resumed", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
    });
  } catch (error) {
    cronError(client, "failed to inject cron message", error, {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
    });
    throw error;
  }
}

// =============================================================================
// Plugin Definition
// =============================================================================

interface AgentArgs {
  agent_name: string;
}

interface WatchArgs extends AgentArgs {
  auto_resume?: boolean;
}

function watchScope(client: CronClient): string {
  return JSON.stringify([client.location?.directory ?? process.cwd(), client.location?.workspaceID ?? null]);
}

function updateSavedWatchSession(client: CronClient, owner: string, sessionId: string): void {
  db?.query("UPDATE cron_watches SET session_id = ? WHERE scope = ? AND owner = ?")
    .run(sessionId, watchScope(client), owner);
}

interface JobArgs extends AgentArgs {
  name: string;
}

interface CreateJobArgs extends JobArgs {
  schedule: string;
  message: string;
  timezone?: string;
}

interface HistoryArgs extends JobArgs {
  limit?: number;
}

const agentNameProperty = {
  type: "string",
  minLength: 1,
  description: "Owner identifier for the cron jobs",
} as const;

const jobNameProperty = {
  type: "string",
  minLength: 1,
  description: "Unique job name within the owner",
} as const;

const agentInput = {
  type: "object",
  properties: { agent_name: agentNameProperty },
  required: ["agent_name"],
  additionalProperties: false,
} as const;

const jobInput = {
  type: "object",
  properties: { agent_name: agentNameProperty, name: jobNameProperty },
  required: ["agent_name", "name"],
  additionalProperties: false,
} as const;

const toolContent = (content: string) => ({ content });

export default Plugin.define({
  id: "opencode-cron",
  async setup(ctx) {
    const configRoot = process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config");
    const logFile = path.join(configRoot, "opencode", "cron-diagnostics.jsonl");
    diagnostics.set(ctx, { instanceId: randomUUID(), logFile, startedAt: Date.now(), timers: new Set() });
    try { mkdirSync(path.dirname(logFile), { recursive: true }); } catch (error) {
      console.error("[opencode-cron] diagnostic directory creation failed", error);
    }
    cronLog(ctx, "plugin setup started", { cwd: process.cwd(), logFile, watchRestore: "opt-in" });
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "create_cron_job",
        description: "Create a scheduled cron job with optional IANA timezone support.",
        input: {
          type: "object",
          properties: {
            agent_name: agentNameProperty,
            name: jobNameProperty,
            schedule: {
              type: "string",
              minLength: 1,
              description: "Cron expression, for example */5 * * * *",
            },
            message: { type: "string", minLength: 1, description: "Message to submit when the job fires" },
            timezone: { type: "string", description: "Optional IANA timezone such as America/Los_Angeles" },
          },
          required: ["agent_name", "name", "schedule", "message"],
          additionalProperties: false,
        },
        async execute(input, toolCtx) {
          const args = input as CreateJobArgs;
          try {
            if (!isValidSchedule(args.schedule)) {
              return toolContent(`Error: Invalid cron schedule "${args.schedule}".`);
            }
            if (args.timezone) {
              try {
                new Cron("0 0 * * *", { timezone: args.timezone });
              } catch {
                return toolContent(`Error: Invalid IANA timezone "${args.timezone}".`);
              }
            }

            await createCronJob(ctx, args.agent_name, args.name, args.schedule, args.timezone ?? null, args.message);
            cronLog(ctx, "created cron job in database", {
              agent_name: args.agent_name,
              jobName: args.name,
              schedule: args.schedule,
              timezone: args.timezone ?? null,
              watcherActive: activeCronJobs.has(args.agent_name),
            });
            if (activeCronJobs.has(args.agent_name)) {
              await syncActiveCronJobs(ctx, args.agent_name, toolCtx.sessionID);
            }
            const timezone = args.timezone ? ` (timezone: ${args.timezone})` : "";
            return toolContent(`Cron job "${args.name}" created with schedule "${args.schedule}"${timezone} for agent_name "${args.agent_name}".`);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (message.includes("UNIQUE constraint failed")) {
              return toolContent(`Error: A job named "${args.name}" already exists for agent_name "${args.agent_name}".`);
            }
            return toolContent(`Error creating cron job: ${message}`);
          }
        },
      });

      editor.add({
        name: "list_cron_jobs",
        description: "List cron jobs for an owner, including schedule, status, and next run.",
        input: agentInput,
        async execute(input) {
          const args = input as AgentArgs;
          const jobs = await listCronJobs(ctx, args.agent_name);
          if (jobs.length === 0) return toolContent(`No cron jobs found for agent_name "${args.agent_name}".`);
          const list = jobs.map((job) => {
            const status = job.enabled ? "✓ enabled" : "✗ disabled";
            const lastRun = job.last_run ? new Date(job.last_run).toISOString() : "never";
            const nextRun = job.enabled ? getNextRunTime(job.schedule, job.timezone) ?? "invalid schedule" : "n/a";
            const timezone = job.timezone ? ` [${job.timezone}]` : "";
            return `  - ${job.name}: "${job.schedule}"${timezone} [${status}]\n    message: ${job.message}\n    last: ${lastRun}\n    next: ${nextRun}`;
          }).join("\n");
          return toolContent(`Cron jobs for agent_name "${args.agent_name}" (${jobs.length}):\n${list}`);
        },
      });

      editor.add({
        name: "delete_cron_job",
        description: "Delete a cron job for an owner.",
        input: jobInput,
        async execute(input) {
          const args = input as JobArgs;
          const deleted = await deleteCronJob(ctx, args.agent_name, args.name);
          if (!deleted) return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          stopActiveCronJob(ctx, args.agent_name, args.name);
          cronLog(ctx, "deleted cron job from database", { agent_name: args.agent_name, jobName: args.name });
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" deleted.`);
        },
      });

      editor.add({
        name: "enable_cron_job",
        description: "Enable a disabled cron job for an owner.",
        input: jobInput,
        async execute(input, toolCtx) {
          const args = input as JobArgs;
          const enabled = await enableCronJob(ctx, args.agent_name, args.name);
          if (!enabled) return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          if (activeCronJobs.has(args.agent_name)) {
            await syncActiveCronJobs(ctx, args.agent_name, toolCtx.sessionID);
          }
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" enabled.`);
        },
      });

      editor.add({
        name: "disable_cron_job",
        description: "Disable a cron job for an owner and stop its active schedule.",
        input: jobInput,
        async execute(input) {
          const args = input as JobArgs;
          const disabled = await disableCronJob(ctx, args.agent_name, args.name);
          if (!disabled) return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          stopActiveCronJob(ctx, args.agent_name, args.name);
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" disabled.`);
        },
      });

      editor.add({
        name: "start_watching_cron_jobs",
        description: "Start exact-time scheduling for an owner. Set auto_resume to persist the watch across OpenCode restarts.",
        input: {
          ...agentInput,
          properties: {
            agent_name: agentNameProperty,
            auto_resume: { type: "boolean", description: "Restore this watch and its session after restart. Omit to keep the current setting (initially false)." },
          },
        },
        async execute(input, toolCtx) {
          const args = input as WatchArgs;
          const database = await getDatabase(ctx);
          if (args.auto_resume === true) {
            database.query("INSERT OR REPLACE INTO cron_watches (scope, owner, session_id) VALUES (?, ?, ?)")
              .run(watchScope(ctx), args.agent_name, toolCtx.sessionID);
          } else if (args.auto_resume === false) {
            database.query("DELETE FROM cron_watches WHERE scope = ? AND owner = ?").run(watchScope(ctx), args.agent_name);
          }
          await startCronWatch(ctx, args.agent_name, toolCtx.sessionID);
          const jobs = await getEnabledJobs(ctx, args.agent_name);
          const activeCount = activeCronJobs.get(args.agent_name)?.size ?? 0;
          const autoResume = !!database.query("SELECT 1 FROM cron_watches WHERE scope = ? AND owner = ?").get(watchScope(ctx), args.agent_name);
          return toolContent(`Cron scheduler started for agent_name "${args.agent_name}" with ${activeCount} active job(s) from ${jobs.length} enabled job(s). Auto-resume: ${autoResume ? "enabled" : "disabled"}.`);
        },
      });

      editor.add({
        name: "stop_watching_cron_jobs",
        description: "Stop the cron scheduler for an owner.",
        input: agentInput,
        async execute(input) {
          const args = input as AgentArgs;
          await getDatabase(ctx);
          stopCronWatch(ctx, args.agent_name);
          return toolContent(`Cron scheduler stopped for agent_name "${args.agent_name}".`);
        },
      });

      editor.add({
        name: "get_cron_history",
        description: "Get recent execution history for an owner's cron job.",
        input: {
          type: "object",
          properties: {
            agent_name: agentNameProperty,
            name: jobNameProperty,
            limit: { type: "integer", minimum: 1, maximum: 100, description: "Number of entries (default 10)" },
          },
          required: ["agent_name", "name"],
          additionalProperties: false,
        },
        async execute(input) {
          const args = input as HistoryArgs;
          const history = await getCronHistory(ctx, args.agent_name, args.name, args.limit ?? 10);
          if (history.length === 0) return toolContent(`No execution history found for job "${args.name}" for agent_name "${args.agent_name}".`);
          const list = history.map((entry, index) => {
            const status = entry.success ? "✓ success" : "✗ failed";
            const error = entry.error_message ? ` - Error: ${entry.error_message}` : "";
            return `  ${index + 1}. ${new Date(entry.executed_at).toISOString()} [${status}]${error}`;
          }).join("\n");
          return toolContent(`Execution history for "${args.name}" (${history.length} entries):\n${list}`);
        },
      });

      editor.add({
        name: "check_cron_jobs_watch_status",
        description: "Check whether a cron scheduler is active for an owner.",
        input: agentInput,
        async execute(input) {
          const args = input as AgentArgs;
          cronLog(ctx, "watch status checked", {
            agent_name: args.agent_name, active: isCronWatchActive(args.agent_name),
            sessionId: activeCronSessions.get(args.agent_name), jobs: jobSnapshot(args.agent_name),
          });
          if (!isCronWatchActive(args.agent_name)) {
            return toolContent(`Cron scheduler is NOT ACTIVE for agent_name "${args.agent_name}".`);
          }
          const jobs = activeCronJobs.get(args.agent_name);
          const sessionId = activeCronSessions.get(args.agent_name) ?? "unknown";
          const names = jobs ? Array.from(jobs.keys()).join(", ") : "";
          return toolContent(`Cron scheduler is ACTIVE for agent_name "${args.agent_name}" in session "${sessionId}" with ${jobs?.size ?? 0} job(s).${names ? ` Active jobs: ${names}` : ""}`);
        },
      });
    });

    const eventController = new AbortController();
    const eventLoop = (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: eventController.signal })) {
          if (event.type !== "session.deleted") continue;
          for (const [agentName, sessionId] of Array.from(activeCronSessions.entries())) {
            if (sessionId === event.data.sessionID) stopCronWatch(ctx, agentName, "session.deleted");
          }
        }
        if (!eventController.signal.aborted) cronWarn(ctx, "event subscription ended unexpectedly");
      } catch (error) {
        if (!eventController.signal.aborted) cronError(ctx, "event subscription failed", error);
      }
    })();

    const database = await getDatabase(ctx);
    const savedWatches = database.query("SELECT owner, session_id FROM cron_watches WHERE scope = ?")
      .all(watchScope(ctx)) as { owner: string; session_id: string }[];
    for (const watch of savedWatches) {
      try {
        await startCronWatch(ctx, watch.owner, watch.session_id);
        cronLog(ctx, "watch restored", { agent_name: watch.owner, sessionId: watch.session_id });
      } catch (error) {
        cronError(ctx, "failed to restore watch", error, { agent_name: watch.owner, sessionId: watch.session_id });
      }
    }

    let lastHeartbeat = Date.now();
    const heartbeat = setInterval(() => {
      const now = Date.now();
      const gapMs = now - lastHeartbeat;
      lastHeartbeat = now;
      writeCronLog(ctx, gapMs > 90_000 ? "warn" : "info", "scheduler heartbeat", {
        gapMs, uptimeMs: now - diagnostics.get(ctx)!.startedAt,
        watches: Array.from(activeCronJobs.keys()).map((agent_name) => ({
          agent_name, sessionId: activeCronSessions.get(agent_name), jobs: jobSnapshot(agent_name),
        })),
      });
    }, 60_000);
    heartbeat.unref();
    diagnostics.get(ctx)!.timers.add(heartbeat);
    cronLog(ctx, "plugin setup completed");

    return async () => {
      cronLog(ctx, "plugin cleanup started", {
        reason: "host invoked cleanup", agents: Array.from(activeCronJobs.keys()),
      });
      for (const timer of diagnostics.get(ctx)?.timers ?? []) clearInterval(timer);
      diagnostics.get(ctx)?.timers.clear();
      eventController.abort();
      await eventLoop;
      stopAllCronWatches(ctx);
      db?.close(true);
      db = null;
      dbFile = null;
      cronLog(ctx, "plugin cleanup completed");
    };
  },
});
