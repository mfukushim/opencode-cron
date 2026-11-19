> This is a fork of https://github.com/richardanaya/opencode-cron.  
> I have used AI to add support for OpenCode v2 (master branch) and to stabilize the operation of OpenCode v1 (v1 branch).  
> As the code was edited primarily by AI, it has not undergone thorough verification; please keep this in mind.  

# opencode-cron

A cron job scheduler for OpenCode sessions that triggers messages at scheduled intervals.

## Description

This OpenCode plugin provides a lightweight cron job system that allows sessions to schedule automated actions. Jobs are stored in a SQLite database with execution history tracking.

**NOTE: Cron data is stored in `$XDG_CONFIG_HOME/opencode/cron.db`, or `~/.config/opencode/cron.db` when `XDG_CONFIG_HOME` is not set.**

## Installation

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "opencode-cron"
  ]
}
```

## Usage

The plugin provides nine tools for managing cron jobs:

### Tools

- **create_cron_job** - Create a new scheduled job
- **list_cron_jobs** - List all jobs with status and next run time
- **delete_cron_job** - Remove a job by name
- **enable_cron_job** - Enable a disabled job
- **disable_cron_job** - Disable an enabled job
- **start_watching_cron_jobs** - Start the scheduler to auto-trigger jobs
- **stop_watching_cron_jobs** - Stop the job scheduler
- **get_cron_history** - Get execution history for a job
- **check_cron_jobs_watch_status** - Check scheduler status

## API

### create_cron_job

Create a new scheduled job.

**Parameters:**
- `name` (string, required) - Unique job identifier
- `agent_name` (string, required) - Owner identifier used to group jobs
- `schedule` (string, required) - 5-element cron expression (e.g., "*/5 * * * *")
- `message` (string, required) - Message to inject when job fires
- `timezone` (string, optional) - IANA timezone; system timezone is used when omitted

### list_cron_jobs

List all cron jobs with their status, schedule, last run time, and next scheduled run.

- `agent_name` (string, required) - Owner identifier to list jobs for

**Returns:** Array of jobs with name, schedule, enabled status, last run, and next run time

### delete_cron_job

Remove a job by name.

**Parameters:**
- `name` (string, required) - Name of the job to delete
- `agent_name` (string, required) - Owner identifier of the job

### enable_cron_job

Enable a previously disabled job.

**Parameters:**
- `name` (string, required) - Name of the job to enable
- `agent_name` (string, required) - Owner identifier of the job

### disable_cron_job

Disable an enabled job (pauses execution).

**Parameters:**
- `name` (string, required) - Name of the job to disable
- `agent_name` (string, required) - Owner identifier of the job

### start_watching_cron_jobs

Start the scheduler to monitor and execute jobs. When a job's scheduled time arrives, its message is injected into the session.

- `agent_name` (string, required) - Owner identifier to watch

### stop_watching_cron_jobs

Stop the job scheduler.

- `agent_name` (string, required) - Owner identifier to stop watching

**Returns:** Confirmation that the scheduler has been stopped

### get_cron_history

Get execution history for a job.

**Parameters:**
- `name` (string, required) - Name of the job
- `agent_name` (string, required) - Owner identifier of the job
- `limit` (number, optional) - Number of recent executions to return (default: 10)

**Returns:** Array of execution records with timestamp, success status, and any error message

### check_cron_jobs_watch_status

Check whether the scheduler is active for an owner and list its active jobs.

- `agent_name` (string, required) - Owner identifier to inspect

## Cron Expression Format

Uses standard 5-element cron format:
```
* * * * *
│ │ │ │ │
│ │ │ │ └─── Day of week (0-7, where 0 and 7 are Sunday)
│ │ │ └───── Month (1-12)
│ │ └─────── Day of month (1-31)
│ └───────── Hour (0-23)
└─────────── Minute (0-59)
```

Examples:
- `"*/5 * * * *"` - Every 5 minutes
- `"0 9 * * 1"` - Every Monday at 9:00 AM
- `"0 0 * * *"` - Every day at midnight
- `"0 */6 * * *"` - Every 6 hours

## Storage

Cron data is persisted in a SQLite database at `$XDG_CONFIG_HOME/opencode/cron.db` (falling back to `~/.config/opencode/cron.db`). The database includes:
- Jobs table with schedule, message, and enabled status
- Execution history table tracking success/failure

## Diagnostic logging

Console logs are also written as JSON Lines to
`$XDG_CONFIG_HOME/opencode/cron-diagnostics.jsonl`, falling back to
`~/.config/opencode/cron-diagnostics.jsonl`. Each record includes a UTC timestamp,
PID, and plugin `instanceId`. Execution records also include a `runId` to correlate
message submission with completion or failure. Job message bodies are not logged.
The file rotates at 5 MiB, retaining one previous file as `.jsonl.1`.
File logging failures are reported to the console without stopping scheduling.

- `plugin setup started` / `plugin cleanup started`: detect host reloads and shutdowns.
  Cleanup only reports that the host invoked it; OpenCode does not supply its reason.
  A new instance ID without cleanup can indicate abrupt termination; consult host logs.
- `stop watch requested`: includes the owner, session and reason (`tool request` or
  `session.deleted`). Session changes are logged when active jobs are rebuilt.
- `scheduler heartbeat`: every 60 seconds, records active watches, job running/busy
  state and next scheduled times. `gapMs` above 90 seconds is a warning and can help
  identify host sleep or event-loop stalls; it does not establish the cause alone.
- `job execution still pending`: every 60 seconds while execution is unfinished,
  includes the current phase and elapsed time. `phase: session.prompt` identifies
  waiting for message submission to finish. This does not cancel the request.
- `job execution skipped because previous run is busy`: a scheduled occurrence was
  skipped by overlap protection. `event subscription failed` or
  `event subscription ended unexpectedly` identifies lost session-event monitoring.

After loading this version, start the watcher with `start_watching_cron_jobs`.
Watchers still require manual startup after plugin reloads. To investigate a stop,
keep both diagnostic files and compare the instance ID, heartbeat, stop reason,
and the last execution's start/completion records.

## Session lifecycle

When a watched session is deleted, its schedulers are stopped automatically. All schedulers and the database connection are cleaned up when the plugin unloads.

## Requirements

- OpenCode v2
- Runtime dependency: `@opencode/plugin` ^2.0.15

## License

MIT

## Repository

https://github.com/richardanaya/opencode-cron
