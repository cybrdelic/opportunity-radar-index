import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DOCS_DIR = path.resolve("docs");
fs.mkdirSync(DOCS_DIR, { recursive: true });

const BAD_TITLES = [
  "director", "vice president", " vp ", "head of", "chief ", " cto ", " cio ", " ciso ", " cfo ", " ceo ",
  "manager", "supervisor", "superintendent", "president", "partner", "counsel", "attorney", "lawyer", "paralegal",
  "trainer", "annotat", "rater", "evaluator", "language specialist", "linguist", "translat", "interpret",
  "data entry", "loss prevention", "asset protection", "security guard", "security officer", "physical security",
  "recruiter", "recruiting", "talent acquisition", "human resources", " hr ", "people ops",
  "sales", "account executive", "account manager", "business development", "solutions consultant", "solutions architect",
  "customer success", "customer support", "technical support", "help desk", "helpdesk", "it support", "desktop support",
  "field service", "field engineer", "support engineer", "customer engineer", "solutions engineer", "sales engineer", "pre-sales", "presales",
  "technician", "mechanic", "electrician", "plumber", "machinist", "welder", "operator", "installer",
  "nurse", "therapist", "doctor", "physician", "pharmacist", "clinical", "medical", "dental", "healthcare",
  "accountant", "accounting", "bookkeeper", "payroll", "accounts payable", "accounts receivable", "finance", "financial", "auditor", "compliance", "underwriter", "actuary", "banker", "teller", "loan ",
  "marketing", "brand ", "communications", "public relations", "copywriter", "content ", "social media", "seo ", "growth ",
  "designer", " ux ", "ui/ux", "graphic", "illustrator", "animator", "video editor", "writer", "editor",
  "operations", "supply chain", "logistics", "warehouse", "driver", "delivery", "retail", "store ", "cashier", "barista", "chef", "cook", "janitor", "custodian",
  "intern ", "internship", "co-op", "student", "fellowship", "apprentice",
  "coordinator", "assistant", "specialist", "representative", "clerk", "administrator", "receptionist", "concierge", "dispatcher",
  "business analyst", "financial analyst", "data analyst", "security analyst", "operations analyst", "systems analyst", "qa analyst", "risk analyst", "credit analyst", "analyst",
  "mechanical", "electrical", "civil ", "chemical", "industrial", "manufacturing", "structural", "aerospace", "propulsion", "avionics", "thermal", "optical", "packaging engineer", "process engineer", "quality engineer", "reliability engineer", "hardware", "silicon", "asic", "fpga", "pcb", "rf ", "validation", "test engineer", "quality assurance", " qa ", "manual qa",
  "scrum master", "agile coach", "product owner", "product manager", "program manager", "project manager", "release manager", "delivery manager", "business transformation", "consultant", "advisor", "instructor", "teacher", "professor", "coach"
];

const GOOD_SWE_TITLES = [
  "software engineer", "software developer", " swe ", "(swe)", "software dev",
  "backend engineer", "back-end engineer", "backend developer", "back-end developer",
  "frontend engineer", "front-end engineer", "frontend developer", "front-end developer",
  "full stack engineer", "fullstack engineer", "full-stack engineer",
  "full stack developer", "fullstack developer", "full-stack developer",
  "full stack software", "fullstack software", "full-stack software",
  "mobile engineer", "ios engineer", "android engineer", "ios developer", "android developer",
  "web developer", "web engineer", "ui engineer", "product engineer",
  "platform engineer", "infrastructure engineer", "systems engineer", "distributed systems",
  "cloud engineer", "devops engineer", "site reliability", " sre ", "(sre)",
  "security engineer", "application security", "appsec engineer", "product security engineer",
  "ml engineer", "machine learning engineer", "ai engineer", "llm engineer",
  "data engineer", "analytics engineer", "embedded software", "firmware engineer",
  "compiler engineer", "graphics engineer", "robotics software", "perception engineer",
  "blockchain engineer", "protocol engineer", "kernel engineer", "application engineer",
  "systems developer", "programmer", "member of technical staff"
];

