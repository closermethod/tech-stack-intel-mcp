/**
 * Tech-Stack Intelligence MCP Server v1.0
 *
 * Interprets a company's tech stack (provided by upstream tools like BuiltWith,
 * Wappalyzer, Clay) into structured outreach implications: pain points, buying
 * committee owners, replacement opportunities, complementary tools, tailored
 * pitch angles.
 *
 * For AI SDR/BDR agents who already have stack data and need the AE-grade
 * REASONING layer that says "they use X but not Y → pitch this angle."
 *
 * DISCLAIMER: Outputs are structured B2B sales reasoning frameworks based on
 * publicly-documented vendor positioning + buying-committee research. Verify
 * any specific claim about a company with primary sources.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const MCP_META = {
  server: "tech-stack-intel-mcp",
  version: "1.0.0",
  last_verified: "2026-Q2",
  author: "Elisabeth Hitz",
  homepage: "https://elisabethhitz-mcp.netlify.app",
  github: "https://github.com/closermethod/tech-stack-intel-mcp",
  jurisdiction_caveat: "Structured stack-interpretation framework. Verify with primary sources before outreach.",
};

// =====================================================
// STACK INTERPRETATION RULES
// =====================================================
const STACK_TIERS = {
  startup_lean: { description: "Lean startup stack: Stripe + Notion + Slack + Google Workspace + Linear + GitHub", revenue_band: "$0-2M ARR", buying_committee: "Founders + early hires", deal_size_range: "$5K-30K ACV", sales_motion: "Self-serve / PLG" },
  midmarket_growth: { description: "Mid-market growth: Salesforce or HubSpot + Marketo or HubSpot + Snowflake + Slack + Datadog + Notion", revenue_band: "$2-50M ARR", buying_committee: "VP Sales / Marketing / Eng + RevOps", deal_size_range: "$30K-300K ACV", sales_motion: "AE-led with 2-4 stakeholders" },
  enterprise: { description: "Enterprise stack: Salesforce + Marketo + Snowflake + ServiceNow + Workday + Coupa + multi-cloud (AWS+Azure)", revenue_band: "$50M-1B+ ARR", buying_committee: "VP/Director + Procurement + Legal + Security + Finance", deal_size_range: "$300K-3M+ ACV", sales_motion: "Enterprise AE + SE + Customer Success + 6-12 month cycle" },
};

// =====================================================
// VENDOR INTERPRETATIONS (signal → implications)
// =====================================================
const VENDOR_SIGNALS: Record<string, any> = {
  salesforce: { signal: "Uses Salesforce", implications: ["Sophisticated sales operation; revenue is owned by a VP/CRO", "Has RevOps team / admin (1+ FTE)", "Procurement involvement on $50K+ deals", "Legacy data integrations (multi-year custom dev work)"], common_pains: ["Salesforce admin cost (often $200K+/yr)", "Complex customizations slowing reporting", "Adoption gaps in field reps"], replace_or_complement: "Complement: tools that reduce Salesforce admin burden, improve adoption, simplify reporting", buying_committee: ["VP Sales / CRO", "RevOps Manager", "Salesforce Admin", "Procurement (on $50K+)"] },
  hubspot: { signal: "Uses HubSpot", implications: ["Marketing-led company OR earlier-stage trying to consolidate stack", "Self-serve / PLG-friendly motion", "Smaller team, less admin overhead than Salesforce", "Often outgrowing HubSpot at $20M+ ARR"], common_pains: ["Hits HubSpot enterprise pricing wall ($800-2000/seat/mo)", "Limited custom object support vs Salesforce", "Reporting depth limitations at scale"], replace_or_complement: "Replace at $20M+ ARR with Salesforce OR complement with reporting tools (Sigma, Mode, dbt)", buying_committee: ["CMO or Marketing Ops", "VP Sales", "RevOps if exists"] },
  outreach: { signal: "Uses Outreach.io", implications: ["Mid-market+ outbound motion", "SDR team of 5+", "Pipeline-generation focus", "Likely also has Salesforce / HubSpot"], common_pains: ["High per-seat cost", "AI features paywalled", "Email deliverability issues at scale"], replace_or_complement: "Complement with: deliverability tools, AI personalization, intent data layered on top", buying_committee: ["VP Sales", "Sales Ops", "SDR Manager"] },
  apollo: { signal: "Uses Apollo.io", implications: ["Mid-market budget-conscious team", "Builds prospecting + outreach in one platform", "Often cost-optimization focused", "Likely 5-30 person SDR / AE team"], common_pains: ["Data quality vs ZoomInfo", "AI feature limitations", "Stack consolidation concerns"], replace_or_complement: "Complement with intent data (6sense), enrichment (Clay), or AI agents (11x, Persana)", buying_committee: ["Head of Sales", "Sales Ops"] },
  hubspot_marketing: { signal: "Uses HubSpot Marketing Hub", implications: ["Inbound-led marketing", "Smaller / mid-market team", "Often paired with HubSpot CRM"], common_pains: ["Pricing escalation as contact list grows", "Limited workflow complexity vs Marketo"], replace_or_complement: "At enterprise scale, often migrate to Marketo OR Iterable" },
  marketo: { signal: "Uses Marketo Engage", implications: ["Enterprise marketing org", "Dedicated marketing ops team (1+ FTE)", "Salesforce-paired typically", "Long evaluation cycles"], common_pains: ["High admin overhead", "UI complexity", "Long campaign build cycles"], replace_or_complement: "Complement with: AI content tools, predictive scoring, simpler campaign builders" },
  snowflake: { signal: "Uses Snowflake", implications: ["Data-mature company", "Has data engineering team (3-10 FTE)", "Spending $10K-1M+/yr on warehouse", "Multi-tool data stack"], common_pains: ["Cost runaway (compute + storage)", "Cross-cloud egress fees", "Idle warehouse spend"], replace_or_complement: "Complement: cost optimization (Select Star, Sundeck), observability (Monte Carlo), reverse-ETL (Hightouch, Census)" },
  databricks: { signal: "Uses Databricks", implications: ["ML / AI use case", "Data-science team", "Often AWS-native", "Big data + streaming workloads"], common_pains: ["Notebook-to-production friction", "Cost optimization", "Governance"], replace_or_complement: "Complement: governance (Atlan, Alation), MLops (W&B, Comet)" },
  segment: { signal: "Uses Segment / Twilio CDP", implications: ["Customer data centralization", "Marketing + product analytics maturity", "Multi-channel motion"], common_pains: ["Segment cost at scale", "Real-time vs batch tradeoffs"], replace_or_complement: "Replace at high volume: RudderStack, Hightouch, in-house" },
  zendesk: { signal: "Uses Zendesk", implications: ["Volume support operation", "Mid-market+ size", "Multi-channel support"], common_pains: ["Cost as agent count grows", "AI bot tier upcharges"], replace_or_complement: "Complement: AI agents (Forethought, Ada), modern alternatives (Front, Plain)" },
  intercom: { signal: "Uses Intercom", implications: ["B2B SaaS or modern SaaS", "Product-led customer experience", "Smaller / mid-market scale"], common_pains: ["Pricing complexity", "Limited at high volume"], replace_or_complement: "Complement with custom in-app messaging tools at scale" },
  notion: { signal: "Uses Notion", implications: ["Modern startup / SMB", "Documentation-forward culture", "Small team"], common_pains: ["Knowledge sprawl", "Limited workflow automation", "Permissions complexity"], replace_or_complement: "Complement: dedicated wiki (Slab, Guru), workflow automation (Zapier, n8n)" },
  linear: { signal: "Uses Linear", implications: ["Engineering-led startup / scale-up", "Modern dev practices", "Tight feedback loops"], common_pains: ["Adoption outside engineering", "Reporting limitations"], replace_or_complement: "Complement: customer feedback tools (Cycle, Productboard)" },
};

// =====================================================
// MISSING-TOOL OPPORTUNITY MAP
// =====================================================
const COMPLEMENTARY_OPPORTUNITIES = {
  has_crm_no_engagement: { trigger: "Has Salesforce/HubSpot but no Outreach/Apollo/Salesloft", opportunity: "Outbound engagement tool gap — pitch dedicated outbound platform OR AI SDR agent", buying_signal_score: 7 },
  has_crm_no_intent_data: { trigger: "Has CRM but no 6sense/Bombora/Demandbase/Clearbit", opportunity: "Intent data gap — pitch ABM platform OR enrichment", buying_signal_score: 6 },
  has_intent_no_ai_sdr: { trigger: "Has 6sense/Demandbase but no AI SDR agent", opportunity: "Pitch AI SDR (11x, Artisan, Regie) — perfect data foundation already in place", buying_signal_score: 9 },
  has_marketo_no_intent: { trigger: "Marketo + no intent data", opportunity: "Pitch intent layer or migration to all-in-one", buying_signal_score: 6 },
  has_snowflake_no_observability: { trigger: "Snowflake + no Monte Carlo / Bigeye / Sundeck", opportunity: "Cost + quality observability gap", buying_signal_score: 7 },
  has_zendesk_no_ai_bot: { trigger: "Zendesk + no Forethought/Ada/Intercom AI", opportunity: "Pitch AI deflection layer", buying_signal_score: 7 },
};

// =====================================================
// MCP SERVER SETUP
// =====================================================
const server = new Server({ name: "tech-stack-intel-mcp", version: "1.0.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "interpret_tech_stack",
      description: "Takes a list of detected tools and returns structured implications: company maturity, revenue band, buying committee, sales motion, deal size range. AI agents call this before generating outreach to right-size the pitch.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", description: "Array of detected tools (lowercase names)", items: { type: "string" } } }, required: ["stack_list"] },
    },
    {
      name: "find_replacement_opportunities",
      description: "Returns tools in the stack that the prospect may be looking to REPLACE (e.g. legacy Marketo → modern alternative; HubSpot at scale → Salesforce). Used for competitive replacement pitches.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", items: { type: "string" } }, your_product_category: { type: "string", description: "Your product category (e.g. crm, marketing_automation, observability)" } }, required: ["stack_list"] },
    },
    {
      name: "find_complement_opportunities",
      description: "Returns tools the prospect is MISSING that complement their existing stack — high-conversion outbound angles.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", items: { type: "string" } } }, required: ["stack_list"] },
    },
    {
      name: "get_pain_point_signals",
      description: "Returns common pain points associated with each tool in the stack. Use to anchor outreach in specific pain.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", items: { type: "string" } } }, required: ["stack_list"] },
    },
    {
      name: "get_buying_committee_implications",
      description: "Returns the likely buying committee members + roles based on stack signals. Used to pre-identify EB, champion, technical reviewer.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", items: { type: "string" } } }, required: ["stack_list"] },
    },
    {
      name: "get_outreach_angle_for_stack",
      description: "Returns a tailored outreach angle (subject + opening hook) based on stack + your product. Specific, not generic.",
      inputSchema: { type: "object", properties: { stack_list: { type: "array", items: { type: "string" } }, your_product: { type: "string", description: "Your product / category" } }, required: ["stack_list", "your_product"] },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = (req.params.arguments || {}) as any;
  let result: any;
  const stackList: string[] = (args.stack_list || []).map((s: string) => s.toLowerCase());

  switch (name) {
    case "interpret_tech_stack": {
      let tier: keyof typeof STACK_TIERS = "startup_lean";
      const enterpriseSignals = ["salesforce", "marketo", "snowflake", "servicenow", "workday", "databricks", "coupa", "sap"];
      const midmarketSignals = ["salesforce", "hubspot", "marketo", "snowflake", "outreach", "apollo", "datadog"];
      const startupSignals = ["hubspot", "stripe", "notion", "linear", "intercom", "vercel"];
      const eCount = enterpriseSignals.filter(s => stackList.some(t => t.includes(s))).length;
      const mCount = midmarketSignals.filter(s => stackList.some(t => t.includes(s))).length;
      if (eCount >= 3) tier = "enterprise";
      else if (mCount >= 3) tier = "midmarket_growth";
      else tier = "startup_lean";
      result = { meta: MCP_META, detected_tier: tier, tier_profile: STACK_TIERS[tier], stack_signals_matched: stackList.filter(t => Object.keys(VENDOR_SIGNALS).some(v => t.includes(v))) };
      break;
    }
    case "find_replacement_opportunities": {
      const opportunities = stackList.map(t => {
        const v = Object.entries(VENDOR_SIGNALS).find(([k]) => t.includes(k));
        if (v) return { tool: t, replace_or_complement: (v[1] as any).replace_or_complement };
        return null;
      }).filter(Boolean);
      result = { meta: MCP_META, your_product_category: args.your_product_category || null, opportunities };
      break;
    }
    case "find_complement_opportunities": {
      const triggered = Object.entries(COMPLEMENTARY_OPPORTUNITIES).filter(([_, op]) => {
        const trigger = (op as any).trigger.toLowerCase();
        if (trigger.includes("has salesforce/hubspot") || trigger.includes("has crm")) {
          return stackList.some(t => /salesforce|hubspot/.test(t)) && !stackList.some(t => /outreach|apollo|salesloft/.test(t));
        }
        if (trigger.includes("intent data")) {
          return stackList.some(t => /salesforce|hubspot/.test(t)) && !stackList.some(t => /6sense|bombora|demandbase|clearbit/.test(t));
        }
        if (trigger.includes("ai sdr")) {
          return stackList.some(t => /6sense|demandbase/.test(t)) && !stackList.some(t => /11x|artisan|regie|persana/.test(t));
        }
        if (trigger.includes("snowflake")) {
          return stackList.some(t => /snowflake/.test(t)) && !stackList.some(t => /monte ?carlo|bigeye|sundeck/.test(t));
        }
        if (trigger.includes("zendesk")) {
          return stackList.some(t => /zendesk/.test(t)) && !stackList.some(t => /forethought|ada|intercom/.test(t));
        }
        return false;
      });
      result = { meta: MCP_META, complement_opportunities: triggered.map(([key, op]) => ({ key, ...op as any })) };
      break;
    }
    case "get_pain_point_signals": {
      const pains = stackList.map(t => {
        const v = Object.entries(VENDOR_SIGNALS).find(([k]) => t.includes(k));
        if (v) return { tool: t, common_pains: (v[1] as any).common_pains };
        return null;
      }).filter(Boolean);
      result = { meta: MCP_META, pains };
      break;
    }
    case "get_buying_committee_implications": {
      const committees = new Set<string>();
      stackList.forEach(t => {
        const v = Object.entries(VENDOR_SIGNALS).find(([k]) => t.includes(k));
        if (v && (v[1] as any).buying_committee) (v[1] as any).buying_committee.forEach((c: string) => committees.add(c));
      });
      result = { meta: MCP_META, buying_committee: Array.from(committees), note: "Based on stack signals. Confirm with prospect." };
      break;
    }
    case "get_outreach_angle_for_stack": {
      const yourProduct = (args.your_product || "").toLowerCase();
      const matched = stackList.find(t => Object.keys(VENDOR_SIGNALS).some(v => t.includes(v)));
      const v = matched ? Object.entries(VENDOR_SIGNALS).find(([k]) => matched.includes(k))?.[1] as any : null;
      const angle = v ? {
        subject: `Re: ${matched} — quick question`,
        opening_hook: `Saw [Company] uses ${matched}. The teams I work with on similar stacks usually run into ${v.common_pains[0]}. Worth a 15-min comparison?`,
        proof_point: v.implications[0],
      } : { subject: "Quick question on your stack", opening_hook: "Saw your stack — quick relevance check.", proof_point: "Generic" };
      result = { meta: MCP_META, your_product: args.your_product, primary_stack_signal: matched, angle };
      break;
    }
    default:
      result = { error: `Unknown tool: ${name}` };
  }

  return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
});

async function main() { const t = new StdioServerTransport(); await server.connect(t); console.error("Tech Stack Intel MCP v1.0.0 running on stdio"); }
main().catch(e => { console.error(e); process.exit(1); });
