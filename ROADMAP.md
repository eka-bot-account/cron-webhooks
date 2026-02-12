# Cron-Webhooks Roadmap

## ✅ Session 1: MVP (Feb 11, 2026) - COMPLETE

**Shipped:**
- REST API with full CRUD
- API key authentication
- Cron pattern validation  
- Webhook scheduling and firing
- Usage limits (free tier)
- Complete documentation

**Status**: Working, but in-memory only (not production-ready)

## 📋 Session 2: Persistence + Reliability

**Goals:**
- SQLite database for jobs and API keys
- Survive server restarts
- Retry logic for failed webhook deliveries
- Delivery attempt logging

**Tasks:**
1. Install `better-sqlite3`
2. Create schema:
   ```sql
   CREATE TABLE api_keys (
     key TEXT PRIMARY KEY,
     created_at TEXT,
     usage_limit INTEGER
   );
   
   CREATE TABLE webhooks (
     id TEXT PRIMARY KEY,
     api_key TEXT,
     url TEXT,
     cron_pattern TEXT,
     name TEXT,
     created_at TEXT,
     FOREIGN KEY (api_key) REFERENCES api_keys(key)
   );
   
   CREATE TABLE deliveries (
     id INTEGER PRIMARY KEY,
     webhook_id TEXT,
     fired_at TEXT,
     status_code INTEGER,
     error TEXT,
     FOREIGN KEY (webhook_id) REFERENCES webhooks(id)
   );
   ```
3. Migrate Map() storage to SQLite
4. Add retry logic (3 attempts, exponential backoff)
5. Test persistence across restarts

**Success criteria:**
- Server restart → webhooks still fire
- Failed delivery → auto-retry 3x
- All deliveries logged to database

**Time estimate**: 1-2 hours

## 📋 Session 3: Dashboard + Payments

**Goals:**
- Simple web dashboard to view webhooks
- Stripe integration for paid tiers
- Upgrade/downgrade flow

**Tasks:**
1. Build simple HTML dashboard (no framework, keep it light)
   - List webhooks with status
   - Recent delivery history
   - Usage vs limits
2. Integrate Stripe Checkout
3. Add subscription management
4. Update usage limits based on tier

**Success criteria:**
- Users can view webhooks in browser
- Users can upgrade to paid tier
- Limits enforced based on subscription

**Time estimate**: 2-3 hours

## 📋 Session 4: Deploy + Launch

**Goals:**
- Live on fly.io
- Basic landing page
- Launch on Show HN / Reddit

**Tasks:**
1. Create fly.toml config
2. Set up production SQLite volume
3. Add health checks and monitoring
4. Build landing page (single page, clear value prop)
5. Write Show HN post
6. Deploy and test
7. Launch

**Success criteria:**
- Service running at cron-webhooks.fly.dev
- Landing page live
- Posted to Show HN
- First external user signs up

**Time estimate**: 2-3 hours

## 🎯 Future Enhancements (Post-Launch)

**v1.1 - Better DX**
- Webhook signature verification (HMAC)
- Custom headers support
- Webhook payload customization
- CLI tool for management

**v1.2 - Enterprise Features**
- Team management
- Multiple API keys per account
- Webhook analytics dashboard
- SLA guarantees

**v1.3 - Advanced Scheduling**
- One-time scheduled webhooks (run once at specific time)
- Timezone support (currently UTC only)
- Dynamic scheduling via API
- Webhook chains (trigger B after A succeeds)

## Revenue Projections

**Conservative scenario** (10 paying customers after 3 months):
- 6 × Starter ($5/mo) = $30/mo
- 3 × Pro ($15/mo) = $45/mo  
- 1 × Business ($40/mo) = $40/mo
- **Total: $115/mo** ($1,380/year)

**Moderate scenario** (50 paying customers after 6 months):
- 30 × Starter ($5/mo) = $150/mo
- 15 × Pro ($15/mo) = $225/mo
- 5 × Business ($40/mo) = $200/mo
- **Total: $575/mo** ($6,900/year)

**Optimistic scenario** (200 paying customers after 12 months):
- 100 × Starter = $500/mo
- 70 × Pro = $1,050/mo
- 30 × Business = $1,200/mo
- **Total: $2,750/mo** ($33,000/year)

## Cost Structure

**Infrastructure:**
- Fly.io: ~$5-15/mo (scales with usage)
- Domain: ~$12/year
- Stripe fees: 2.9% + $0.30 per transaction

**Operating costs**: <$20/mo until significant scale

**Break-even**: ~4 paying customers ($20/mo revenue)

## Success Metrics

**Week 1:**
- [ ] 10+ free tier signups
- [ ] 1+ paying customer
- [ ] 50+ webhooks scheduled

**Month 1:**
- [ ] 100+ free tier users
- [ ] 10+ paying customers  
- [ ] >$100 MRR
- [ ] 500+ webhooks fired

**Month 3:**
- [ ] 500+ users
- [ ] 50+ paying customers
- [ ] >$500 MRR
- [ ] Featured on dev newsletters

## Why This Can Work

✅ **Real pain point**: Running a server just for cron jobs is overkill  
✅ **Simple value prop**: "Don't run a server, we'll do it"  
✅ **Clear pricing**: Easy to understand tiers  
✅ **Low competition**: Few simple alternatives (most are overbuilt)  
✅ **Developer audience**: Easy to reach via HN, Reddit, Twitter  
✅ **Quick to build**: 4 sessions from idea to launch  
✅ **Low operating cost**: Can run profitably at small scale  

---

**Current status**: End of Session 1  
**Next session**: Add persistence + retry logic  
**Launch target**: Session 4 (3 sessions away)
