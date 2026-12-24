import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DOCS_DIR = path.resolve("docs");
const SEEN_PATH = path.join(DOCS_DIR, "seen-index.json.gz");
const DEAD_PATH = path.join(DOCS_DIR, "dead-boards.json.gz");
const DISCOVERED_PATH = path.join(DOCS_DIR, "discovered-boards.json");
const WD_SUPPLEMENT_PATH = path.join(DOCS_DIR, "workday-supplement.json.gz");
const WD_SUPPLEMENT_MAX_AGE_MS = 72 * 3600000;
const DAY_MS = 86400000;
const SEEN_TTL_MS = 90 * DAY_MS;
const DEAD_TTL_MS = 14 * DAY_MS;
const PER_COMPANY_CAP = 1200;
const TOTAL_JOB_CAP = 70000;
const MIN_SAFE_MERGE = 8000;

function parseArgs(argv) {
  const args = { mode: "all", shard: 0, shards: 10, manifest: "manifest.json", out: "manifest.json", outDir: "shards", inDir: "shards" };
  for (const raw of argv) {
    if (raw.startsWith("--mode=")) args.mode = raw.slice(7);
    else if (raw.startsWith("--shard=")) args.shard = Number(raw.slice(8)) || 0;
    else if (raw.startsWith("--shards=")) args.shards = Math.max(1, Number(raw.slice(9)) || 10);
    else if (raw.startsWith("--manifest=")) args.manifest = raw.slice(11);
    else if (raw.startsWith("--out=")) args.out = raw.slice(6);
    else if (raw.startsWith("--out-dir=")) args.outDir = raw.slice(10);
    else if (raw.startsWith("--in-dir=")) args.inDir = raw.slice(9);
  }
  return args;
}

const RX_SWE_ABBR = /(?<![a-z])(?:swe|sre)(?![a-z])/i;
const RX_NON_US_ONLY = /\b(eu only|europe only|uk only|emea only|germany only|canada only|india only|apac only|latam only|australia only|outside the us|non-us)\b/i;
const FOREIGN_LOC_RX = /\b(india|bangalore|bengaluru|hyderabad|gurgaon|gurugram|pune|mumbai|delhi|noida|chennai|israel|tel aviv|yokneam|uk|united kingdom|london|dublin|ireland|germany|berlin|munich|deutschland|hamburg|dresden|nürnberg|nuremberg|frankfurt|stuttgart|köln|cologne|bayern|hessen|nordrhein|france|paris|lille|lyon|spain|madrid|barcelona|españa|netherlands|amsterdam|nederland|rotterdam|utrecht|eindhoven|noord-holland|zuid-holland|poland|warsaw|krakow|polska|canada|toronto|vancouver|montreal|ottawa|calgary|australia|sydney|melbourne|brisbane|singapore|japan|tokyo|osaka|korea|seoul|brazil|brasil|mexico|argentina|colombia|emea|apac|latam|europe|switzerland|zurich|zürich|schweiz|bern|basel|geneva|lausanne|sweden|stockholm|sverige|czech|prague|romania|bucharest|taiwan|china|shanghai|beijing|shenzhen|hong kong|sdn bhd|malaysia|kuala lumpur|philippines|manila|vietnam|indonesia|jakarta|ukraine|kyiv|portugal|lisbon|porto|italy|milan|rome|italia|austria|vienna|österreich|belgium|brussels|belgique|norway|oslo|norge|denmark|copenhagen|danmark|finland|helsinki|suomi|hungary|budapest|greece|athens|turkey|istanbul|egypt|cairo|nigeria|lagos|south africa|cape town|kenya|nairobi|chile|peru|pakistan|serbia|bulgaria|gmbh|oxford|manchester|edinburgh|bristol|birmingham|glasgow|southampton|leeds|cambridge,\s*uk)\b/i;
const FOREIGN_ENTITY_RX = /\b(AG|BV|SAS|SRL|GmbH|SpA|S\.r\.l\.|S\.A\.S\.|B\.V\.)\b/;
const US_LOC_RX = /(?<![a-z])(us|u\.s\.|usa|u\.s\.a\.|united states|us-only|us only|north america|remote\s*-\s*global|anywhere|worldwide|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|san francisco|nyc|new york city|austin|seattle|boston|chicago|los angeles|denver|atlanta|miami|palo alto|mountain view|menlo park|sunnyvale|san jose|redmond|bellevue|san mateo|santa clara|cupertino|fremont|redwood city|san diego|irvine|oakland|berkeley|sacramento|dallas|houston|plano|san antonio|portland|philadelphia|pittsburgh|phoenix|scottsdale|salt lake|lehi|draper|raleigh|durham|charlotte|nashville|detroit|ann arbor|minneapolis|st\. louis|saint louis|kansas city|tampa|orlando|washington,?\s*dc|arlington|mclean|reston|herndon|bethesda|baltimore|brooklyn|manhattan|jersey city|hoboken|stamford|columbus|cincinnati|cleveland|indianapolis|milwaukee|madison|las vegas|bentonville|boulder|kirkland|santa monica|culver city|burbank|foster city|san bruno|emeryville|hillsboro|beaverton|tempe|irving|frisco|richardson|princeton|newark|wilmington|richmond|new orleans|honolulu)(?![a-z])|,\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc)\b/i;
const NON_USD_RX = /(?:[€£₹¥₩]|\b(?:EUR|GBP|CAD|AUD|CHF|INR|JPY|PLN|SEK|NOK|DKK|BRL|SGD|NZD|MXN|ZAR|KRW|HKD|CZK|HUF)\b|C\$|A\$|R\$)/i;

const HARD_BAD_TITLES = [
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
  "marketing", "brand ", "communications", "public relations", "copywriter", "social media", "seo ",
  "designer", " ux ", "ui/ux", "graphic", "illustrator", "animator", "video editor", "writer", "editor",
  "supply chain", "logistics", "warehouse", "driver", "delivery", "retail", "store ", "cashier", "barista", "chef", "cook", "janitor", "custodian",
  "intern ", "internship", "co-op", "student", "fellowship", "apprentice",
  "coordinator", "assistant", "specialist", "representative", "clerk", "administrator", "receptionist", "concierge", "dispatcher",
  "business analyst", "financial analyst", "data analyst", "security analyst", "operations analyst", "systems analyst", "qa analyst", "risk analyst", "credit analyst", "analyst",
  "mechanical", "electrical", "civil ", "chemical", "industrial", "manufacturing", "structural", "aerospace", "propulsion", "avionics", "thermal", "optical", "packaging engineer", "process engineer", "quality engineer", "hardware", "silicon", "asic", "fpga", "pcb", "rf ", "validation", "test engineer", "quality assurance", " qa ", "manual qa",
  "scrum master", "agile coach", "product owner", "product manager", "program manager", "project manager", "release manager", "delivery manager", "business transformation", "consultant", "advisor", "instructor", "teacher", "professor", "coach",
  "future opportunities", "talent community", "general application", "general consideration", "evergreen"
];

const SOFT_BAD_TITLES = ["reliability engineer", "growth ", "operations", "content "];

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
  "systems developer", "programmer", "member of technical staff",
  "founding engineer", "research engineer", "design engineer",
  "forward deployed engineer", "deployment engineer",
  "developer experience", "devex", "release engineer", "build engineer",
  "inference engineer", "training engineer", "api engineer", "sdk engineer",
  "core engineer", "data platform engineer", "mlops engineer",
  "react engineer", "typescript engineer", "python engineer", "rust engineer",
  "golang engineer", "go engineer", "java engineer", "c++ engineer",
  "node engineer", "node.js engineer", "staff engineer", "principal engineer",
  "software architect", "cloud architect", "automation engineer",
  "rendering engineer", "simulation engineer", "gpu engineer", "cuda engineer",
  "ai/ml engineer"
];

const CONTRACTOR_MARKETPLACES = [
  "mercor", "outlier", "dataannotation", "data annotation", "turing",
  "bairesdev", "remotasks", "soul ai", "alignerr", "micro1", "invisible technologies"
];

const EVERGREEN_POOL_PATTERNS = [
  "future opportunities", "future roles", "talent community", "talent network",
  "talent pool", "general application", "general interest", "general consideration",
  "evergreen", "expression of interest", "join our talent", "don't see your role",
  "dont see your role", "open application"
];

const STACK_PAIRS = [
  [/\breact\b/i, "React"], [/\btypescript\b/i, "TypeScript"], [/next\.js/i, "Next.js"],
  [/\bpython\b/i, "Python"], [/\brust\b/i, "Rust"], [/\b(?:golang|go)\b/i, "Go"],
  [/node\.js/i, "Node.js"], [/\bpostgres(?:ql)?\b/i, "Postgres"], [/\bgraphql\b/i, "GraphQL"],
  [/\bkotlin\b/i, "Kotlin"], [/\bswift\b/i, "Swift"], [/\bandroid\b/i, "Android"],
  [/\baws\b/i, "AWS"], [/\b(?:kubernetes|k8s)\b/i, "K8s"], [/\bdocker\b/i, "Docker"],
  [/\bpytorch\b/i, "PyTorch"], [/\bllm\b/i, "LLM"], [/\bwebgpu\b/i, "WebGPU"],
  [/c\+\+/i, "C++"], [/\bjava\b/i, "Java"], [/\bredis\b/i, "Redis"],
  [/\bdjango\b/i, "Django"], [/\bterraform\b/i, "Terraform"], [/\bsql\b/i, "SQL"]
];

const RX_YOE_RANGE = /(\d{1,2})\s*(?:-|to|–)\s*(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|engineering|software|development|professional|building|developing|working|in\b)/i;
const RX_YOE_SINGLE = /(?:minimum\s+(?:of\s+)?|at\s+least\s+|bs\s*\+\s*)?(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|engineering|software|development|professional|building|developing|working|in\b)/i;

// Known dead 404 slugs excluded from seeds
const DEAD_SEEDS = new Set(["github", "shopify", "uber", "snap", "mercor", "outlier", "dataannotation", "turing", "bairesdev", "micro1"]);