function isPureSweTitle(rawTitle) {
  if (!rawTitle) return false;
  const title = String(rawTitle).trim();
  if (!title) return false;
  for (let i = 0; i < title.length; i++) {
    const ch = title.charCodeAt(i);
    if (ch > 0x024F && ch !== 0x2013 && ch !== 0x2014 && ch !== 0x2019 && ch !== 0x2022) return false;
  }
  const t = " " + title.toLowerCase() + " ";
  for (const b of BAD_TITLES) if (t.includes(b)) return false;
  for (const g of GOOD_SWE_TITLES) if (t.includes(g)) return true;
  return false;
}

const GREENHOUSE_SLUGS = [...new Set([
  "stripe","anthropic","figma","discord","cloudflare","databricks","coinbase","scaleai","airbnb","brex",
  "doordashusa","robinhood","xai","algolia","descript","vercel","instacart","lyft","pinterest","reddit",
  "roblox","airtable","dropbox","gitlab","gusto","chime","samsara","datadog","okta","mongodb",
  "elastic","cockroachlabs","confluent","hashicorp","twilio","asana","duolingo","affirm","sofi","block",
  "squarespace","intercom","amplitude","crowdstrike","zscaler","rubrik","nuro","andurilindustries","waymo","rivian",
  "toast","klaviyo","hubspot","zendesk","docusign","box","grammarly","canva","udemy","coursera",
  "twitch","niantic","mixpanel","mercury","benchling","lattice","carta","checkr","gong","braze",
  "fivetran","dbtlabsinc","temporaltechnologies","planetscale","launchdarkly","pagerduty","snyk","wiz","verkada","flexport",
  "webflow","rippling","plaid","sentry","grafanalabs","postman","docker","circleci","sourcegraph","fastly",
  "newrelic","redis","airbyte","honeycomb","cribl","tailscale","replit","anyscale","groq","cerebras",
  "aurora","rocketlab","planet","turo","marqeta","adyen","chainalysis","alchemy","consensys","zillow",
  "redfin","compass","calendly","miro","clickup","zapier","workato","drata","sentinelone","outreach",
  "clari","highspot","bungie","riotgames","quizlet","carvana","oscar","scopely","epicgames","ripple",
  "chainguard","abnormalsecurity","faire","bitgo","monzo","contentful","singlestore","bitwarden","peloton","fireblocks",
  "starburst","mavenclinic","upgrade","bandwidth","cultureamp","stockx","nextdoor","greenhouse","gemini","customerio",
  "komodohealth","flatironhealth","pendo","wise","tripadvisor","project44","taskrabbit","buildkite","storyblok","doximity",
  "descope","imply","spacex","lucidmotors","purestorage","fanduel","mozilla","wayfair","etsy","chewy",
  "opendoor","tempus","gopuff","whatnot","poshmark","automattic","nytimes","soundcloud","valve",
  // Verified Wave 2 (50+ high-volume boards)
  "okx","onemedical","agoda","coreweave","binance","natera","machindustries","graphcore","bybit","tenstorrent",
  "thetradedesk","justworks","zoominfo","redwoodmaterials","jfrog","smartsheet","pubmatic","impact","tanium","pingidentity",
  "peak","zocdoc","neo4j","globalizationpartners","bloomreach","geotab","cloverhealth","kodiak","moloco","epirus",
  "blackduck","applovin","wing","blacksky","taboola","chargepoint","beyondtrust","yext","6sense","vonage",
  "attentive","vtex","commercetools","sumologic","salesloft","otter","spire","liftoff","betterment","mirakl",
  "yugabyte","heygen","assemblyai","healthverity","galileo","dialpad"
])];

