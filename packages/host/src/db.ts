import type { CaptureEvent, Decision, Policy, Ticket } from "@proppane/core/src/types.js";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS parties (
  tenant_id text NOT NULL,
  phone text NOT NULL,
  kind text NOT NULL,
  PRIMARY KEY (tenant_id, phone)
);
CREATE TABLE IF NOT EXISTS policies (
  version integer PRIMARY KEY,
  body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS decisions (
  trigger_id text PRIMARY KEY,
  tenant_id text NOT NULL,
  kind text NOT NULL,
  rule_id text,
  reason text,
  decision jsonb NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  id text PRIMARY KEY,
  tenant_id text NOT NULL,
  party text NOT NULL,
  status text NOT NULL,
  summary text NOT NULL,
  mandate jsonb,
  created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS captures (
  id text PRIMARY KEY,
  tenant_id text NOT NULL,
  party text NOT NULL,
  channel text NOT NULL,
  from_phone text NOT NULL,
  body text NOT NULL,
  received_at timestamptz NOT NULL
);
`;

export interface DecisionRecord {
  triggerId: string;
  tenantId: string;
  kind: Decision["kind"];
  ruleId?: string;
  reason?: string;
  decision: Decision;
  createdAt: string;
}

export interface Store {
  init(): Promise<void>;
  close(): Promise<void>;
  upsertParty(p: { tenantId: string; phone: string; kind: string }): Promise<void>;
  getPolicy(): Promise<Policy | null>;
  savePolicy(p: Policy): Promise<void>;
  hasDecision(triggerId: string): Promise<boolean>;
  saveDecision(r: DecisionRecord): Promise<void>;
  listDecisions(): Promise<DecisionRecord[]>;
  saveTicket(t: Ticket): Promise<void>;
  listTickets(): Promise<Ticket[]>;
  saveCapture(e: CaptureEvent): Promise<void>;
  listCaptures(): Promise<CaptureEvent[]>;
}

export class MemoryStore implements Store {
  private parties = new Map<string, { tenantId: string; phone: string; kind: string }>();
  private policies: Policy[] = [];
  private decisions = new Map<string, DecisionRecord>();
  private tickets = new Map<string, Ticket>();
  private captures = new Map<string, CaptureEvent>();

  async init() {}
  async close() {}
  async upsertParty(p: { tenantId: string; phone: string; kind: string }) {
    this.parties.set(`${p.tenantId}|${p.phone}`, p);
  }
  async getPolicy() {
    const latest = [...this.policies].sort((a, b) => b.version - a.version)[0];
    return latest ? structuredClone(latest) : null;
  }
  async savePolicy(p: Policy) {
    this.policies = this.policies.filter((x) => x.version !== p.version);
    this.policies.push(structuredClone(p));
  }
  async hasDecision(id: string) {
    return this.decisions.has(id);
  }
  async saveDecision(r: DecisionRecord) {
    if (!this.decisions.has(r.triggerId)) this.decisions.set(r.triggerId, structuredClone(r));
  }
  async listDecisions() {
    return [...this.decisions.values()].map((d) => structuredClone(d));
  }
  async saveTicket(t: Ticket) {
    this.tickets.set(t.id, structuredClone(t));
  }
  async listTickets() {
    return [...this.tickets.values()].map((t) => structuredClone(t));
  }
  async saveCapture(e: CaptureEvent) {
    if (!this.captures.has(e.id)) this.captures.set(e.id, structuredClone(e));
  }
  async listCaptures() {
    return [...this.captures.values()].map((e) => structuredClone(e));
  }
}

// Minimal structural type so `pg` is only loaded when a real DATABASE_URL is used.
interface PgPool {
  query(text: string, values?: unknown[]): Promise<{ rows: any[] }>;
  end(): Promise<void>;
}

export class PgStore implements Store {
  private pool!: PgPool;
  constructor(private url: string) {}

  async init() {
    const pg = await import("pg");
    const Pool = (pg as any).default?.Pool ?? (pg as any).Pool;
    this.pool = new Pool({ connectionString: this.url }) as PgPool;
    await this.pool.query(SCHEMA_SQL);
  }
  async close() {
    await this.pool.end();
  }
  async upsertParty(p: { tenantId: string; phone: string; kind: string }) {
    await this.pool.query(
      `INSERT INTO parties (tenant_id, phone, kind) VALUES ($1,$2,$3)
       ON CONFLICT (tenant_id, phone) DO UPDATE SET kind = EXCLUDED.kind`,
      [p.tenantId, p.phone, p.kind],
    );
  }
  async getPolicy() {
    const r = await this.pool.query(`SELECT body FROM policies ORDER BY version DESC LIMIT 1`);
    return r.rows[0] ? (r.rows[0].body as Policy) : null;
  }
  async savePolicy(p: Policy) {
    await this.pool.query(
      `INSERT INTO policies (version, body) VALUES ($1,$2)
       ON CONFLICT (version) DO UPDATE SET body = EXCLUDED.body`,
      [p.version, JSON.stringify(p)],
    );
  }
  async hasDecision(id: string) {
    const r = await this.pool.query(`SELECT 1 FROM decisions WHERE trigger_id = $1`, [id]);
    return r.rows.length > 0;
  }
  async saveDecision(d: DecisionRecord) {
    await this.pool.query(
      `INSERT INTO decisions (trigger_id, tenant_id, kind, rule_id, reason, decision, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (trigger_id) DO NOTHING`,
      [d.triggerId, d.tenantId, d.kind, d.ruleId ?? null, d.reason ?? null, JSON.stringify(d.decision), d.createdAt],
    );
  }
  async listDecisions() {
    const r = await this.pool.query(`SELECT * FROM decisions ORDER BY created_at, trigger_id`);
    return r.rows.map(
      (x): DecisionRecord => ({
        triggerId: x.trigger_id,
        tenantId: x.tenant_id,
        kind: x.kind,
        ruleId: x.rule_id ?? undefined,
        reason: x.reason ?? undefined,
        decision: x.decision,
        createdAt: new Date(x.created_at).toISOString(),
      }),
    );
  }
  async saveTicket(t: Ticket) {
    await this.pool.query(
      `INSERT INTO tickets (id, tenant_id, party, status, summary, mandate, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, summary = EXCLUDED.summary, mandate = EXCLUDED.mandate`,
      [t.id, t.tenantId, t.party, t.status, t.summary, t.mandate ? JSON.stringify(t.mandate) : null, t.createdAt],
    );
  }
  async listTickets() {
    const r = await this.pool.query(`SELECT * FROM tickets ORDER BY created_at, id`);
    return r.rows.map(
      (x): Ticket => ({
        id: x.id,
        tenantId: x.tenant_id,
        party: x.party,
        status: x.status,
        summary: x.summary,
        mandate: x.mandate ?? null,
        createdAt: new Date(x.created_at).toISOString(),
      }),
    );
  }
  async saveCapture(e: CaptureEvent) {
    await this.pool.query(
      `INSERT INTO captures (id, tenant_id, party, channel, from_phone, body, received_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [e.id, e.tenantId, e.party, e.channel, e.from, e.text, e.receivedAt],
    );
  }
  async listCaptures() {
    const r = await this.pool.query(`SELECT * FROM captures ORDER BY received_at, id`);
    return r.rows.map(
      (x): CaptureEvent => ({
        id: x.id,
        tenantId: x.tenant_id,
        party: x.party,
        channel: x.channel,
        from: x.from_phone,
        text: x.body,
        receivedAt: new Date(x.received_at).toISOString(),
      }),
    );
  }
}

/** DATABASE_URL missing or "memory" → MemoryStore; otherwise Postgres. */
export function createStore(env: { DATABASE_URL?: string }): Store {
  const url = env.DATABASE_URL?.trim();
  if (!url || url === "memory") return new MemoryStore();
  return new PgStore(url);
}