const SEED_GREENHOUSE = [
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
  "aurora","rocketlab","planet","turo","marqeta","adyen","chainalysis","alchemy","consensys",
  "redfin","compass","calendly","miro","clickup","workato","drata","sentinelone","outreach",
  "clari","highspot","bungie","riotgames","quizlet","carvana","oscar","scopely","epicgames","ripple",
  "chainguard","abnormalsecurity","faire","bitgo","monzo","contentful","singlestore","bitwarden","peloton","fireblocks",
  "starburst","mavenclinic","upgrade","bandwidth","cultureamp","stockx","nextdoor","greenhouse","gemini","customerio",
  "komodohealth","flatironhealth","pendo","wise","tripadvisor","project44","taskrabbit","buildkite","storyblok","doximity",
  "descope","imply","spacex","lucidmotors","purestorage","fanduel","mozilla","wayfair","etsy","chewy",
  "opendoor","tempus","gopuff","whatnot","poshmark","automattic","nytimes","soundcloud","valve",
  "okx","onemedical","agoda","coreweave","binance","natera","machindustries","graphcore","bybit","tenstorrent",
  "thetradedesk","justworks","zoominfo","redwoodmaterials","jfrog","smartsheet","pubmatic","impact","tanium","pingidentity",
  "peak","zocdoc","neo4j","globalizationpartners","bloomreach","geotab","cloverhealth","kodiak","moloco","epirus",
  "blackduck","applovin","wing","blacksky","taboola","chargepoint","beyondtrust","yext","6sense","vonage",
  "attentive","vtex","commercetools","sumologic","salesloft","otter","spire","liftoff","betterment","mirakl",
  "yugabyte","heygen","assemblyai","healthverity","galileo","dialpad",
  "kraken","loom","framer","hightouch","census","statsig","eppo","mux","daily","upstash","qdrant","chroma",
  "arize","prefect","dagster","motherduck","springhealth","headway","alma","1password","duckduckgo","oyster",
  "remote","chronosphere","browserbase","firecrawl","exa","tavily","depot","prisma","convex","fly","railway","turso","zed","deno"
];

const SEED_ASHBY = [
  "openai","linear","ramp","notion","retool","elevenlabs","perplexity","modal","posthog","supabase",
  "deel","vanta","anysphere","cursor","cohere","cognition","harvey","glean","character","runway",
  "watershed","ironclad","zip","clay","ashby","hex","baseten","langchain","pinecone","weaviate",
  "replicate","together","wandb","crusoe","quora","stytch","neon","sierra","fireworks",
  "lambda","writer","midjourney","resend","plaid","replit","clerk","raycast",
  "snowflake","clickhouse","kong","decagon","temporal","lovable","suno","rho","sentry","deepgram",
  "render","parloa","dust","incident","coder","livekit","workos","drata","column","socket",
  "synthesia","cartesia","kombo","warp","gamma","merge","pika","semgrep","e2b","krea",
  "bland","paddle","method","secureframe","fin","sydecar",
  "llamaindex","braintrust","langfuse","daytona","gitpod","hebbia","zapier"
];

const SEED_LEVER = [
  "palantir","spotify","zoox","ro","wealthfront","outreach","gopuff","lyrahealth",
  "netlify","whoop","mistral","shieldai","appliedintuition","relativity","joby","hinge","color"
];

const SEED_SMARTRECRUITERS = [
  ["BoschGroup", "Bosch"],
  ["ServiceNow", "ServiceNow"],
  ["Experian", "Experian"],
  ["WesternDigital", "Western Digital"],
  ["Devoteam", "Devoteam"],
  ["Ubisoft2", "Ubisoft"]
];

const PRIORITY_WORKDAY = [
  ["Salesforce", "salesforce", "wd12", "External_Career_Site"],
  ["Adobe", "adobe", "wd5", "external_experienced"],
  ["Capital One", "capitalone", "wd12", "Capital_One"],
  ["PayPal", "paypal", "wd12", "jobs"],
  ["Intel", "intel", "wd1", "External"],
  ["Workday", "workday", "wd5", "Workday"],
  ["Target", "target", "wd5", "targetcareers"],
  ["Nvidia", "nvidia", "wd5", "NVIDIAExternalCareerSite"],
  ["Cisco", "cisco", "wd5", "Cisco_Careers"],
  ["HPE", "hpe", "wd5", "Jobsathpe"],
  ["HP Inc", "hp", "wd5", "ExternalCareerSite"],
  ["Broadcom", "broadcom", "wd1", "External_Career"],
  ["CrowdStrike", "crowdstrike", "wd5", "crowdstrikecareers"],
  ["Red Hat", "redhat", "wd5", "jobs"],
  ["eBay", "ebay", "wd5", "apply"],
  ["Home Depot", "homedepot", "wd5", "CareerDepot"],
  ["Northrop Grumman", "ngc", "wd1", "Northrop_Grumman_External_Site"],
  ["Raytheon RTX", "globalhr", "wd5", "REC_RTX_Ext_Gateway"],
  ["Leidos", "leidos", "wd5", "External"],
  ["Booz Allen", "bah", "wd1", "BAH_Jobs"],
  ["Analog Devices", "analogdevices", "wd1", "External"],
  ["Applied Materials", "amat", "wd1", "External"],
  ["Micron", "micron", "wd1", "External"],
  ["Motorola Solutions", "motorolasolutions", "wd5", "Careers"],
  ["Marvell", "marvell", "wd1", "MarvellCareers"],
  ["Cadence", "cadence", "wd1", "External_Careers"],
  ["General Motors", "generalmotors", "wd5", "Careers_GM"],
  ["Boeing", "boeing", "wd1", "EXTERNAL_CAREERS"],
  ["Caterpillar", "cat", "wd5", "CaterpillarCareers"],
  ["Citi", "citi", "wd5", "2"],
  ["State Street", "statestreet", "wd1", "Global"],
  ["Mastercard", "mastercard", "wd1", "CorporateCareers"],
  ["Fidelity", "fmr", "wd1", "FidelityCareers"],
  ["Morgan Stanley", "ms", "wd5", "External"],
  ["FIS", "fis", "wd5", "SearchJobs"],
  ["Bank of America", "ghr", "wd1", "Lateral-US"],
  ["Fiserv", "fiserv", "wd5", "EXT"],
  ["BlackRock", "blackrock", "wd1", "BlackRock_Professional"],
  ["Truist", "truist", "wd1", "Careers"],
  ["Equifax", "equifax", "wd5", "External"],
  ["Travelers", "travelers", "wd5", "External"],
  ["US Bank", "usbank", "wd1", "US_Bank_Careers"],
  ["TransUnion", "transunion", "wd5", "TransUnion"],
  ["PNC", "pnc", "wd5", "External"],
  ["Johnson & Johnson", "jj", "wd5", "JJ"],
  ["T-Mobile", "tmobile", "wd1", "External"],
  ["CVS Health", "cvshealth", "wd1", "CVS_Health_Careers"],
  ["Merck", "msd", "wd5", "SearchJobs"],
  ["Cigna", "cigna", "wd5", "cignacareers"],
  ["Nike", "nike", "wd1", "nke"],
  ["3M", "3m", "wd1", "Search"],
  ["AT&T", "att", "wd1", "ATTGeneral"],
  ["Humana", "humana", "wd5", "Humana_External_Career_Site"],
  ["Verizon", "verizon", "wd12", "verizon-careers"],
  ["Warner Bros", "warnerbros", "wd5", "global"],
  ["Zillow", "zillow", "wd5", "Zillow_Group_External"]
];

const PRIORITY_WD_KEYS = new Set(PRIORITY_WORKDAY.map(([, co, wd, site]) => `${co}|${wd}|${site}`.toLowerCase()));
const PRIORITY_WD_CO = new Map(PRIORITY_WORKDAY.map(([name, co, wd, site]) => [`${co}|${wd}|${site}`.toLowerCase(), name]));