const ASHBY_SLUGS = [...new Set([
  "openai","linear","ramp","notion","retool","elevenlabs","perplexity","modal","posthog","supabase",
  "deel","vanta","anysphere","cursor","cohere","cognition","harvey","glean","character","runway",
  "watershed","ironclad","zip","clay","ashby","hex","baseten","langchain","pinecone","weaviate",
  "replicate","together","wandb","crusoe","quora","stytch","mercor","neon","sierra","fireworks",
  "lambda","writer","midjourney","resend","plaid","replit","clerk","raycast",
  // Verified Wave 2 (35+ high-volume Ashby boards)
  "snowflake","clickhouse","kong","decagon","temporal","lovable","suno","rho","sentry","deepgram",
  "render","parloa","dust","incident","coder","livekit","workos","drata","column","socket",
  "synthesia","cartesia","kombo","warp","gamma","merge","pika","semgrep","e2b","krea",
  "bland","paddle","method","secureframe","fin","sydecar"
])];

const LEVER_SLUGS = ["palantir","spotify","zoox","ro","wealthfront","outreach","gopuff","lyrahealth"];

const WORKDAY_F500 = [
  ["Salesforce", "https://salesforce.wd12.myworkdayjobs.com/wday/cxs/salesforce/External_Career_Site/jobs", "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site"],
  ["Adobe", "https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced/jobs", "https://adobe.wd5.myworkdayjobs.com/external_experienced"],
  ["Capital One", "https://capitalone.wd12.myworkdayjobs.com/wday/cxs/capitalone/Capital_One/jobs", "https://capitalone.wd12.myworkdayjobs.com/Capital_One"],
  ["PayPal", "https://paypal.wd12.myworkdayjobs.com/wday/cxs/paypal/jobs/jobs", "https://paypal.wd12.myworkdayjobs.com/jobs"],
  ["Intel", "https://intel.wd1.myworkdayjobs.com/wday/cxs/intel/External/jobs", "https://intel.wd1.myworkdayjobs.com/External"],
  ["Workday", "https://workday.wd5.myworkdayjobs.com/wday/cxs/workday/Workday/jobs", "https://workday.wd5.myworkdayjobs.com/Workday"],
  ["Target", "https://target.wd5.myworkdayjobs.com/wday/cxs/target/targetcareers/jobs", "https://target.wd5.myworkdayjobs.com/targetcareers"],
  ["Nvidia", "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs", "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite"],
  ["Cisco", "https://cisco.wd5.myworkdayjobs.com/wday/cxs/cisco/Cisco_Careers/jobs", "https://cisco.wd5.myworkdayjobs.com/Cisco_Careers"],
  ["HPE", "https://hpe.wd5.myworkdayjobs.com/wday/cxs/hpe/Jobsathpe/jobs", "https://hpe.wd5.myworkdayjobs.com/Jobsathpe"],
  ["HP Inc", "https://hp.wd5.myworkdayjobs.com/wday/cxs/hp/ExternalCareerSite/jobs", "https://hp.wd5.myworkdayjobs.com/ExternalCareerSite"],
  ["Broadcom", "https://broadcom.wd1.myworkdayjobs.com/wday/cxs/broadcom/External_Career/jobs", "https://broadcom.wd1.myworkdayjobs.com/External_Career"],
  ["CrowdStrike", "https://crowdstrike.wd5.myworkdayjobs.com/wday/cxs/crowdstrike/crowdstrikecareers/jobs", "https://crowdstrike.wd5.myworkdayjobs.com/crowdstrikecareers"],
  ["Red Hat", "https://redhat.wd5.myworkdayjobs.com/wday/cxs/redhat/jobs/jobs", "https://redhat.wd5.myworkdayjobs.com/jobs"],
  ["eBay", "https://ebay.wd5.myworkdayjobs.com/wday/cxs/ebay/apply/jobs", "https://ebay.wd5.myworkdayjobs.com/apply"],
  ["Home Depot", "https://homedepot.wd5.myworkdayjobs.com/wday/cxs/homedepot/CareerDepot/jobs", "https://homedepot.wd5.myworkdayjobs.com/CareerDepot"],
  ["Northrop Grumman", "https://ngc.wd1.myworkdayjobs.com/wday/cxs/ngc/Northrop_Grumman_External_Site/jobs", "https://ngc.wd1.myworkdayjobs.com/Northrop_Grumman_External_Site"],
  ["Raytheon RTX", "https://globalhr.wd5.myworkdayjobs.com/wday/cxs/globalhr/REC_RTX_Ext_Gateway/jobs", "https://globalhr.wd5.myworkdayjobs.com/REC_RTX_Ext_Gateway"],
  ["Leidos", "https://leidos.wd5.myworkdayjobs.com/wday/cxs/leidos/External/jobs", "https://leidos.wd5.myworkdayjobs.com/External"],
  ["Booz Allen", "https://bah.wd1.myworkdayjobs.com/wday/cxs/bah/BAH_Jobs/jobs", "https://bah.wd1.myworkdayjobs.com/BAH_Jobs"],
  ["Analog Devices", "https://analogdevices.wd1.myworkdayjobs.com/wday/cxs/analogdevices/External/jobs", "https://analogdevices.wd1.myworkdayjobs.com/External"],
  ["Applied Materials", "https://amat.wd1.myworkdayjobs.com/wday/cxs/amat/External/jobs", "https://amat.wd1.myworkdayjobs.com/External"],
  ["Micron", "https://micron.wd1.myworkdayjobs.com/wday/cxs/micron/External/jobs", "https://micron.wd1.myworkdayjobs.com/External"],
  ["Motorola Solutions", "https://motorolasolutions.wd5.myworkdayjobs.com/wday/cxs/motorolasolutions/Careers/jobs", "https://motorolasolutions.wd5.myworkdayjobs.com/Careers"],
  ["Marvell", "https://marvell.wd1.myworkdayjobs.com/wday/cxs/marvell/MarvellCareers/jobs", "https://marvell.wd1.myworkdayjobs.com/MarvellCareers"],
  ["Cadence", "https://cadence.wd1.myworkdayjobs.com/wday/cxs/cadence/External_Careers/jobs", "https://cadence.wd1.myworkdayjobs.com/External_Careers"],
  ["General Motors", "https://generalmotors.wd5.myworkdayjobs.com/wday/cxs/generalmotors/Careers_GM/jobs", "https://generalmotors.wd5.myworkdayjobs.com/Careers_GM"],
  ["Boeing", "https://boeing.wd1.myworkdayjobs.com/wday/cxs/boeing/EXTERNAL_CAREERS/jobs", "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS"],
  ["Caterpillar", "https://cat.wd5.myworkdayjobs.com/wday/cxs/cat/CaterpillarCareers/jobs", "https://cat.wd5.myworkdayjobs.com/CaterpillarCareers"],
  ["Citi", "https://citi.wd5.myworkdayjobs.com/wday/cxs/citi/2/jobs", "https://citi.wd5.myworkdayjobs.com/2"],
  ["State Street", "https://statestreet.wd1.myworkdayjobs.com/wday/cxs/statestreet/Global/jobs", "https://statestreet.wd1.myworkdayjobs.com/Global"],
  ["Mastercard", "https://mastercard.wd1.myworkdayjobs.com/wday/cxs/mastercard/CorporateCareers/jobs", "https://mastercard.wd1.myworkdayjobs.com/CorporateCareers"],
  ["Fidelity", "https://fmr.wd1.myworkdayjobs.com/wday/cxs/fmr/FidelityCareers/jobs", "https://fmr.wd1.myworkdayjobs.com/FidelityCareers"],
  ["Morgan Stanley", "https://ms.wd5.myworkdayjobs.com/wday/cxs/ms/External/jobs", "https://ms.wd5.myworkdayjobs.com/External"],
  ["FIS", "https://fis.wd5.myworkdayjobs.com/wday/cxs/fis/SearchJobs/jobs", "https://fis.wd5.myworkdayjobs.com/SearchJobs"],
  ["Bank of America", "https://ghr.wd1.myworkdayjobs.com/wday/cxs/ghr/Lateral-US/jobs", "https://ghr.wd1.myworkdayjobs.com/Lateral-US"],
  ["Fiserv", "https://fiserv.wd5.myworkdayjobs.com/wday/cxs/fiserv/EXT/jobs", "https://fiserv.wd5.myworkdayjobs.com/EXT"],
  ["BlackRock", "https://blackrock.wd1.myworkdayjobs.com/wday/cxs/blackrock/BlackRock_Professional/jobs", "https://blackrock.wd1.myworkdayjobs.com/BlackRock_Professional"],
  ["Truist", "https://truist.wd1.myworkdayjobs.com/wday/cxs/truist/Careers/jobs", "https://truist.wd1.myworkdayjobs.com/Careers"],
  ["Equifax", "https://equifax.wd5.myworkdayjobs.com/wday/cxs/equifax/External/jobs", "https://equifax.wd5.myworkdayjobs.com/External"],
  ["Travelers", "https://travelers.wd5.myworkdayjobs.com/wday/cxs/travelers/External/jobs", "https://travelers.wd5.myworkdayjobs.com/External"],
  ["US Bank", "https://usbank.wd1.myworkdayjobs.com/wday/cxs/usbank/US_Bank_Careers/jobs", "https://usbank.wd1.myworkdayjobs.com/US_Bank_Careers"],
  ["TransUnion", "https://transunion.wd5.myworkdayjobs.com/wday/cxs/transunion/TransUnion/jobs", "https://transunion.wd5.myworkdayjobs.com/TransUnion"],
  ["PNC", "https://pnc.wd5.myworkdayjobs.com/wday/cxs/pnc/External/jobs", "https://pnc.wd5.myworkdayjobs.com/External"],
  ["Johnson & Johnson", "https://jj.wd5.myworkdayjobs.com/wday/cxs/jj/JJ/jobs", "https://jj.wd5.myworkdayjobs.com/JJ"],
  ["T-Mobile", "https://tmobile.wd1.myworkdayjobs.com/wday/cxs/tmobile/External/jobs", "https://tmobile.wd1.myworkdayjobs.com/External"],
  ["CVS Health", "https://cvshealth.wd1.myworkdayjobs.com/wday/cxs/cvshealth/CVS_Health_Careers/jobs", "https://cvshealth.wd1.myworkdayjobs.com/CVS_Health_Careers"],
  ["Merck", "https://msd.wd5.myworkdayjobs.com/wday/cxs/msd/SearchJobs/jobs", "https://msd.wd5.myworkdayjobs.com/SearchJobs"],
  ["Cigna", "https://cigna.wd5.myworkdayjobs.com/wday/cxs/cigna/cignacareers/jobs", "https://cigna.wd5.myworkdayjobs.com/cignacareers"],
  ["Nike", "https://nike.wd1.myworkdayjobs.com/wday/cxs/nike/nke/jobs", "https://nike.wd1.myworkdayjobs.com/nke"],
  ["3M", "https://3m.wd1.myworkdayjobs.com/wday/cxs/3m/Search/jobs", "https://3m.wd1.myworkdayjobs.com/Search"],
  ["AT&T", "https://att.wd1.myworkdayjobs.com/wday/cxs/att/ATTGeneral/jobs", "https://att.wd1.myworkdayjobs.com/ATTGeneral"],
  ["Humana", "https://humana.wd5.myworkdayjobs.com/wday/cxs/humana/Humana_External_Career_Site/jobs", "https://humana.wd5.myworkdayjobs.com/Humana_External_Career_Site"],
  ["Verizon", "https://verizon.wd12.myworkdayjobs.com/wday/cxs/verizon/verizon-careers/jobs", "https://verizon.wd12.myworkdayjobs.com/verizon-careers"],
  ["Warner Bros", "https://warnerbros.wd5.myworkdayjobs.com/wday/cxs/warnerbros/global/jobs", "https://warnerbros.wd5.myworkdayjobs.com/global"]
];

