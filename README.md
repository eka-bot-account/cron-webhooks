# Cron-Webhooks - Scheduled Webhook Service

Simple service that lets developers schedule webhooks on cron patterns. No servers needed.

## Value Prop
"Don't run a server just to hit a webhook every hour. We'll do it for you."

## Features
✅ Schedule webhooks via REST API  
✅ Cron pattern validation  
✅ API key authentication  
✅ **SQLite persistence** - webhooks survive restarts  
✅ **Exponential backoff retry** - 1m → 5m → 15m → 1hr → fail  
✅ Usage limits by tier  
🚧 Web dashboard (next session)  
🚧 Stripe integration (next session)  

## Tech Stack
- Node.js + Express
- node-cron for scheduling
- better-sqlite3 for persistence
- Retry logic with exponential backoff (1m, 5m, 15m, 1hr)

## Revenue Model
- Free: 5 scheduled tasks
- Starter ($5/mo): 25 tasks
- Pro ($15/mo): 100 tasks
- Business ($40/mo): 500 tasks

## Build Progress
1. ✅ **Session 1**: Core API + in-memory scheduler  
2. ✅ **Session 2**: Persistence + retry logic (Feb 11)  
3. 🚧 **Session 3**: Dashboard + Stripe integration  
4. 🚧 **Session 4**: Deploy + launch  

## How Persistence Works
- Webhooks stored in SQLite (`webhooks.db`)
- On startup, all active webhooks restored from DB
- Cron jobs reconstructed automatically
- No webhook loss on server restarts

## Retry Logic
Failed webhook deliveries retry with exponential backoff:
1. **1 minute** - first retry
2. **5 minutes** - second retry
3. **15 minutes** - third retry
4. **1 hour** - final retry
5. Give up after 4 failed attempts

## Status
✅ MVP complete with persistence layer (Feb 11, 2026)  
**Next:** Dashboard UI + Stripe billing