function niceName(slug) {
  return String(slug || "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}
function cleanStr(s) { return String(s || "").replace(/\s+/g, " ").trim(); }
function fmtK(v) { return `${Math.round(v / 1000)}k`; }
function urlHash(url) { return crypto.createHash("sha1").update(String(url || "")).digest("hex").slice(0, 16); }

function decodeHtml(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#x27;/g, "'").replace(/&nbsp;/g, " ");
}
function stripHtml(s) {
  return decodeHtml(String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function extractXmlTag(block, tag) {
  const m = String(block || "").match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
}
function parseRealDate(val) {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) && ms > 1577836800000 ? ms : 0;
}
function parseWorkdayPostedOn(s) {
  const now = Date.now();
  if (!s) return 0;
  const low = String(s).toLowerCase();
  if (low.includes("30+") || low.includes("+")) return 0;
  if (low.includes("today")) return now;
  if (low.includes("yesterday")) return now - DAY_MS;
  const m = low.match(/(\d+)/);
  if (!m) return 0;
  const days = Number(m[1]);
  return (days >= 1 && days <= 29) ? (now - days * DAY_MS) : 0;
}

function isPureSweTitle(rawTitle) {
  if (!rawTitle) return false;
  const title = String(rawTitle).trim();
  if (!title) return false;
  for (let i = 0; i < title.length; i++) {
    const ch = title.charCodeAt(i);
    if (ch > 0x024F && ch !== 0x2013 && ch !== 0x2014 && ch !== 0x2019 && ch !== 0x2022) return false;
  }
  const t = ` ${title.toLowerCase()} `;
  for (const b of HARD_BAD_TITLES) if (t.includes(b)) return false;
  if (t.includes("site reliability") || t.includes("mlops") || t.includes("devops")
      || t.includes("devsecops") || t.includes("ml operations") || t.includes("ai operations")
      || t.includes("growth engineer") || t.includes("growth software")
      || t.includes("content platform engineer") || t.includes("content infrastructure")
      || RX_SWE_ABBR.test(title)) {
    return true;
  }
  for (const b of SOFT_BAD_TITLES) if (t.includes(b)) return false;
  for (const g of GOOD_SWE_TITLES) if (t.includes(g)) return true;
  return false;
}

function lowSignalReason(company, title) {
  const co = String(company || "").trim().toLowerCase();
  const ti = String(title || "").trim().toLowerCase();
  for (const mp of CONTRACTOR_MARKETPLACES) {
    if (co === mp || co.startsWith(mp) || co.includes(`${mp} `)) return "Marketplace / Contract";
  }
  for (const ev of EVERGREEN_POOL_PATTERNS) {
    if (ti.includes(ev)) return "Evergreen Pool";
  }
  return "";
}

function isUsOrRemoteEligible(meta, title, company, payText, isRemote) {
  const curCheck = `${payText || ""} ${title || ""}`;
  if (NON_USD_RX.test(curCheck) && !/\bUSD\b|\bUS\$/i.test(curCheck)) return false;
  const metaStr = cleanStr(meta || "");
  const locText = `${metaStr} ${title || ""}`;
  if (RX_NON_US_ONLY.test(locText)) return false;
  if (FOREIGN_ENTITY_RX.test(String(company || "")) && !US_LOC_RX.test(metaStr)) return false;
  const hasUs = US_LOC_RX.test(locText);
  const hasForeign = FOREIGN_LOC_RX.test(`${locText} ${company || ""}`);
  if (hasForeign && !hasUs) return false;
  if (!isRemote && metaStr.length > 0 && !hasUs) return false;
  return true;
}

function parseScaledMoney(numStr, suffix) {
  let v = Number(String(numStr || "").replace(/,/g, "")) || 0;
  if (/k/i.test(suffix)) v *= 1000;
  else if (/m/i.test(suffix)) v *= 1000000;
  return Math.round(v);
}

function extractPayFromText(text) {
  if (!text) return null;
  const cleaned = cleanStr(text);
  if (!cleaned.includes("$")) return null;
  const low = cleaned.toLowerCase();
  const re = /(?:usd|us\$)?\s*\$\s*([0-9][0-9,]*(?:\.\d+)?)\s*([kKmM]?)(?:\s*\/\s*(?:hr|hour|year|yr|mo|month))?\s*(?:(?:-|to|–|—)\s*(?:usd|us\$)?\s*\$?\s*([0-9][0-9,]*(?:\.\d+)?)\s*([kKmM]?))?\s*(?:\/\s*(?:hr|hour|year|yr|mo|month)|per\s+(?:hour|year|month))?/gi;
  const anti = ["billion", "valuation", "funding", "raised", "market cap", "arr", "revenue", "seed round", "series a", "series b", "budget", "tvl", "grant pool"];
  const nonBase = ["bonus", "sign-on", "sign on", "signing", "stipend", "relocation", "equity", "rsu", "stock", "grant"];
  const pro = ["salary", "compensation", "base salary", "base pay", "salary range", "annual base", "pay range", "/yr", "/year", "per year", "/hr", "per hour", "annually", "annual"];
  let best = null, bestScore = -999, m;
  while ((m = re.exec(cleaned)) !== null) {
    const raw = cleanStr(m[0]).replace(/[,.;:]+$/, "").trim();
    let v1 = parseScaledMoney(m[1], m[2]);
    let v2 = m[3] ? parseScaledMoney(m[3], m[4]) : 0;
    if (/\/hr|\/hour|per hour/i.test(raw)) { if (v1 > 0) v1 *= 2000; if (v2 > 0) v2 *= 2000; }
    else if (/\/mo|\/month|per month/i.test(raw)) { if (v1 > 0) v1 *= 12; if (v2 > 0) v2 *= 12; }
    const lo = v2 > 0 ? Math.min(v1, v2) : v1;
    const hi = v2 > 0 ? Math.max(v1, v2) : v1;
    if (hi < 45000 || hi > 650000 || lo < 35000) continue;
    const ctx = low.slice(Math.max(0, m.index - 70), Math.min(low.length, m.index + raw.length + 70));
    const near = low.slice(Math.max(0, m.index - 26), Math.min(low.length, m.index + raw.length + 26));
    let sc = 0;
    for (const w of anti) if (ctx.includes(w)) sc -= 50;
    for (const w of nonBase) if (near.includes(w)) sc -= 25;
    for (const w of pro) if (ctx.includes(w)) sc += 12;
    if (ctx.includes("base salary") || ctx.includes("base pay") || ctx.includes("salary range") || ctx.includes("annual base")) sc += 10;
    if (v2 > 0) sc += 10;
    if (sc > bestScore) {
      bestScore = sc;
      best = { payText: raw, payAmount: Math.round((lo + hi) / 2), payMin: lo, payMax: hi };
    }
  }
  return (bestScore >= 0 && best) ? best : null;
}

function buildCompactJob(base, fullText = "") {
  const title = cleanStr(base.title);
  const company = cleanStr(base.company || base.source || "");
  const meta = cleanStr(base.meta || "");
  if (!title || !base.url || !isPureSweTitle(title)) return null;
  if (lowSignalReason(company, title)) return null;

  const plainFull = fullText ? cleanStr(fullText) : "";
  const headerLow = `${meta} ${title}`.toLowerCase();
  const fullLow = `${headerLow} ${plainFull.toLowerCase()}`;

  const notRem = /not remote|no remote|not a remote|this role is not remote|on-site only|onsite only|in-office only/.test(fullLow);
  const hybrid = /\b(?:hybrid|on-site|onsite|in-office|in office|in person)\b/.test(headerLow);
  const remOpt = /(?:or remote|\|\s*remote|\/\s*remote|remote\s*\/|remote option|remote,\s*us|remote\s*\(u\.s|remote\s*-\s*us)/.test(headerLow);
  const locRem = /\b(?:remote|work from home|wfh|anywhere|virtual|distributed)\b/.test(headerLow);
  const descRem = /(?:100% remote|fully remote|remote-first|remote first|work remotely)/.test(fullLow);
  const isRemote = Boolean(!notRem && (!hybrid || remOpt) && (base.isRemote || locRem || (!hybrid && descRem)));

  if (!isUsOrRemoteEligible(meta, title, company, base.payText || "", isRemote)) return null;

  let payText = cleanStr(base.payText || "");
  let payAmount = Number(base.payAmount) || 0;
  let payMin = Number(base.payMin) || 0;
  let payMax = Number(base.payMax) || 0;
  if (!(payAmount > 0 && payMin > 0) && plainFull.includes("$")) {
    const p = extractPayFromText(`${payText} ${plainFull}`);
    if (p) { payText = p.payText; payAmount = p.payAmount; payMin = p.payMin; payMax = p.payMax; }
  }
  payText = payText.replace(/[,.;:]+$/, "").trim();

  let annualBonus = cleanStr(base.annualBonus || "");
  if (!annualBonus && plainFull) {
    const annPct = plainFull.match(/(?:up to\s+)?(\d{1,2}(?:\.\d)?)%\s*(?:annual|performance|target|cash|discretionary)?\s*bonus/i);
    const annDol = plainFull.match(/\$([0-9,]+(?:\.\d+)?)(k?)\s*(?:annual|performance|target|cash)?\s*bonus/i);
    if (annPct && Number(annPct[1]) > 0 && Number(annPct[1]) <= 50) {
      annualBonus = payAmount > 0 ? `${annPct[1]}% ($${fmtK(payAmount * Number(annPct[1]) / 100)}/yr)` : `${annPct[1]}% bonus`;
    } else if (annDol) {
      const amt = parseScaledMoney(annDol[1], annDol[2]);
      if (amt >= 1000 && amt <= 250000) annualBonus = `$${fmtK(amt)} bonus`;
    }
  }

  let equityInfo = cleanStr(base.equityInfo || "");
  if (!equityInfo && plainFull) {
    const eqDol = plainFull.match(/\$([0-9,]+(?:\.\d+)?)(k?)(?:\s*(?:\/\s*(?:yr|year)|per\s+year|annually))?\s*(?:in\s+)?(?:equity|rsu|rsus|stock options?|stock grant)/i);
    if (eqDol) {
      const amt = parseScaledMoney(eqDol[1], eqDol[2]);
      if (amt >= 2000 && amt <= 2000000) {
        const fourYr = /over 4 year|4-year|4 year/i.test(fullLow) || amt >= 180000;
        equityInfo = fourYr ? `$${fmtK(amt)}/4yr ($${fmtK(amt / 4)}/yr)` : `$${fmtK(amt)}/yr equity`;
      }
    } else if (/stock option|\brsu\b|\besop\b|equity package|equity grant/i.test(fullLow)) {
      equityInfo = /rsu/i.test(fullLow) ? "RSUs (unlisted $)" : (/stock option/i.test(fullLow) ? "Options (unlisted $)" : "Equity (unlisted $)");
    }
  }

  const stackHay = `${title} ${plainFull}`;
  const foundStack = [];
  for (const [rx, label] of STACK_PAIRS) {
    if (foundStack.length >= 5) break;
    if (rx.test(stackHay)) foundStack.push(label);
  }

  const tLow = title.toLowerCase();
  let minY = -1, maxY = -1;
  if (/\b(intern|internship|co-op|new grad|new graduate|junior|entry[- ]level|associate|swe i)\b/.test(tLow)) {
    minY = 0; maxY = 2;
  } else if (plainFull) {
    const rm = plainFull.match(RX_YOE_RANGE);
    const sm = !rm && plainFull.match(RX_YOE_SINGLE);
    if (rm && Number(rm[1]) <= 15) { minY = Number(rm[1]); maxY = Math.min(18, Math.max(minY, Number(rm[2]))); }
    else if (sm && Number(sm[1]) <= 15) { minY = Number(sm[1]); maxY = Math.min(18, minY + 2); }
    if (/\b(principal|distinguished|fellow)\b/.test(tLow) && minY < 8) { minY = 8; maxY = Math.max(12, maxY); }
    else if (/\b(staff|architect)\b/.test(tLow) && minY < 6) { minY = 6; maxY = Math.max(9, maxY); }
    else if (/\b(senior|sr\.?|lead|iv)\b/.test(tLow) && minY < 4) { minY = 4; maxY = Math.max(7, maxY); }
  }

  // Emit strictly compact object (omit empty / 0 / false fields to keep 60k+ jobs ~3-4.5 MB gzip)
  const out = { source: cleanStr(base.source || company), company, title, url: String(base.url) };
  if (meta) out.meta = meta.slice(0, 120);
  if (payText) out.payText = payText;
  if (payAmount > 0) out.payAmount = payAmount;
  if (payMin > 0) out.payMin = payMin;
  if (payMax > 0) out.payMax = payMax;
  if (annualBonus) out.annualBonus = annualBonus;
  if (equityInfo) out.equityInfo = equityInfo;
  if (isRemote) out.isRemote = true;
  if (minY >= 0) { out.minYoe = minY; out.maxYoe = Math.max(minY, maxY); }
  if (foundStack.length) out.techStack = foundStack.join(" · ");
  const desc = plainFull.slice(0, 240);
  if (desc) out.description = desc;
  const postedAt = Number(base.postedAt) || 0;
  if (postedAt > 1577836800000) out.postedAt = postedAt;
  return out;
}

async function fetchRaw(url, opts = {}, timeoutMs = 8000, retries = 0) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...opts,
        signal: ctrl.signal,
        headers: { "User-Agent": "OpportunityRadarCloud/69.0", ...(opts.headers || {}) }
      });
      if (res.status === 429 && attempt < retries) {
        clearTimeout(timer);
        await new Promise((r) => setTimeout(r, 800 + Math.random() * 600));
        continue;
      }
      return res;
    } catch {
      if (attempt === retries) return null;
      await new Promise((r) => setTimeout(r, 300));
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fetchJsonStatus(url, opts = {}, timeoutMs = 8000, retries = 0) {
  const res = await fetchRaw(url, opts, timeoutMs, retries);
  if (!res) return { status: 0, data: null };
  if (!res.ok) return { status: res.status, data: null };
  try {
    return { status: res.status, data: await res.json() };
  } catch {
    return { status: res.status, data: null };
  }
}

async function fetchText(url, timeoutMs = 10000) {
  const res = await fetchRaw(url, {}, timeoutMs, 0);
  if (!res || !res.ok) return "";
  try { return await res.text(); } catch { return ""; }
}

async function runPool(items, limit, fn) {
  let idx = 0;
  const n = Math.min(limit, Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      try { await fn(cur); } catch {}
    }
  }));
}