function niceName(slug) {
  return slug.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function stripHtml(s) {
  return String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function parseWorkdayPostedOn(s) {
  const now = Date.now();
  if (!s) return 0;
  const low = String(s).toLowerCase();
  // "Posted 30+ Days Ago" is an open-ended bucket — mark undated (0) so thousands of old jobs don't pile onto one fake day!
  if (low.includes("30+") || low.includes("+")) return 0;
  if (low.includes("today")) return now;
  if (low.includes("yesterday")) return now - 86400000;
  const m = low.match(/(\d+)/);
  if (!m) return 0;
  const days = Number(m[1]);
  return (days >= 1 && days <= 29) ? (now - days * 86400000) : 0;
}

function parseRealDate(val) {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) && ms > 1577836800000 ? ms : 0;
}

async function fetchJson(url, opts = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { "User-Agent": "OpportunityRadarCloud/29.0", ...(opts.headers || {}) } });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(t); }
}

async function runPool(items, limit, fn) {
  let idx = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      try { await fn(cur); } catch {}
    }
  }));
}

async function main() {
  const out = [];
  const seenUrl = new Set();
  let rawCount = 0;
  const pushJob = (j) => {
    rawCount++;
    if (!j || !j.title || !j.url || seenUrl.has(j.url)) return;
    if (!isPureSweTitle(j.title)) return;
    seenUrl.add(j.url);
    out.push(j);
  };

  // 1. Greenhouse (235+ verified boards)
  await runPool(GREENHOUSE_SLUGS, 20, async (slug) => {
    const co = niceName(slug);
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {}, 12000);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !j.absolute_url) continue;
      pushJob({
        source: co, company: co, title: j.title, url: j.absolute_url,
        meta: j.location?.name || "United States",
        description: stripHtml(j.content).slice(0, 600),
        postedAt: parseRealDate(j.first_published || j.updated_at)
      });
    }
  });

  // 2. Ashby (84 verified AI & High-Growth boards)
  await runPool(ASHBY_SLUGS, 16, async (slug) => {
    const co = niceName(slug);
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !j.jobUrl) continue;
      pushJob({
        source: co, company: co, title: j.title, url: j.jobUrl,
        meta: (j.location || "United States") + (j.isRemote ? " | Remote" : ""),
        payText: j.compensation?.compensationTierSummary || "",
        description: stripHtml(j.descriptionPlain || j.descriptionHtml || "").slice(0, 600),
        postedAt: parseRealDate(j.publishedAt)
      });
    }
  });

  // 3. Lever (Palantir, Spotify, Zoox, Ro, Wealthfront, Outreach, Gopuff, Lyra)
  await runPool(LEVER_SLUGS, 8, async (slug) => {
    const co = niceName(slug);
    const arr = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!Array.isArray(arr)) return;
    for (const j of arr) {
      if (!j.text || !j.hostedUrl) continue;
      const loc = j.categories?.location || "United States";
      const wt = j.workplaceType || "";
      pushJob({
        source: co, company: co, title: j.text, url: j.hostedUrl,
        meta: loc + (wt.toLowerCase().includes("remote") ? " | Remote" : ""),
        description: stripHtml(j.descriptionPlain || j.description || "").slice(0, 600),
        postedAt: j.createdAt > 1577836800000 ? j.createdAt : 0
      });
    }
  });

  // 4. Amazon multi-category deep pagination (SWE + Systems/Security + ML)
  for (const cat of ["software-development", "systems-quality-security-engineering", "machine-learning-science"]) {
    await runPool(Array.from({ length: 20 }, (_, i) => i * 100), 6, async (off) => {
      const data = await fetchJson(`https://www.amazon.jobs/en/search.json?normalized_country_code[]=USA&category[]=${cat}&offset=${off}&result_limit=100`);
      for (const j of (data?.jobs || [])) {
        if (!j.title || !j.job_path) continue;
        pushJob({
          source: "Amazon", company: "Amazon", title: j.title,
          url: "https://www.amazon.jobs" + j.job_path,
          meta: j.normalized_location || "United States",
          description: stripHtml((j.description || "") + " " + (j.basic_qualifications || "")).slice(0, 600),
          postedAt: parseRealDate(j.posted_date)
        });
      }
    });
  }

  // 5. Netflix Eightfold
  for (let start = 0; start < 400; start += 40) {
    const data = await fetchJson(`https://explore.jobs.netflix.net/api/apply/v2/jobs?domain=netflix.com&query=software+engineer&location=United+States&start=${start}&num=40&sort_by=new`);
    const arr = data?.positions || [];
    if (!arr.length) break;
    for (const j of arr) {
      if (!j.name || !j.canonicalPositionUrl) continue;
      pushJob({
        source: "Netflix", company: "Netflix", title: j.name, url: j.canonicalPositionUrl,
        meta: j.location || "United States",
        description: stripHtml(j.job_description || "").slice(0, 600),
        postedAt: j.t_create ? j.t_create * 1000 : 0
      });
    }
    if (arr.length < 40) break;
  }

  // 6. Oracle Cloud HCM (Oracle & JPMorgan: multi-query "Software Engineer" + "Developer")
  for (const [co, baseApi, baseUrl] of [
    ["Oracle", "https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_45001,limit=50,keyword=", "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/"],
    ["JPMorgan Chase", "https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_1001,limit=50,keyword=", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/"]
  ]) {
    for (const kw of ["%22Software%20Engineer%22", "%22Developer%22"]) {
      await runPool(Array.from({ length: 30 }, (_, i) => i * 50), 8, async (off) => {
        const data = await fetchJson(`${baseApi}${kw},offset=${off}`);
        for (const j of (data?.items?.[0]?.requisitionList || [])) {
          if (!j.Title || !j.Id) continue;
          pushJob({
            source: co, company: co, title: j.Title, url: baseUrl + j.Id,
            meta: j.PrimaryLocation || "United States",
            description: stripHtml(j.ShortDescriptionStr || `${co} — ${j.Title}`).slice(0, 550),
            postedAt: parseRealDate(j.PostedDate)
          });
        }
      });
    }
  }

  // 7. 55 Fortune 500 Workday CXS tenants — multi-query ("Software Engineer" + "Developer" + "Cloud Engineer")
  await runPool(WORKDAY_F500, 14, async ([co, api, base]) => {
    for (const q of ["Software Engineer", "Developer", "Cloud Engineer"]) {
      const maxOff = q === "Software Engineer" ? 600 : 240;
      for (let off = 0; off < maxOff; off += 20) {
        const data = await fetchJson(api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: off, searchText: q })
        }, 7000);
        const arr = data?.jobPostings || [];
        if (!arr.length) break;
        for (const j of arr) {
          if (!j.title || !j.externalPath) continue;
          pushJob({
            source: co, company: co, title: j.title, url: base + j.externalPath,
            meta: j.locationsText || "United States",
            description: `${co} — ${j.title} (${j.locationsText || "United States"}).`,
            postedAt: parseWorkdayPostedOn(j.postedOn)
          });
        }
        if (arr.length < 20) break;
      }
    }
  });

  // 8. SmartRecruiters
  for (const [slug, co] of [["BoschGroup", "Bosch"], ["ServiceNow", "ServiceNow"], ["Experian", "Experian"], ["WesternDigital", "Western Digital"]]) {
    for (let off = 0; off < 600; off += 100) {
      const data = await fetchJson(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?q=software&limit=100&offset=${off}`);
      const arr = data?.content || [];
      if (!arr.length) break;
      for (const j of arr) {
        if (!j.name || !j.id) continue;
        const loc = [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(", ");
        pushJob({
          source: co, company: co, title: j.name,
          url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
          meta: (loc || "United States") + (j.location?.remote ? " | Remote" : ""),
          description: `${co} — ${j.name} (${loc}).`,
          postedAt: parseRealDate(j.releasedDate)
        });
      }
      if (arr.length < 100) break;
    }
  }

  // 9. Remote Open Market Aggregators (Himalayas 1,600 + RemoteOK + Jobicy + Remotive)
  await runPool(Array.from({ length: 80 }, (_, i) => i * 20), 8, async (off) => {
    const data = await fetchJson(`https://himalayas.app/jobs/api?limit=20&offset=${off}`);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !(j.applicationLink || j.guid)) continue;
      const pay = (j.minSalary >= 50000 && j.maxSalary >= j.minSalary)
        ? `$${Math.round(j.minSalary / 1000)}k - $${Math.round(j.maxSalary / 1000)}k` : "";
      pushJob({
        source: "Himalayas", company: j.companyName || "Remote Co", title: j.title,
        url: j.applicationLink || j.guid,
        meta: "Remote | " + (Array.isArray(j.locationRestrictions) && j.locationRestrictions.length ? j.locationRestrictions.join(", ") : "United States"),
        payText: pay,
        payAmount: j.minSalary >= 50000 ? Math.round((j.minSalary + (j.maxSalary || j.minSalary)) / 2) : 0,
        description: stripHtml(j.excerpt || "").slice(0, 550),
        postedAt: j.pubDate > 1e11 ? j.pubDate : (j.pubDate ? j.pubDate * 1000 : Date.now())
      });
    }
  });
  const rok = await fetchJson("https://remoteok.com/api");
  if (Array.isArray(rok)) {
    for (const j of rok.slice(1)) {
      if (!j?.position || !j?.url) continue;
      pushJob({
        source: "RemoteOK", company: j.company || "Remote Co", title: j.position, url: j.url,
        meta: (j.location || "Remote") + " | Remote",
        payText: j.salary_min >= 50000 ? `$${Math.round(j.salary_min/1000)}k - $${Math.round((j.salary_max||j.salary_min)/1000)}k` : "",
        payAmount: j.salary_min >= 50000 ? Math.round((j.salary_min + (j.salary_max||j.salary_min))/2) : 0,
        description: stripHtml(j.description || "").slice(0, 550),
        postedAt: j.epoch ? j.epoch * 1000 : Date.now()
      });
    }
  }
  const jobicy = await fetchJson("https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering");
  for (const j of (jobicy?.jobs || [])) {
    if (!j.jobTitle || !j.url) continue;
    pushJob({
      source: "Jobicy", company: j.companyName || "Remote Co", title: j.jobTitle, url: j.url,
      meta: (j.jobGeo || "Remote") + " | Remote",
      payAmount: j.annualSalaryMin >= 50000 ? Math.round((j.annualSalaryMin + (j.annualSalaryMax||j.annualSalaryMin))/2) : 0,
      description: stripHtml(j.jobExcerpt || "").slice(0, 550),
      postedAt: Date.parse(j.pubDate || "") || Date.now()
    });
  }

  console.log(`Scanned ${rawCount} raw postings -> ${out.length} PURE Software Engineer IC jobs.`);
  const raw = Buffer.from(JSON.stringify(out), "utf8");
  const gz = zlib.gzipSync(raw, { level: 6 });
  fs.writeFileSync(path.join(DOCS_DIR, "mega-index.json.gz"), gz);
  fs.writeFileSync(path.join(DOCS_DIR, "status.json"), JSON.stringify({
    rawScanned: rawCount,
    pureSweCount: out.length,
    gzipBytes: gz.length,
    updatedAt: new Date().toISOString()
  }, null, 2));
  fs.writeFileSync(path.join(DOCS_DIR, "index.html"), `<!doctype html><title>Opportunity Radar Cloud SWE Index</title><pre>${out.length} pure SWE IC jobs (from ${rawCount} raw postings) at ${new Date().toISOString()}</pre>`);
}

main().catch((e) => { console.error(e); process.exit(1); });