function loadJsonGz(p, fallback) {
  try {
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(p)).toString("utf8"));
  } catch { return fallback; }
}
function loadJson(p, fallback) {
  try {
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch { return fallback; }
}

function harvestAts(text, sets, companyHint = "") {
  const s = String(text || "");
  if (!s) return;
  const co = cleanStr(companyHint || "");
  const isBad = (sl) => !sl || sl.length < 2 || DEAD_SEEDS.has(sl)
    || sl === "embed" || sl === "jobs" || sl === "api" || sl === "v1" || sl === "careers" || sl === "www"
    || Boolean(lowSignalReason(sl, "Software Engineer"))
    || Boolean(co && lowSignalReason(co, "Software Engineer"));
  let m;
  const rxGh = /(?:job-)?boards\.greenhouse\.io\/([a-z0-9_-]+)/gi;
  while ((m = rxGh.exec(s)) !== null) {
    if (s.slice(Math.max(0, m.index - 8), m.index).includes(".eu.")) continue;
    const sl = m[1].toLowerCase(); if (!isBad(sl)) sets.gh.add(sl);
  }
  const rxAsh = /jobs\.ashbyhq\.com\/([a-z0-9._-]+)/gi;
  while ((m = rxAsh.exec(s)) !== null) { const sl = m[1].toLowerCase(); if (!isBad(sl)) sets.ash.add(sl); }
  const rxLev = /jobs\.lever\.co\/([a-z0-9_-]+)/gi;
  while ((m = rxLev.exec(s)) !== null) { const sl = m[1].toLowerCase(); if (!isBad(sl)) sets.lev.add(sl); }
  const rxWrk = /apply\.workable\.com\/([a-z0-9_-]+)/gi;
  while ((m = rxWrk.exec(s)) !== null) { const sl = m[1].toLowerCase(); if (!isBad(sl)) sets.wrk.add(sl); }
  const rxRip = /ats\.rippling\.com\/([a-z0-9_-]+)/gi;
  while ((m = rxRip.exec(s)) !== null) { const sl = m[1].toLowerCase(); if (!isBad(sl)) sets.rip.add(sl); }
  const rxSr = /jobs\.smartrecruiters\.com\/([A-Za-z0-9_-]+)/gi;
  while ((m = rxSr.exec(s)) !== null) {
    const sl = m[1]; if (!isBad(sl.toLowerCase())) sets.sr.set(sl.toLowerCase(), [sl, co || niceName(sl)]);
  }
}

async function runDiscover(outPath) {
  const now = Date.now();
  const deadRaw = loadJsonGz(DEAD_PATH, {});
  const dead = {};
  for (const [k, ts] of Object.entries(deadRaw || {})) {
    if (Number.isFinite(ts) && now - ts <= DEAD_TTL_MS) dead[k] = ts;
  }
  const disc = loadJson(DISCOVERED_PATH, {});
  const ghSet = new Set(SEED_GREENHOUSE.filter((s) => !DEAD_SEEDS.has(s)));
  const ashSet = new Set(SEED_ASHBY.filter((s) => !DEAD_SEEDS.has(s)));
  const levSet = new Set(SEED_LEVER.filter((s) => !DEAD_SEEDS.has(s)));
  const wrkSet = new Set();
  const ripSet = new Set(["rippling"]);
  const srMap = new Map(SEED_SMARTRECRUITERS.map(([sl, co]) => [sl.toLowerCase(), [sl, co]]));
  const wdSet = new Set(PRIORITY_WORKDAY.map(([, co, wd, site]) => `${co}|${wd}|${site}`));
  const bamSet = new Set();

  for (const sl of Object.keys(disc.greenhouse || {})) if (!DEAD_SEEDS.has(sl.toLowerCase())) ghSet.add(sl.toLowerCase());
  for (const sl of Object.keys(disc.ashby || {})) if (!DEAD_SEEDS.has(sl.toLowerCase())) ashSet.add(sl.toLowerCase());
  for (const sl of Object.keys(disc.lever || {})) if (!DEAD_SEEDS.has(sl.toLowerCase())) levSet.add(sl.toLowerCase());
  for (const sl of Object.keys(disc.workable || {})) if (!DEAD_SEEDS.has(sl.toLowerCase())) wrkSet.add(sl.toLowerCase());
  for (const sl of Object.keys(disc.rippling || {})) if (!DEAD_SEEDS.has(sl.toLowerCase())) ripSet.add(sl.toLowerCase());
  for (const [k, pair] of Object.entries(disc.smartRecruiters || {})) if (Array.isArray(pair) && pair[0]) srMap.set(k, pair);

  const sets = { gh: ghSet, ash: ashSet, lev: levSet, wrk: wrkSet, rip: ripSet, sr: srMap };

  const base = "https://raw.githubusercontent.com/feashliaa/job-board-aggregator/main/data";
  const [ghRes, ashRes, levRes, wdRes, bamRes, simpNg, simpInt, vansh, speedy] = await Promise.all([
    fetchJsonStatus(`${base}/greenhouse_companies.json`, {}, 15000),
    fetchJsonStatus(`${base}/ashby_companies.json`, {}, 15000),
    fetchJsonStatus(`${base}/lever_companies.json`, {}, 15000),
    fetchJsonStatus(`${base}/workday_companies.json`, {}, 15000),
    fetchJsonStatus(`${base}/bamboohr_companies.json`, {}, 15000),
    fetchJsonStatus("https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json", {}, 15000),
    fetchJsonStatus("https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json", {}, 15000),
    fetchJsonStatus("https://raw.githubusercontent.com/vanshb03/New-Grad-2026/dev/.github/scripts/listings.json", {}, 15000),
    fetchText("https://raw.githubusercontent.com/speedyapply/2026-SWE-College-Jobs/main/NEW_GRAD_USA.md", 12000)
  ]);

  const ingestArr = (arr, target) => {
    if (!Array.isArray(arr)) return;
    for (const raw of arr) {
      const sl = String(raw || "").trim().toLowerCase();
      if (!sl || DEAD_SEEDS.has(sl) || lowSignalReason(sl, "Software Engineer")) continue;
      target.add(sl);
    }
  };
  ingestArr(ghRes.data, ghSet);
  ingestArr(ashRes.data, ashSet);
  ingestArr(levRes.data, levSet);
  ingestArr(bamRes.data, bamSet);
  if (Array.isArray(wdRes.data)) {
    for (const raw of wdRes.data) {
      const row = String(raw || "").trim();
      const parts = row.split("|");
      if (parts.length !== 3 || !parts[0] || !/^wd\d+$/i.test(parts[1]) || !parts[2]) continue;
      wdSet.add(`${parts[0]}|${parts[1]}|${parts[2]}`);
    }
  }
  for (const list of [simpNg.data, simpInt.data, vansh.data]) {
    if (!Array.isArray(list)) continue;
    for (const x of list) if (x?.url) harvestAts(String(x.url), sets, x.company_name || "");
  }
  if (speedy) harvestAts(speedy, sets, "");

  const skipDead = (prefix, arr) => arr.filter((k) => !dead[`${prefix}:${String(k).toLowerCase()}`]);
  const manifest = {
    greenhouse: skipDead("gh", [...ghSet]),
    ashby: skipDead("ash", [...ashSet]),
    lever: skipDead("lev", [...levSet]),
    workday: skipDead("wd", [...wdSet]),
    bamboohr: skipDead("bam", [...bamSet]),
    workable: [...wrkSet].slice(0, 120),
    rippling: [...ripSet].slice(0, 120),
    smartRecruiters: [...srMap.values()].slice(0, 20),
    skippedDead: Object.keys(dead).length,
    createdAt: new Date(now).toISOString()
  };

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(manifest));
  console.log("Manifest built:", {
    gh: manifest.greenhouse.length, ash: manifest.ashby.length, lev: manifest.lever.length,
    wd: manifest.workday.length, bam: manifest.bamboohr.length, wrk: manifest.workable.length,
    rip: manifest.rippling.length, sr: manifest.smartRecruiters.length, skippedDead: manifest.skippedDead
  });
}

async function runShard({ manifestPath, shard, shards, outDir }) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const slice = (arr) => (arr || []).filter((_, i) => i % shards === shard);
  const out = [];
  const deadBoards = {};
  const discovered = { greenhouse: {}, ashby: {}, lever: {}, workable: {}, rippling: {}, smartRecruiters: {} };
  const discoverSets = { gh: new Set(), ash: new Set(), lev: new Set(), wrk: new Set(), rip: new Set(), sr: new Map() };
  const sourceStats = {};
  const now = Date.now();
  let rawCount = 0;

  const addJob = (bucket, rawJob, fullText = "") => {
    rawCount++;
    const compact = buildCompactJob(rawJob, fullText);
    if (!compact) return;
    out.push(compact);
    sourceStats[bucket] = (sourceStats[bucket] || 0) + 1;
  };

  const ghList = slice(manifest.greenhouse);
  const ashList = slice(manifest.ashby);
  const levList = slice(manifest.lever);
  const wdList = slice(manifest.workday);
  const bamList = slice(manifest.bamboohr);

  console.log(`Shard ${shard}/${shards}: gh=${ghList.length} ash=${ashList.length} lev=${levList.length} wd=${wdList.length} bam=${bamList.length}`);

  // 1. Greenhouse (CRITICAL DATE FIX: Math.max(first_published, updated_at))
  await runPool(ghList, 28, async (slug) => {
    const { status, data } = await fetchJsonStatus(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {}, 9000, 1);
    if (status === 404 || status === 410) { deadBoards[`gh:${slug}`] = now; return; }
    if (!Array.isArray(data?.jobs)) return;
    const co = niceName(slug);
    for (const j of data.jobs) {
      if (!j.title || !j.absolute_url) continue;
      if (!isPureSweTitle(j.title)) { rawCount++; continue; }
      const loc = cleanStr(j.location?.name || "");
      const postedAt = Math.max(parseRealDate(j.first_published), parseRealDate(j.updated_at));
      addJob("greenhouse", {
        source: co, company: co, title: j.title, url: j.absolute_url, meta: loc,
        isRemote: /remote/i.test(loc), postedAt
      }, j.content ? stripHtml(j.content) : "");
    }
  });

  // 2. Ashby
  await runPool(ashList, 24, async (slug) => {
    const { status, data } = await fetchJsonStatus(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`, {}, 8000, 1);
    if (status === 404 || status === 410) { deadBoards[`ash:${slug}`] = now; return; }
    if (!Array.isArray(data?.jobs)) return;
    const co = niceName(slug);
    for (const j of data.jobs) {
      const url = j.jobUrl || j.applyUrl;
      if (!j.title || !url) continue;
      if (!isPureSweTitle(j.title)) { rawCount++; continue; }
      const loc = cleanStr(j.location || "");
      const rec = {
        source: co, company: co, title: j.title, url,
        meta: loc + (j.isRemote && !/remote/i.test(loc) ? " | Remote" : ""),
        payText: j.compensation?.compensationTierSummary || "",
        isRemote: Boolean(j.isRemote),
        postedAt: parseRealDate(j.publishedAt)
      };
      const comps = j.compensation?.compensationTiers?.[0]?.components;
      let nonUsd = false;
      if (Array.isArray(comps)) {
        for (const c of comps) {
          const ct = String(c.compensationType || "").toLowerCase();
          const cur = String(c.currencyCode || "USD").toUpperCase();
          if (cur && cur !== "USD" && cur !== "$") { nonUsd = true; break; }
          const lo = Number(c.minValue || 0), hi = Number(c.maxValue || 0);
          const mult = /hour/i.test(c.interval) ? 2000 : (/month/i.test(c.interval) ? 12 : 1);
          if ((ct.includes("salary") || ct.includes("base")) && (lo > 0 || hi > 0)) {
            const aLo = Math.round((lo || hi) * mult), aHi = Math.round((hi || lo) * mult);
            if (aHi >= 45000 && aHi <= 650000) {
              rec.payMin = Math.min(aLo, aHi); rec.payMax = Math.max(aLo, aHi);
              rec.payAmount = Math.round((rec.payMin + rec.payMax) / 2);
              rec.payText = rec.payMin !== rec.payMax ? `$${fmtK(rec.payMin)} - $${fmtK(rec.payMax)}` : `$${fmtK(rec.payMax)}`;
            }
          } else if (ct.includes("bonus") && (lo > 0 || hi > 0)) {
            rec.annualBonus = `$${fmtK(hi || lo)} bonus`;
          } else if (ct.includes("equity") && (lo > 0 || hi > 0)) {
            const v = Math.round(hi || lo);
            rec.equityInfo = v <= 10 ? `${v}% equity` : `$${fmtK(v)} equity`;
          }
        }
      }
      if (!nonUsd) addJob("ashby", rec, j.descriptionPlain || (j.descriptionHtml ? stripHtml(j.descriptionHtml) : ""));
    }
  });

  // 3. Lever
  await runPool(levList, 20, async (slug) => {
    const { status, data } = await fetchJsonStatus(`https://api.lever.co/v0/postings/${slug}?mode=json`, {}, 8000, 1);
    if (status === 404 || status === 410) { deadBoards[`lev:${slug}`] = now; return; }
    if (!Array.isArray(data)) return;
    const co = niceName(slug);
    for (const j of data) {
      if (!j.text || !j.hostedUrl) continue;
      if (!isPureSweTitle(j.text)) { rawCount++; continue; }
      const loc = cleanStr(j.categories?.location || "");
      const wt = cleanStr(j.workplaceType || "").toLowerCase();
      const rec = {
        source: co, company: co, title: j.text, url: j.hostedUrl,
        meta: loc + (wt.includes("remote") && !/remote/i.test(loc) ? " | Remote" : ""),
        isRemote: wt.includes("remote"),
        postedAt: j.createdAt > 1577836800000 ? j.createdAt : 0
      };
      const sr = j.salaryRange;
      if (sr && (sr.min > 0 || sr.max > 0)) {
        const cur = String(sr.currency || "USD").toUpperCase();
        if (cur && cur !== "USD" && cur !== "$") continue;
        const mult = /hour/i.test(sr.interval) ? 2000 : (/month/i.test(sr.interval) ? 12 : 1);
        const aLo = Math.round((sr.min || sr.max) * mult), aHi = Math.round((sr.max || sr.min) * mult);
        if (aHi >= 45000 && aHi <= 650000) {
          rec.payMin = Math.min(aLo, aHi); rec.payMax = Math.max(aLo, aHi);
          rec.payAmount = Math.round((rec.payMin + rec.payMax) / 2);
          rec.payText = rec.payMin !== rec.payMax ? `$${fmtK(rec.payMin)} - $${fmtK(rec.payMax)}` : `$${fmtK(rec.payMax)}`;
        }
      }
      addJob("lever", rec, j.descriptionPlain || (j.description ? stripHtml(j.description) : ""));
    }
  });

  function findWorkdayUsFacet(facets, depth = 0, inheritedParam = "") {
    if (!Array.isArray(facets) || depth > 6) return null;
    for (const f of facets) {
      if (!f || typeof f !== "object") continue;
      const param = f.facetParameter || inheritedParam || "";
      if (Array.isArray(f.values)) {
        for (const v of f.values) {
          if (!v || typeof v !== "object") continue;
          const desc = String(v.descriptor || "").trim();
          if (param && v.id && /^(united states|united states of america|usa|us|remote[- ]usa|remote[- ]us)$/i.test(desc)) {
            return { param, id: v.id };
          }
          if (Array.isArray(v.values)) {
            const inner = findWorkdayUsFacet([v], depth + 1, param);
            if (inner) return inner;
          }
        }
      }
    }
    return null;
  }

  // 4. Workday (priority tenants FIRST at 3x concurrency with diagnostics, then remaining at 10x)
  const priorityWd = [];
  const otherWd = [];
  for (const row of wdList) {
    const [coSlug, wd, site] = String(row || "").split("|");
    if (!coSlug || !wd || !site) continue;
    const key = `${coSlug}|${wd}|${site}`.toLowerCase();
    if (PRIORITY_WD_KEYS.has(key)) priorityWd.push(row);
    else otherWd.push(row);
  }

  const crawlWorkdayRow = async (row, isPriority) => {
    const [coSlug, wd, site] = String(row || "").split("|");
    if (!coSlug || !wd || !site) return;
    const key = `${coSlug}|${wd}|${site}`.toLowerCase();
    const coName = PRIORITY_WD_CO.get(key) || niceName(coSlug);
    const api = `https://${coSlug}.${wd}.myworkdayjobs.com/wday/cxs/${coSlug}/${site}/jobs`;
    const base = `https://${coSlug}.${wd}.myworkdayjobs.com/${site}`;
    const timeoutMs = isPriority ? 10000 : 6000;
    const retries = isPriority ? 1 : 0;
    const headers = isPriority
      ? { "Content-Type": "application/json", Accept: "application/json" }
      : { "Content-Type": "application/json" };
    let appliedFacets = {};
    let usFiltered = false;
    let firstQuery = true;
    let coKept = 0;

    const firstProbe = await fetchJsonStatus(api, {
      method: "POST",
      headers,
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: "Software Engineer" })
    }, timeoutMs, retries);
    if (firstProbe.status === 404 || firstProbe.status === 400 || firstProbe.status === 422 || firstProbe.status === 410) {
      deadBoards[`wd:${key}`] = now;
      if (isPriority) console.log("WD priority:", coName, `status=${firstProbe.status}`, "usFacet=false", "kept=0");
      return;
    }
    const usFacet = findWorkdayUsFacet(firstProbe.data?.facets);
    if (usFacet) {
      appliedFacets = { [usFacet.param]: [usFacet.id] };
      usFiltered = true;
    }

    const queries = isPriority
      ? [["Software Engineer", usFiltered ? 800 : 400], ["Software", 200]]
      : [["Software Engineer", 100]];

    for (const [q, maxOff] of queries) {
      for (let off = 0; off < maxOff; off += 20) {
        let data = null;
        if (firstQuery && off === 0 && !usFiltered) {
          firstQuery = false;
          data = firstProbe.data;
        } else {
          firstQuery = false;
          const res = await fetchJsonStatus(api, {
            method: "POST",
            headers,
            body: JSON.stringify({ appliedFacets, limit: 20, offset: off, searchText: q })
          }, timeoutMs, retries);
          data = res.data;
        }
        const arr = data?.jobPostings || [];
        if (!arr.length) break;
        for (const j of arr) {
          if (!j.title || !j.externalPath) continue;
          let loc = cleanStr(j.locationsText || "");
          if (usFiltered && (!loc || /^\d+\s+locations?$/i.test(loc))) {
            loc = loc ? `United States (${loc})` : "United States";
          }
          const before = out.length;
          addJob("workday", {
            source: coName, company: coName, title: j.title, url: base + j.externalPath,
            meta: loc, postedAt: parseWorkdayPostedOn(j.postedOn)
          }, `${coName} — ${cleanStr(j.title)} (${loc}).`);
          if (out.length > before) coKept++;
        }
        if (arr.length < 20) break;
      }
    }
    if (isPriority) console.log("WD priority:", coName, `status=${firstProbe.status}`, `usFacet=${Boolean(usFacet)}`, `kept=${coKept}`);
  };

  if (priorityWd.length) await runPool(priorityWd, 3, (row) => crawlWorkdayRow(row, true));
  if (otherWd.length) await runPool(otherWd, 10, (row) => crawlWorkdayRow(row, false));

  // 5. BambooHR (11,316+ boards)
  await runPool(bamList, 28, async (slug) => {
    const { status, data } = await fetchJsonStatus(`https://${slug}.bamboohr.com/careers/list`, {}, 5000, 0);
    if (status === 404 || status === 410) { deadBoards[`bam:${slug}`] = now; return; }
    const arr = data?.result;
    if (!Array.isArray(arr) || !arr.length) return;
    const co = niceName(slug);
    for (const j of arr) {
      const title = cleanStr(j?.jobOpeningName || "");
      if (!title || !j?.id) continue;
      if (!isPureSweTitle(title)) { rawCount++; continue; }
      const city = j.atsLocation?.city || j.location?.city || "";
      const state = j.atsLocation?.state || j.atsLocation?.province || j.location?.state || "";
      const country = j.atsLocation?.country || "";
      const loc = [city, state, country].filter(Boolean).join(", ");
      const isRem = Boolean(j.isRemote || String(j.locationType) === "1" || /remote/i.test(loc));
      addJob("bamboohr", {
        source: co, company: co, title, url: `https://${slug}.bamboohr.com/careers/${j.id}`,
        meta: loc + (isRem && !/remote/i.test(loc) ? " | Remote" : ""), isRemote: isRem
      }, `${co} — ${title} (${loc}).`);
    }
  });

  // 6. Shard 0 ONLY: centralized APIs & small ATS lists
  if (shard === 0) {
    // Himalayas targeted SWE search (totalCount: 5,000!)
    const himQueries = [
      "software engineer", "backend engineer", "frontend engineer", "full stack engineer",
      "machine learning engineer", "devops engineer", "data engineer", "mobile engineer"
    ];
    const himTasks = [];
    for (const q of himQueries) for (let pg = 1; pg <= 12; pg++) himTasks.push([q, pg]);
    await runPool(himTasks, 4, async ([q, pg]) => {
      const { data } = await fetchJsonStatus(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&page=${pg}`, {}, 9000, 1);
      for (const j of (data?.jobs || [])) {
        const appUrl = j.applicationLink || j.guid;
        if (!j.title || !appUrl) continue;
        harvestAts(`${appUrl} ${j.description || ""}`, discoverSets, j.companyName || "");
        const hasPay = j.minSalary >= 50000 && (j.maxSalary || j.minSalary) >= j.minSalary;
        const locs = Array.isArray(j.locationRestrictions) && j.locationRestrictions.length
          ? j.locationRestrictions.join(", ") : "United States";
        addJob("himalayas", {
          source: "Himalayas", company: j.companyName || "Remote Co", title: j.title, url: appUrl,
          meta: `Remote | ${locs}`,
          payText: hasPay ? `$${fmtK(j.minSalary)} - $${fmtK(j.maxSalary || j.minSalary)}` : "",
          payMin: hasPay ? Math.round(j.minSalary) : 0,
          payMax: hasPay ? Math.round(j.maxSalary || j.minSalary) : 0,
          payAmount: hasPay ? Math.round((j.minSalary + (j.maxSalary || j.minSalary)) / 2) : 0,
          isRemote: true,
          postedAt: j.pubDate > 1e11 ? j.pubDate : (j.pubDate ? j.pubDate * 1000 : now)
        }, stripHtml(j.description || j.excerpt || ""));
      }
    });

    // Rippling ATS
    await runPool(manifest.rippling || [], 12, async (slug) => {
      const { data } = await fetchJsonStatus(`https://api.rippling.com/platform/api/ats/v1/board/${slug}/jobs`, {}, 8000, 0);
      if (!Array.isArray(data)) return;
      const co = niceName(slug);
      if (data.length > 0) discovered.rippling[slug] = co;
      for (const j of data) {
        if (!j?.name || !j?.uuid) continue;
        const url = j.url || `https://ats.rippling.com/${slug}/jobs/${j.uuid}`;
        const loc = cleanStr(j.workLocation?.label || "");
        addJob("rippling", { source: co, company: co, title: j.name, url, meta: loc, isRemote: /remote/i.test(loc) }, `${co} — ${j.name} (${loc}).`);
      }
    });

    // Workable
    await runPool(manifest.workable || [], 12, async (slug) => {
      const { data } = await fetchJsonStatus(`https://apply.workable.com/api/v1/widget/accounts/${slug}`, {}, 8000, 0);
      if (!Array.isArray(data?.jobs)) return;
      const co = niceName(slug);
      if (data.jobs.length > 0) discovered.workable[slug] = co;
      for (const j of data.jobs) {
        if (!j.title || !j.url) continue;
        const loc = [j.city, j.state, j.country].filter(Boolean).join(", ");
        addJob("workable", {
          source: co, company: co, title: j.title, url: j.url,
          meta: loc + (j.telecommuting && !/remote/i.test(loc) ? " | Remote" : ""),
          isRemote: Boolean(j.telecommuting), postedAt: parseRealDate(j.published_on)
        }, `${co} — ${j.title} (${loc}).`);
      }
    });

    // SmartRecruiters
    for (const [slug, co] of (manifest.smartRecruiters || [])) {
      for (let off = 0; off < 400; off += 100) {
        const { data } = await fetchJsonStatus(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?q=software&limit=100&offset=${off}`, {}, 9000, 0);
        const arr = data?.content || [];
        if (!arr.length) break;
        for (const j of arr) {
          if (!j.name || !j.id) continue;
          const loc = [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(", ");
          addJob("smartrecruiters", {
            source: co, company: co, title: j.name,
            url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
            meta: loc + (j.location?.remote ? " | Remote" : ""),
            isRemote: Boolean(j.location?.remote), postedAt: parseRealDate(j.releasedDate)
          }, `${co} — ${j.name} (${loc}).`);
        }
        if (arr.length < 100) break;
      }
    }

    // Amazon (3 categories x 12 offsets)
    for (const cat of ["software-development", "systems-quality-security-engineering", "machine-learning-science"]) {
      await runPool(Array.from({ length: 12 }, (_, i) => i * 100), 6, async (off) => {
        const { data } = await fetchJsonStatus(`https://www.amazon.jobs/en/search.json?normalized_country_code[]=USA&category[]=${cat}&offset=${off}&result_limit=100`, {}, 10000, 0);
        for (const j of (data?.jobs || [])) {
          if (!j.title || !j.job_path) continue;
          addJob("amazon", {
            source: "Amazon", company: "Amazon", title: j.title,
            url: `https://www.amazon.jobs${j.job_path}`,
            meta: cleanStr(j.normalized_location || "United States"),
            postedAt: parseRealDate(j.posted_date)
          }, stripHtml(`${j.description || ""} ${j.basic_qualifications || ""}`));
        }
      });
    }

    // Netflix Eightfold (politely paced num=10 + 429 retry to avoid throttling)
    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
    let nfConsec429 = 0;
    for (const nfQ of ["software+engineer", "machine+learning+engineer", "data+engineer"]) {
      if (nfConsec429 >= 3) break;
      for (let start = 0; start < 180; start += 10) {
        let data = null;
        for (const delay of [0, 1500, 3000]) {
          if (delay > 0) await sleepMs(delay);
          const res = await fetchJsonStatus(
            `https://explore.jobs.netflix.net/api/apply/v2/jobs?domain=netflix.com&query=${nfQ}&location=United+States&start=${start}&num=10&sort_by=new`,
            { headers: { Accept: "application/json" } },
            10000, 0
          );
          if (res.status === 429) { nfConsec429++; continue; }
          nfConsec429 = 0;
          data = res.data;
          break;
        }
        const arr = data?.positions || [];
        if (!arr.length) break;
        for (const j of arr) {
          if (!j.name || !j.canonicalPositionUrl) continue;
          addJob("netflix", {
            source: "Netflix", company: "Netflix", title: j.name, url: j.canonicalPositionUrl,
            meta: cleanStr(j.location || "United States"),
            postedAt: j.t_create ? j.t_create * 1000 : 0
          }, stripHtml(j.job_description || ""));
        }
        if (arr.length < 10) break;
        await sleepMs(650);
      }
    }

    // Oracle Cloud HCM (Oracle & JPMorgan)
    for (const [co, baseApi, baseUrl] of [
      ["Oracle", "https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_45001,limit=50,keyword=", "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/"],
      ["JPMorgan Chase", "https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_1001,limit=50,keyword=", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/"]
    ]) {
      for (const kw of ["%22Software%20Engineer%22", "%22Developer%22"]) {
        await runPool(Array.from({ length: 20 }, (_, i) => i * 50), 6, async (off) => {
          const { data } = await fetchJsonStatus(`${baseApi}${kw},offset=${off}`, {}, 10000, 0);
          for (const j of (data?.items?.[0]?.requisitionList || [])) {
            if (!j.Title || !j.Id) continue;
            addJob("oracle_hcm", {
              source: co, company: co, title: j.Title, url: baseUrl + j.Id,
              meta: cleanStr(j.PrimaryLocation || "United States"),
              postedAt: parseRealDate(j.PostedDate)
            }, stripHtml(j.ShortDescriptionStr || ""));
          }
        });
      }
    }

    // Intuit (verified JSON-wrapped TalentBrew API: /search-jobs/results)
    let intuitMaxPages = 14;
    for (let pg = 1; pg <= intuitMaxPages; pg++) {
      const { data } = await fetchJsonStatus(
        `https://jobs.intuit.com/search-jobs/results?ActiveFacetID=0&CurrentPage=${pg}&RecordsPerPage=15&Keywords=software%20engineer&SearchResultsModuleName=Search+Results`,
        { headers: { Accept: "application/json" } }, 10000, 0
      );
      const html = String(data?.results || "");
      if (!html) break;
      if (pg === 1) {
        const tp = html.match(/data-total-pages="(\d+)"/i);
        if (tp) intuitMaxPages = Math.min(20, Math.max(1, Number(tp[1]) || 1));
      }
      const cards = html.match(/<li[^>]*data-intuit-jobid=[\s\S]*?<\/li>/gi) || [];
      if (!cards.length) break;
      for (const card of cards) {
        const hm = card.match(/<a[^>]+href="([^"]+)"/i);
        const tm = card.match(/<h2>([\s\S]*?)<\/h2>/i);
        const lm = card.match(/<span[^>]*class="job-location"[^>]*>([\s\S]*?)<\/span>/i);
        if (!hm || !tm) continue;
        const href = decodeHtml(hm[1]);
        const url = href.startsWith("http") ? href : `https://jobs.intuit.com${href}`;
        const title = stripHtml(tm[1]);
        const loc = lm ? stripHtml(lm[1]) : "";
        addJob("intuit", {
          source: "Intuit", company: "Intuit", title, url,
          meta: loc, isRemote: /remote/i.test(loc)
        }, `Intuit — ${title}${loc ? ` (${loc})` : ""}.`);
      }
    }

    // Remotive
    const rem = await fetchJsonStatus("https://remotive.com/api/remote-jobs?category=software-dev&limit=200", {}, 10000, 0);
    for (const j of (rem.data?.jobs || [])) {
      if (!j.title || !j.url) continue;
      harvestAts(`${j.url} ${j.description || ""}`, discoverSets, j.company_name || "");
      addJob("remotive", {
        source: "Remotive", company: j.company_name || "Remote Co", title: j.title, url: j.url,
        meta: `${cleanStr(j.candidate_required_location || "Remote")} | Remote`,
        payText: j.salary || "", isRemote: true, postedAt: parseRealDate(j.publication_date) || now
      }, stripHtml(j.description || ""));
    }

    // RemoteOK
    const rok = await fetchJsonStatus("https://remoteok.com/api", {}, 10000, 0);
    if (Array.isArray(rok.data)) {
      for (const j of rok.data.slice(1)) {
        if (!j?.position || !j?.url) continue;
        harvestAts(`${j.url} ${j.description || ""}`, discoverSets, j.company || "");
        const hasPay = j.salary_min >= 50000;
        addJob("remoteok", {
          source: "RemoteOK", company: j.company || "Remote Co", title: j.position, url: j.url,
          meta: `${cleanStr(j.location || "Remote")} | Remote`, isRemote: true,
          payText: hasPay ? `$${fmtK(j.salary_min)} - $${fmtK(j.salary_max || j.salary_min)}` : "",
          payAmount: hasPay ? Math.round((j.salary_min + (j.salary_max || j.salary_min)) / 2) : 0,
          postedAt: j.epoch ? j.epoch * 1000 : now
        }, stripHtml(j.description || ""));
      }
    }

    // WeWorkRemotely (5 RSS feeds)
    for (const feedUrl of [
      "https://weworkremotely.com/categories/remote-programming-jobs.rss",
      "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
      "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss",
      "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
      "https://weworkremotely.com/categories/remote-devops-sysadmin-jobs.rss"
    ]) {
      const xml = await fetchText(feedUrl, 10000);
      if (!xml) continue;
      for (const block of (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []).slice(0, 100)) {
        const rawTitle = decodeHtml(extractXmlTag(block, "title"));
        const link = decodeHtml(extractXmlTag(block, "link")).trim();
        if (!rawTitle || !link) continue;
        let co = "Remote Co", title = cleanStr(rawTitle);
        const colon = title.indexOf(":");
        if (colon > 1 && colon < 48) { co = cleanStr(title.slice(0, colon)); title = cleanStr(title.slice(colon + 1)); }
        const descRaw = extractXmlTag(block, "description");
        harvestAts(`${link} ${descRaw}`, discoverSets, co);
        const region = cleanStr(extractXmlTag(block, "region"));
        addJob("weworkremotely", {
          source: "WeWorkRemotely", company: co, title, url: link,
          meta: region ? `${region} | Remote` : "Remote", isRemote: true,
          postedAt: parseRealDate(extractXmlTag(block, "pubDate")) || now
        }, stripHtml(descRaw));
      }
    }

    // Working Nomads
    const wn = await fetchJsonStatus("https://www.workingnomads.com/api/exposed_jobs/", {}, 10000, 0);
    if (Array.isArray(wn.data)) {
      for (const j of wn.data.slice(0, 250)) {
        if (!j?.title || !j?.url) continue;
        harvestAts(`${j.url} ${j.description || ""}`, discoverSets, j.company_name || "");
        const loc = cleanStr(j.location || "Remote");
        addJob("workingnomads", {
          source: "Working Nomads", company: j.company_name || "Remote Co", title: j.title, url: j.url,
          meta: loc ? `${loc} | Remote` : "Remote", isRemote: true,
          postedAt: parseRealDate(j.pub_date) || now
        }, stripHtml(j.description || ""));
      }
    }

    // Jobicy unified + v2 engineering
    for (const ju of [
      "https://jobicy.com/api/jobs?count=100",
      "https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering"
    ]) {
      const jr = await fetchJsonStatus(ju, {}, 10000, 0);
      for (const j of (jr.data?.jobs || [])) {
        if (!j.jobTitle || !j.url) continue;
        harvestAts(`${j.url} ${j.jobDescription || ""}`, discoverSets, j.companyName || "");
        addJob("jobicy", {
          source: "Jobicy", company: j.companyName || "Remote Co", title: j.jobTitle, url: j.url,
          meta: `${cleanStr(j.jobGeo || "Remote")} | Remote`, isRemote: true,
          payAmount: j.annualSalaryMin >= 50000 ? Math.round((j.annualSalaryMin + (j.annualSalaryMax || j.annualSalaryMin)) / 2) : 0,
          postedAt: parseRealDate(j.pubDate) || now
        }, stripHtml(j.jobExcerpt || j.jobDescription || ""));
      }
    }

    // Arbeitnow (6 pages — strict US/Remote filter strips German/EU noise)
    await runPool([1, 2, 3, 4, 5, 6], 3, async (pg) => {
      const { data } = await fetchJsonStatus(`https://www.arbeitnow.com/api/job-board-api?page=${pg}`, {}, 8000, 0);
      for (const j of (data?.data || [])) {
        if (!j?.title || !j?.url) continue;
        harvestAts(`${j.url} ${j.description || ""}`, discoverSets, j.company_name || "");
        addJob("arbeitnow", {
          source: "Arbeitnow", company: j.company_name || "Tech Co", title: j.title, url: j.url,
          meta: cleanStr(j.location || (j.remote ? "Remote" : "")),
          isRemote: Boolean(j.remote), postedAt: j.created_at ? j.created_at * 1000 : now
        }, stripHtml(j.description || ""));
      }
    });

    // HN Who's Hiring
    const hnS = await fetchJsonStatus("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=8", {}, 10000, 0);
    const thread = (hnS.data?.hits || []).find((h) => /who is hiring/i.test(h?.title || ""));
    if (thread?.objectID) {
      const item = await fetchJsonStatus(`https://hn.algolia.com/api/v1/items/${thread.objectID}`, {}, 12000, 0);
      for (const c of (item.data?.children || []).slice(0, 220)) {
        const txtHtml = c?.text || "";
        if (!txtHtml || !c?.id) continue;
        const plain = stripHtml(txtHtml);
        const parts = (plain.split(/\n/)[0] || plain.slice(0, 160)).split("|").map(cleanStr);
        const co = (parts[0] || "HN Startup").slice(0, 60);
        harvestAts(txtHtml, discoverSets, co);
        const urlMatch = txtHtml.match(/href="(https?:\/\/[^"]+)"/i);
        const url = urlMatch ? decodeHtml(urlMatch[1]) : `https://news.ycombinator.com/item?id=${c.id}`;
        const roleHint = parts[1] || parts[0] || "";
        if (parts.length >= 2 && isPureSweTitle(roleHint)) {
          const locHint = parts.slice(1).join(" | ").slice(0, 120);
          addJob("hn", {
            source: "HN Who's Hiring", company: co, title: roleHint.slice(0, 110), url,
            meta: locHint || "United States", isRemote: /\bremote\b/i.test(locHint || plain.slice(0, 200)),
            postedAt: parseRealDate(c.created_at) || now
          }, plain);
        }
      }
    }

    for (const s of discoverSets.gh) discovered.greenhouse[s] = niceName(s);
    for (const s of discoverSets.ash) discovered.ashby[s] = niceName(s);
    for (const s of discoverSets.lev) discovered.lever[s] = niceName(s);
    for (const s of discoverSets.wrk) discovered.workable[s] = niceName(s);
    for (const s of discoverSets.rip) discovered.rippling[s] = niceName(s);
    for (const [k, pair] of discoverSets.sr.entries()) discovered.smartRecruiters[k] = pair;
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `shard-${shard}.json.gz`), zlib.gzipSync(Buffer.from(JSON.stringify(out), "utf8"), { level: 5 }));
  fs.writeFileSync(path.join(outDir, `shard-${shard}-meta.json`), JSON.stringify({
    shard, rawCount, keptCount: out.length, sourceStats,
    boardsCrawled: { gh: ghList.length, ash: ashList.length, lev: levList.length, wd: wdList.length, bam: bamList.length },
    deadBoards, discovered
  }));
  console.log(`Shard ${shard} done: raw=${rawCount} -> kept=${out.length}, dead=${Object.keys(deadBoards).length}`, sourceStats);
}

async function runMerge(inDir) {
  const now = Date.now();
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  const files = fs.readdirSync(inDir).sort();
  const byUrl = new Map();
  let rawScanned = 0;
  const sourceBreakdown = {};
  const boardsCrawled = { greenhouse: 0, ashby: 0, lever: 0, workday: 0, bamboohr: 0 };
  const mergedDead = { ...loadJsonGz(DEAD_PATH, {}) };
  const prevDisc = loadJson(DISCOVERED_PATH, { greenhouse: {}, ashby: {}, lever: {}, workable: {}, rippling: {}, smartRecruiters: {} });
  const nextDisc = {
    greenhouse: { ...(prevDisc.greenhouse || {}) },
    ashby: { ...(prevDisc.ashby || {}) },
    lever: { ...(prevDisc.lever || {}) },
    workable: { ...(prevDisc.workable || {}) },
    rippling: { ...(prevDisc.rippling || {}) },
    smartRecruiters: { ...(prevDisc.smartRecruiters || {}) }
  };

  let shardFiles = 0;
  for (const fn of files) {
    const full = path.join(inDir, fn);
    if (fn.endsWith(".json.gz")) {
      shardFiles++;
      const arr = JSON.parse(zlib.gunzipSync(fs.readFileSync(full)).toString("utf8"));
      for (const j of arr) {
        if (!j || !j.url || !j.title) continue;
        const prev = byUrl.get(j.url);
        if (!prev) {
          byUrl.set(j.url, j);
        } else {
          const jScore = (j.payAmount ? 10 : 0) + (j.postedAt ? 2 : 0) + ((j.description || "").length > (prev.description || "").length ? 1 : 0);
          const pScore = (prev.payAmount ? 10 : 0) + (prev.postedAt ? 2 : 0);
          if (jScore > pScore || (jScore === pScore && (j.postedAt || 0) > (prev.postedAt || 0))) {
            byUrl.set(j.url, { ...prev, ...j, postedAt: Math.max(prev.postedAt || 0, j.postedAt || 0) });
          }
        }
      }
    } else if (fn.endsWith("-meta.json")) {
      const m = JSON.parse(fs.readFileSync(full, "utf8"));
      rawScanned += Number(m.rawCount) || 0;
      for (const [k, v] of Object.entries(m.sourceStats || {})) sourceBreakdown[k] = (sourceBreakdown[k] || 0) + v;
      boardsCrawled.greenhouse += m.boardsCrawled?.gh || 0;
      boardsCrawled.ashby += m.boardsCrawled?.ash || 0;
      boardsCrawled.lever += m.boardsCrawled?.lev || 0;
      boardsCrawled.workday += m.boardsCrawled?.wd || 0;
      boardsCrawled.bamboohr += m.boardsCrawled?.bam || 0;
      for (const [dk, ts] of Object.entries(m.deadBoards || {})) mergedDead[dk] = ts;
      for (const k of ["greenhouse", "ashby", "lever", "workable", "rippling", "smartRecruiters"]) {
        Object.assign(nextDisc[k], m.discovered?.[k] || {});
      }
    }
  }

  // Merge residential Workday supplement (<= 72h fresh) to recover 429'd Workday tenants (Nvidia, Zillow, etc.)
  let workdaySupplementUpdatedAt = null;
  if (fs.existsSync(WD_SUPPLEMENT_PATH)) {
    const supp = loadJsonGz(WD_SUPPLEMENT_PATH, null);
    const suppTs = parseRealDate(supp?.updatedAt);
    if (supp && Array.isArray(supp.jobs) && suppTs > 0 && (now - suppTs) <= WD_SUPPLEMENT_MAX_AGE_MS) {
      let addedOrUpgraded = 0;
      for (const j of supp.jobs) {
        if (!j || !j.url || !j.title) continue;
        const prev = byUrl.get(j.url);
        if (!prev) {
          byUrl.set(j.url, j);
          addedOrUpgraded++;
        } else {
          const jScore = (j.payAmount ? 10 : 0) + (j.postedAt ? 2 : 0) + ((j.description || "").length > (prev.description || "").length ? 1 : 0);
          const pScore = (prev.payAmount ? 10 : 0) + (prev.postedAt ? 2 : 0);
          if (jScore > pScore || (jScore === pScore && (j.postedAt || 0) > (prev.postedAt || 0))) {
            byUrl.set(j.url, { ...prev, ...j, postedAt: Math.max(prev.postedAt || 0, j.postedAt || 0) });
            addedOrUpgraded++;
          }
        }
      }
      sourceBreakdown.workday_supplement = addedOrUpgraded;
      workdaySupplementUpdatedAt = supp.updatedAt;
      console.log(`Merged workday-supplement.json.gz: ${supp.jobs.length} input -> ${addedOrUpgraded} added/upgraded (updatedAt=${supp.updatedAt})`);
    } else {
      console.log(`Skipped stale/invalid workday-supplement.json.gz (updatedAt=${supp?.updatedAt || "none"})`);
    }
  }

  // Per-company cap (keep priced & freshest first) + global diversity-aware 70k cap
  const rankJob = (j) => {
    const ageDays = j.postedAt ? Math.max(0, (now - j.postedAt) / DAY_MS) : 45;
    return (j.payAmount > 0 ? 40 : 0) + (j.isRemote ? 18 : 0) + (j.techStack ? 8 : 0)
      + Math.max(0, 35 - ageDays * 0.5);
  };
  const byCo = new Map();
  for (const j of byUrl.values()) {
    const ck = String(j.company || j.source || "?").toLowerCase();
    if (!byCo.has(ck)) byCo.set(ck, []);
    byCo.get(ck).push(j);
  }
  const capped = [];
  for (const list of byCo.values()) {
    if (list.length > PER_COMPANY_CAP) {
      list.sort((a, b) => rankJob(b) - rankJob(a));
      capped.push(...list.slice(0, PER_COMPANY_CAP));
    } else {
      capped.push(...list);
    }
  }
  let finalJobs = capped;
  if (finalJobs.length > TOTAL_JOB_CAP) {
    finalJobs.sort((a, b) => rankJob(b) - rankJob(a));
    finalJobs = finalJobs.slice(0, TOTAL_JOB_CAP);
  }

  console.log(`Merged ${shardFiles} shards: unique=${byUrl.size}, capped=${finalJobs.length}, raw=${rawScanned}`);
  if (finalJobs.length < MIN_SAFE_MERGE) {
    throw new Error(`Merge degraded: only ${finalJobs.length} jobs (minSafe=${MIN_SAFE_MERGE}). Preserving existing docs/mega-index.json.gz.`);
  }

  // Persistent firstSeenAt (90-day TTL)
  const seenExists = fs.existsSync(SEEN_PATH);
  const prevSeen = seenExists ? loadJsonGz(SEEN_PATH, {}) : {};
  const nextSeen = {};
  for (const [k, ts] of Object.entries(prevSeen || {})) {
    if (Number.isFinite(ts) && now - ts <= SEEN_TTL_MS) nextSeen[k] = ts;
  }

  const companies = new Set();
  let remoteCount = 0, fresh72hCount = 0, pricedCount = 0;
  for (const j of finalJobs) {
    const key = urlHash(j.url);
    const prevFirst = prevSeen[key];
    if (prevFirst) j.firstSeenAt = prevFirst;
    else if (!seenExists) j.firstSeenAt = j.postedAt > 0 ? j.postedAt : (now - 14 * DAY_MS);
    else j.firstSeenAt = now;
    nextSeen[key] = j.firstSeenAt;
    companies.add(String(j.company || j.source || "").toLowerCase());
    if (j.isRemote) remoteCount++;
    if (j.postedAt > 0 && now - j.postedAt <= 72 * 3600000) fresh72hCount++;
    if (j.payAmount > 0) pricedCount++;
  }

  // Prune dead boards TTL (14 days)
  const nextDead = {};
  for (const [k, ts] of Object.entries(mergedDead)) {
    if (Number.isFinite(ts) && now - ts <= DEAD_TTL_MS) nextDead[k] = ts;
  }

  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(finalJobs), "utf8"), { level: 6 });
  const updatedAt = new Date(now).toISOString();
  const statusObj = {
    rawScanned,
    pureSweCount: finalJobs.length,
    companiesCount: companies.size,
    remoteCount,
    fresh72hCount,
    pricedCount,
    gzipBytes: gz.length,
    sourceBreakdown,
    boardsCrawled,
    deadBoardsCached: Object.keys(nextDead).length,
    ...(workdaySupplementUpdatedAt ? { workdaySupplementUpdatedAt } : {}),
    updatedAt
  };

  fs.writeFileSync(SEEN_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(nextSeen), "utf8"), { level: 6 }));
  fs.writeFileSync(DEAD_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(nextDead), "utf8"), { level: 6 }));
  fs.writeFileSync(DISCOVERED_PATH, JSON.stringify(nextDisc, null, 2) + "\n");
  fs.writeFileSync(path.join(DOCS_DIR, "mega-index.json.gz"), gz);
  fs.writeFileSync(path.join(DOCS_DIR, "status.json"), JSON.stringify(statusObj, null, 2) + "\n");
  fs.writeFileSync(
    path.join(DOCS_DIR, "index.html"),
    `<!doctype html><title>Opportunity Radar Cloud SWE Index</title><pre>${finalJobs.length} pure US/Remote SWE IC jobs across ${companies.size} companies (${remoteCount} remote, ${fresh72hCount} <=72h, ${pricedCount} priced, ${(gz.length / 1048576).toFixed(2)} MB gz, from ${rawScanned} raw postings) at ${updatedAt}</pre>\n`
  );
  console.log("Published status.json:", statusObj);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === "discover") return runDiscover(args.out);
  if (args.mode === "shard") return runShard({ manifestPath: args.manifest, shard: args.shard, shards: args.shards, outDir: args.outDir });
  if (args.mode === "merge") return runMerge(args.inDir);
  // Local single-process fallback
  await runDiscover("manifest.json");
  await runShard({ manifestPath: "manifest.json", shard: 0, shards: 1, outDir: "shards" });
  await runMerge("shards");
}

main().catch((e) => { console.error(e); process.exit(1); });
