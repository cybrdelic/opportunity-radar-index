import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DOCS_DIR = path.resolve("docs");
const SEEN_PATH = path.join(DOCS_DIR, "seen-index.json.gz");
const DISCOVERED_PATH = path.join(DOCS_DIR, "discovered-boards.json");
const DAY_MS = 86400000;
const SEEN_TTL_MS = 90 * DAY_MS;
const DEAD_TTL_MS = 7 * DAY_MS;

fs.mkdirSync(DOCS_DIR, { recursive: true });

const RX_SWE_ABBR = /(?<![a-z])(?:swe|sre)(?![a-z])/i;
const FOREIGN_LOC_RX = /\b(india|bangalore|bengaluru|hyderabad|gurgaon|gurugram|pune|mumbai|delhi|israel|tel aviv|yokneam|uk|united kingdom|london|dublin|ireland|germany|berlin|munich|france|paris|spain|madrid|barcelona|netherlands|amsterdam|poland|warsaw|krakow|canada|toronto|vancouver|montreal|australia|sydney|melbourne|singapore|japan|tokyo|korea|seoul|brazil|mexico|argentina|colombia|emea|apac|latam|europe|switzerland|zurich|sweden|stockholm|czech|prague|romania|bucharest|taiwan|china|shanghai|beijing|sdn bhd|malaysia|philippines|manila|vietnam|indonesia|jakarta|ukraine|portugal|lisbon|italy|milan|rome|austria|vienna|belgium|brussels|norway|oslo|denmark|copenhagen|finland|helsinki|hungary|budapest|greece|athens|turkey|istanbul|egypt|cairo|nigeria|lagos|south africa|cape town|kenya|nairobi|chile|peru)\b/i;
const US_LOC_RX = /(?<![a-z])(us|u\.s\.|usa|u\.s\.a\.|united states|us-only|us only|north america|san francisco|new york|nyc|austin|seattle|boston|chicago|los angeles|denver|atlanta|miami|palo alto|mountain view|menlo park|sunnyvale|san jose|redmond|bellevue|san diego|portland|dallas|houston|washington|dc|philadelphia|raleigh|durham|salt lake|boulder|phoenix|minneapolis|detroit|pittsburgh|remote\s*-\s*global|anywhere|worldwide)(?![a-z])|,\s*(ca|ny|tx|wa|ma|co|il|va|nc|ga|fl|pa|nj|oh|az|ut|or|mi|mn|md|tn|mo|in|wi|ct)\b/i;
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

const SOFT_BAD_TITLES = [
  "reliability engineer", "growth ", "operations", "content "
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

function isForeignOnly(job) {
  const checkCur = `${job.payText || ""} ${job.title || ""}`;
  if (NON_USD_RX.test(checkCur) && !/\bUSD\b|\bUS\$/i.test(checkCur)) return true;
  const locText = `${job.meta || ""} ${job.title || ""} ${job.company || ""}`.toLowerCase();
  return FOREIGN_LOC_RX.test(locText) && !US_LOC_RX.test(locText);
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
  "okx","onemedical","agoda","coreweave","binance","natera","machindustries","graphcore","bybit","tenstorrent",
  "thetradedesk","justworks","zoominfo","redwoodmaterials","jfrog","smartsheet","pubmatic","impact","tanium","pingidentity",
  "peak","zocdoc","neo4j","globalizationpartners","bloomreach","geotab","cloverhealth","kodiak","moloco","epirus",
  "blackduck","applovin","wing","blacksky","taboola","chargepoint","beyondtrust","yext","6sense","vonage",
  "attentive","vtex","commercetools","sumologic","salesloft","otter","spire","liftoff","betterment","mirakl",
  "yugabyte","heygen","assemblyai","healthverity","galileo","dialpad",
  // Canonical Wave 3 (40 new Greenhouse boards from assets/boards.json)
  "github","shopify","uber","snap","kraken","loom","framer","hightouch","census","statsig",
  "eppo","mux","daily","upstash","qdrant","chroma","arize","prefect","dagster","motherduck",
  "springhealth","headway","alma","1password","duckduckgo","oyster","remote","chronosphere",
  "browserbase","firecrawl","exa","tavily","depot","prisma","convex","fly","railway","turso","zed","deno"
])];

const ASHBY_SLUGS = [...new Set([
  "openai","linear","ramp","notion","retool","elevenlabs","perplexity","modal","posthog","supabase",
  "deel","vanta","anysphere","cursor","cohere","cognition","harvey","glean","character","runway",
  "watershed","ironclad","zip","clay","ashby","hex","baseten","langchain","pinecone","weaviate",
  "replicate","together","wandb","crusoe","quora","stytch","neon","sierra","fireworks",
  "lambda","writer","midjourney","resend","plaid","replit","clerk","raycast",
  "snowflake","clickhouse","kong","decagon","temporal","lovable","suno","rho","sentry","deepgram",
  "render","parloa","dust","incident","coder","livekit","workos","drata","column","socket",
  "synthesia","cartesia","kombo","warp","gamma","merge","pika","semgrep","e2b","krea",
  "bland","paddle","method","secureframe","fin","sydecar",
  // Canonical Wave 3 (6 new Ashby boards from assets/boards.json)
  "llamaindex","braintrust","langfuse","daytona","gitpod","hebbia"
])];

const LEVER_SLUGS = [...new Set([
  "palantir","spotify","zoox","ro","wealthfront","outreach","gopuff","lyrahealth",
  "netlify","whoop","mistral","shieldai","appliedintuition","relativity","joby","hinge","color"
])];

const SMARTRECRUITERS_TENANTS = [
  ["BoschGroup", "Bosch"],
  ["ServiceNow", "ServiceNow"],
  ["Experian", "Experian"],
  ["WesternDigital", "Western Digital"],
  ["Devoteam", "Devoteam"],
  ["Ubisoft2", "Ubisoft"]
];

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
  return String(slug || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function cleanStr(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

function decodeHtml(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtml(s) {
  return decodeHtml(String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block, tag) {
  const m = String(block || "").match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
}

function urlHash(url) {
  return crypto.createHash("sha1").update(String(url || "")).digest("hex").slice(0, 16);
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

function parseRealDate(val) {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) && ms > 1577836800000 ? ms : 0;
}

async function fetchJson(url, opts = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { "User-Agent": "OpportunityRadarCloud/68.0", ...(opts.headers || {}) }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "OpportunityRadarCloud/68.0" }
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(t);
  }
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

function loadJsonSafe(p, fallback) {
  try {
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return fallback;
  }
}

function loadSeenIndex() {
  try {
    if (!fs.existsSync(SEEN_PATH)) return { exists: false, map: {} };
    const buf = zlib.gunzipSync(fs.readFileSync(SEEN_PATH));
    const parsed = JSON.parse(buf.toString("utf8"));
    return { exists: true, map: (parsed && typeof parsed === "object") ? parsed : {} };
  } catch {
    return { exists: false, map: {} };
  }
}

function harvestAts(text, maps, companyHint = "") {
  const s = String(text || "");
  if (!s) return;
  const co = cleanStr(companyHint || "");
  const isBlocked = (name) => Boolean(name && lowSignalReason(name, "Software Engineer"));
  const add = (map, rawSlug, maxLen = 800) => {
    const sl = String(rawSlug || "").toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!sl || sl.length < 2 || sl === "embed" || sl === "jobs" || sl === "api" || sl === "v1" || sl === "careers" || sl === "www") return;
    if (isBlocked(sl) || isBlocked(co)) return;
    if (!map.has(sl) && map.size < maxLen) map.set(sl, co || niceName(sl));
  };
  let m;
  const rxGh = /(?:job-)?boards\.greenhouse\.io\/([a-z0-9_-]+)/gi;
  while ((m = rxGh.exec(s)) !== null) {
    if (!s.slice(Math.max(0, m.index - 8), m.index).includes(".eu.")) add(maps.gh, m[1], 650);
  }
  const rxAsh = /jobs\.ashbyhq\.com\/([a-z0-9._-]+)/gi;
  while ((m = rxAsh.exec(s)) !== null) add(maps.ash, m[1], 260);
  const rxLev = /jobs\.lever\.co\/([a-z0-9_-]+)/gi;
  while ((m = rxLev.exec(s)) !== null) add(maps.lev, m[1], 140);
  const rxWrk = /apply\.workable\.com\/([a-z0-9_-]+)/gi;
  while ((m = rxWrk.exec(s)) !== null) add(maps.wrk, m[1], 80);
  const rxSr = /jobs\.smartrecruiters\.com\/([A-Za-z0-9_-]+)/gi;
  while ((m = rxSr.exec(s)) !== null) {
    const sl = m[1];
    if (sl && sl.length >= 2 && !maps.sr.has(sl.toLowerCase()) && maps.sr.size < 12) {
      maps.sr.set(sl.toLowerCase(), [sl, co || niceName(sl)]);
    }
  }
}

function slugifyCandidate(name) {
  return String(name || "").toLowerCase()
    .replace(/\b(inc|llc|corp|corporation|ltd|labs|technologies|technology|ai|io|hq|co)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

async function main() {
  const now = Date.now();
  const seenState = loadSeenIndex();
  const discovered = loadJsonSafe(DISCOVERED_PATH, { greenhouse: {}, ashby: {}, lever: {}, workable: {}, smartRecruiters: {}, deadProbes: {} });
  const deadProbes = (discovered.deadProbes && typeof discovered.deadProbes === "object") ? discovered.deadProbes : {};
  for (const [k, ts] of Object.entries(deadProbes)) {
    if (!Number.isFinite(ts) || now - ts > DEAD_TTL_MS) delete deadProbes[k];
  }

  const ghMap = new Map(GREENHOUSE_SLUGS.map((s) => [s.toLowerCase(), niceName(s)]));
  const ashMap = new Map(ASHBY_SLUGS.map((s) => [s.toLowerCase(), niceName(s)]));
  const levMap = new Map(LEVER_SLUGS.map((s) => [s.toLowerCase(), niceName(s)]));
  const wrkMap = new Map();
  const srMap = new Map(SMARTRECRUITERS_TENANTS.map(([sl, co]) => [sl.toLowerCase(), [sl, co]]));

  for (const [sl, co] of Object.entries(discovered.greenhouse || {})) if (!ghMap.has(sl) && !lowSignalReason(co || sl, "Software Engineer")) ghMap.set(sl, co || niceName(sl));
  for (const [sl, co] of Object.entries(discovered.ashby || {})) if (!ashMap.has(sl) && !lowSignalReason(co || sl, "Software Engineer")) ashMap.set(sl, co || niceName(sl));
  for (const [sl, co] of Object.entries(discovered.lever || {})) if (!levMap.has(sl) && !lowSignalReason(co || sl, "Software Engineer")) levMap.set(sl, co || niceName(sl));
  for (const [sl, co] of Object.entries(discovered.workable || {})) if (!wrkMap.has(sl) && !lowSignalReason(co || sl, "Software Engineer")) wrkMap.set(sl, co || niceName(sl));
  for (const [k, pair] of Object.entries(discovered.smartRecruiters || {})) if (!srMap.has(k) && Array.isArray(pair) && pair[0]) srMap.set(k, pair);

  const maps = { gh: ghMap, ash: ashMap, lev: levMap, wrk: wrkMap, sr: srMap };
  const verifiedNew = { greenhouse: {}, ashby: {}, lever: {}, workable: {}, smartRecruiters: {} };

  const out = [];
  const seenUrl = new Set();
  const companySet = new Set();
  let rawCount = 0;
  let remoteCount = 0;
  let fresh72hCount = 0;

  const pushJob = (j) => {
    rawCount++;
    if (!j || !j.title || !j.url || seenUrl.has(j.url)) return;
    if (!isPureSweTitle(j.title)) return;
    if (lowSignalReason(j.company || j.source, j.title)) return;
    if (isForeignOnly(j)) return;
    seenUrl.add(j.url);
    const key = urlHash(j.url);
    const prevFirst = seenState.map[key];
    if (prevFirst) {
      j.firstSeenAt = prevFirst;
    } else if (!seenState.exists) {
      // Bootstrap: never mark old jobs as "just posted" on first run
      j.firstSeenAt = j.postedAt > 0 ? j.postedAt : (now - 14 * DAY_MS);
    } else {
      j.firstSeenAt = now;
    }
    const isRem = Boolean(j.isRemote || /\b(remote|wfh|work from home|anywhere)\b/i.test(`${j.meta || ""} ${j.title || ""}`));
    if (isRem) remoteCount++;
    if (j.postedAt > 0 && now - j.postedAt <= 72 * 3600000) fresh72hCount++;
    companySet.add(String(j.company || j.source || "").toLowerCase());
    out.push(j);
  };

  // 0. Snowball ATS Discovery: SimplifyJobs + YC Hiring + Open-Market Aggregators + HN Who's Hiring
  for (const srcUrl of [
    "https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json",
    "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json"
  ]) {
    const arr = await fetchJson(srcUrl, {}, 15000);
    if (Array.isArray(arr)) {
      for (const x of arr) {
        if (!x || !x.url) continue;
        harvestAts(String(x.url), maps, x.company_name || "");
      }
    }
  }

  const ycCandidates = [];
  const ycData = await fetchJson("https://yc-oss.github.io/api/companies/hiring.json", {}, 15000);
  if (Array.isArray(ycData)) {
    for (const x of ycData) {
      if (!x || !x.name) continue;
      harvestAts(`${x.website || ""} ${x.url || ""}`, maps, x.name);
      const sl = slugifyCandidate(x.name);
      if (sl.length >= 3 && !ghMap.has(sl) && !ashMap.has(sl) && !levMap.has(sl)
          && !lowSignalReason(x.name, "Software Engineer") && !deadProbes[sl]) {
        ycCandidates.push([sl, cleanStr(x.name)]);
      }
    }
  }

  // Gentle YC slug probe (up to 90 unprobed hiring YC startups per run -> snowballs into discovered-boards.json)
  const dedupYc = [];
  const seenYcSl = new Set();
  for (const [sl, name] of ycCandidates) {
    if (seenYcSl.has(sl)) continue;
    seenYcSl.add(sl);
    dedupYc.push([sl, name]);
    if (dedupYc.length >= 90) break;
  }
  await runPool(dedupYc, 12, async ([sl, coName]) => {
    let hit = false;
    if (ghMap.size < 650) {
      const gh = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${sl}/jobs?content=false`, {}, 4000);
      if (Array.isArray(gh?.jobs) && gh.jobs.length > 0) {
        ghMap.set(sl, coName);
        verifiedNew.greenhouse[sl] = coName;
        hit = true;
      }
    }
    if (!hit && ashMap.size < 260) {
      const ash = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${sl}`, {}, 4000);
      if (Array.isArray(ash?.jobs) && ash.jobs.length > 0) {
        ashMap.set(sl, coName);
        verifiedNew.ashby[sl] = coName;
        hit = true;
      }
    }
    if (!hit && levMap.size < 140) {
      const lev = await fetchJson(`https://api.lever.co/v0/postings/${sl}?mode=json`, {}, 4000);
      if (Array.isArray(lev) && lev.length > 0) {
        levMap.set(sl, coName);
        verifiedNew.lever[sl] = coName;
        hit = true;
      }
    }
    if (!hit) deadProbes[sl] = now;
  });

  // Ingest open-market aggregators first so harvested ATS URLs join the board crawl in the same run
  await runPool(Array.from({ length: 80 }, (_, i) => i * 20), 8, async (off) => {
    const data = await fetchJson(`https://himalayas.app/jobs/api?limit=20&offset=${off}`);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !(j.applicationLink || j.guid)) continue;
      const appUrl = j.applicationLink || j.guid;
      const descRaw = j.description || j.excerpt || "";
      harvestAts(`${appUrl} ${descRaw}`, maps, j.companyName || "");
      const hasPay = j.minSalary >= 50000 && (j.maxSalary || j.minSalary) >= j.minSalary;
      const pay = hasPay ? `$${Math.round(j.minSalary / 1000)}k - $${Math.round((j.maxSalary || j.minSalary) / 1000)}k` : "";
      pushJob({
        source: "Himalayas", company: cleanStr(j.companyName || "Remote Co"), title: cleanStr(j.title),
        url: appUrl,
        meta: "Remote | " + (Array.isArray(j.locationRestrictions) && j.locationRestrictions.length ? j.locationRestrictions.join(", ") : "United States"),
        payText: pay, isRemote: true,
        payAmount: hasPay ? Math.round((j.minSalary + (j.maxSalary || j.minSalary)) / 2) : 0,
        description: stripHtml(j.excerpt || descRaw).slice(0, 550),
        postedAt: j.pubDate > 1e11 ? j.pubDate : (j.pubDate ? j.pubDate * 1000 : now)
      });
    }
  });

  const remData = await fetchJson("https://remotive.com/api/remote-jobs?category=software-dev&limit=200");
  for (const j of (remData?.jobs || [])) {
    if (!j.title || !j.url) continue;
    harvestAts(`${j.url} ${j.description || ""}`, maps, j.company_name || "");
    pushJob({
      source: "Remotive", company: cleanStr(j.company_name || "Remote Co"), title: cleanStr(j.title),
      url: j.url, meta: cleanStr((j.candidate_required_location || "Remote") + " | Remote"),
      payText: cleanStr(j.salary || ""), isRemote: true,
      description: stripHtml(j.description || "").slice(0, 550),
      postedAt: parseRealDate(j.publication_date) || now
    });
  }

  for (const feedUrl of [
    "https://weworkremotely.com/categories/remote-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-devops-sysadmin-jobs.rss"
  ]) {
    const xml = await fetchText(feedUrl, 10000);
    if (!xml) continue;
    const items = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
    for (const block of items.slice(0, 100)) {
      const rawTitle = decodeHtml(extractXmlTag(block, "title"));
      const link = decodeHtml(extractXmlTag(block, "link")).trim();
      if (!rawTitle || !link) continue;
      let co = "Remote Co";
      let title = cleanStr(rawTitle);
      const colon = title.indexOf(":");
      if (colon > 1 && colon < 48) { co = cleanStr(title.slice(0, colon)); title = cleanStr(title.slice(colon + 1)); }
      const descRaw = extractXmlTag(block, "description");
      harvestAts(`${link} ${descRaw}`, maps, co);
      const region = cleanStr(extractXmlTag(block, "region"));
      pushJob({
        source: "WeWorkRemotely", company: co, title, url: link,
        meta: region ? `${region} | Remote` : "Remote", isRemote: true,
        description: stripHtml(descRaw).slice(0, 550),
        postedAt: parseRealDate(extractXmlTag(block, "pubDate")) || now
      });
    }
  }

  const wnArr = await fetchJson("https://www.workingnomads.com/api/exposed_jobs/");
  if (Array.isArray(wnArr)) {
    for (const j of wnArr.slice(0, 250)) {
      if (!j?.title || !j?.url) continue;
      harvestAts(`${j.url} ${j.description || ""}`, maps, j.company_name || "");
      const loc = cleanStr(j.location || "Remote");
      pushJob({
        source: "Working Nomads", company: cleanStr(j.company_name || "Remote Co"), title: cleanStr(j.title),
        url: j.url, meta: loc ? `${loc} | Remote` : "Remote", isRemote: true,
        description: stripHtml(j.description || "").slice(0, 550),
        postedAt: parseRealDate(j.pub_date) || now
      });
    }
  }

  await runPool(Array.from({ length: 12 }, (_, i) => i + 1), 4, async (pg) => {
    const data = await fetchJson(`https://www.themuse.com/api/public/jobs?category=Software%20Engineering&page=${pg}`);
    for (const j of (data?.results || [])) {
      const title = cleanStr(j?.name || "");
      const url = j?.refs?.landing_page || "";
      if (!title || !url) continue;
      const co = cleanStr(j?.company?.name || "Tech Co");
      harvestAts(`${url} ${j?.contents || ""}`, maps, co);
      const locs = (j?.locations || []).map((x) => cleanStr(x?.name || "")).filter(Boolean);
      const isRem = locs.some((x) => /remote|flexible/i.test(x));
      pushJob({
        source: "The Muse", company: co, title, url,
        meta: locs.length ? locs.join(", ") : (isRem ? "Remote" : "United States"),
        isRemote: isRem,
        description: stripHtml(j?.contents || "").slice(0, 550),
        postedAt: parseRealDate(j?.publication_date) || now
      });
    }
  });

  await runPool([1, 2, 3, 4, 5, 6], 3, async (pg) => {
    const data = await fetchJson(`https://www.arbeitnow.com/api/job-board-api?page=${pg}`);
    for (const j of (data?.data || [])) {
      if (!j?.title || !j?.url) continue;
      harvestAts(`${j.url} ${j.description || ""}`, maps, j.company_name || "");
      pushJob({
        source: "Arbeitnow", company: cleanStr(j.company_name || "Tech Co"), title: cleanStr(j.title),
        url: j.url, meta: cleanStr(j.location || (j.remote ? "Remote" : "")),
        isRemote: Boolean(j.remote),
        description: stripHtml(j.description || "").slice(0, 550),
        postedAt: j.created_at ? j.created_at * 1000 : now
      });
    }
  });

  const rok = await fetchJson("https://remoteok.com/api");
  if (Array.isArray(rok)) {
    for (const j of rok.slice(1)) {
      if (!j?.position || !j?.url) continue;
      harvestAts(`${j.url} ${j.description || ""}`, maps, j.company || "");
      pushJob({
        source: "RemoteOK", company: cleanStr(j.company || "Remote Co"), title: cleanStr(j.position), url: j.url,
        meta: cleanStr((j.location || "Remote") + " | Remote"), isRemote: true,
        payText: j.salary_min >= 50000 ? `$${Math.round(j.salary_min / 1000)}k - $${Math.round((j.salary_max || j.salary_min) / 1000)}k` : "",
        payAmount: j.salary_min >= 50000 ? Math.round((j.salary_min + (j.salary_max || j.salary_min)) / 2) : 0,
        description: stripHtml(j.description || "").slice(0, 550),
        postedAt: j.epoch ? j.epoch * 1000 : now
      });
    }
  }

  const jobicy = await fetchJson("https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering");
  for (const j of (jobicy?.jobs || [])) {
    if (!j.jobTitle || !j.url) continue;
    harvestAts(`${j.url} ${j.jobDescription || ""}`, maps, j.companyName || "");
    pushJob({
      source: "Jobicy", company: cleanStr(j.companyName || "Remote Co"), title: cleanStr(j.jobTitle), url: j.url,
      meta: cleanStr((j.jobGeo || "Remote") + " | Remote"), isRemote: true,
      payAmount: j.annualSalaryMin >= 50000 ? Math.round((j.annualSalaryMin + (j.annualSalaryMax || j.annualSalaryMin)) / 2) : 0,
      description: stripHtml(j.jobExcerpt || "").slice(0, 550),
      postedAt: parseRealDate(j.pubDate) || now
    });
  }

  // HN Who's Hiring (latest thread) — harvests ATS URLs + pushes US/Remote SWE roles
  const hnSearch = await fetchJson("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=8");
  const hnThread = (hnSearch?.hits || []).find((h) => /who is hiring/i.test(h?.title || ""));
  if (hnThread?.objectID) {
    const hnItem = await fetchJson(`https://hn.algolia.com/api/v1/items/${hnThread.objectID}`, {}, 12000);
    for (const c of (hnItem?.children || []).slice(0, 220)) {
      const txtHtml = c?.text || "";
      if (!txtHtml || !c?.id) continue;
      const plain = stripHtml(txtHtml);
      const firstLine = plain.split(/\n/)[0] || plain.slice(0, 160);
      const parts = firstLine.split("|").map((p) => cleanStr(p));
      const co = (parts[0] || "HN Startup").slice(0, 60);
      harvestAts(txtHtml, maps, co);
      const urlMatch = txtHtml.match(/href="(https?:\/\/[^"]+)"/i);
      const url = urlMatch ? decodeHtml(urlMatch[1]) : `https://news.ycombinator.com/item?id=${c.id}`;
      const roleHint = parts[1] || firstLine;
      const locHint = parts.slice(1).join(" | ").slice(0, 120);
      if (parts.length >= 2 && isPureSweTitle(roleHint) && (/\b(remote|us|usa|united states|san francisco|new york|nyc|seattle|austin|boston)\b/i.test(plain))) {
        pushJob({
          source: "HN Who's Hiring", company: co, title: roleHint.slice(0, 110), url,
          meta: locHint || "Remote / US", isRemote: /\bremote\b/i.test(locHint || plain.slice(0, 240)),
          description: plain.slice(0, 550),
          postedAt: parseRealDate(c.created_at) || now
        });
      }
    }
  }

  // 1. Greenhouse (capped at 650 boards)
  const ghEntries = [...ghMap.entries()].slice(0, 650);
  await runPool(ghEntries, 20, async ([slug, co]) => {
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {}, 10000);
    if (!Array.isArray(data?.jobs)) return;
    if (data.jobs.length > 0 && !GREENHOUSE_SLUGS.includes(slug)) verifiedNew.greenhouse[slug] = co;
    for (const j of data.jobs) {
      if (!j.title || !j.absolute_url) continue;
      pushJob({
        source: co, company: co, title: cleanStr(j.title), url: j.absolute_url,
        meta: cleanStr(j.location?.name || "United States"),
        description: stripHtml(j.content).slice(0, 600),
        postedAt: parseRealDate(j.first_published || j.updated_at)
      });
    }
  });

  // 2. Ashby (capped at 260 boards, zero Mercor)
  const ashEntries = [...ashMap.entries()].slice(0, 260);
  await runPool(ashEntries, 16, async ([slug, co]) => {
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`, {}, 9000);
    if (!Array.isArray(data?.jobs)) return;
    if (data.jobs.length > 0 && !ASHBY_SLUGS.includes(slug)) verifiedNew.ashby[slug] = co;
    for (const j of data.jobs) {
      if (!j.title || !j.jobUrl) continue;
      pushJob({
        source: co, company: co, title: cleanStr(j.title), url: j.jobUrl,
        meta: cleanStr((j.location || "United States") + (j.isRemote ? " | Remote" : "")),
        isRemote: Boolean(j.isRemote),
        payText: j.compensation?.compensationTierSummary || "",
        description: stripHtml(j.descriptionPlain || j.descriptionHtml || "").slice(0, 600),
        postedAt: parseRealDate(j.publishedAt)
      });
    }
  });

  // 3. Lever (capped at 140 boards)
  const levEntries = [...levMap.entries()].slice(0, 140);
  await runPool(levEntries, 14, async ([slug, co]) => {
    const arr = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`, {}, 9000);
    if (!Array.isArray(arr)) return;
    if (arr.length > 0 && !LEVER_SLUGS.includes(slug)) verifiedNew.lever[slug] = co;
    for (const j of arr) {
      if (!j.text || !j.hostedUrl) continue;
      const loc = cleanStr(j.categories?.location || "United States");
      const wt = String(j.workplaceType || "").toLowerCase();
      pushJob({
        source: co, company: co, title: cleanStr(j.text), url: j.hostedUrl,
        meta: loc + (wt.includes("remote") ? " | Remote" : ""),
        isRemote: wt.includes("remote"),
        description: stripHtml(j.descriptionPlain || j.description || "").slice(0, 600),
        postedAt: j.createdAt > 1577836800000 ? j.createdAt : 0
      });
    }
  });

  // 4. Workable (capped at 80 discovered boards)
  const wrkEntries = [...wrkMap.entries()].slice(0, 80);
  await runPool(wrkEntries, 10, async ([slug, co]) => {
    const data = await fetchJson(`https://apply.workable.com/api/v1/widget/accounts/${slug}`, {}, 8000);
    if (!Array.isArray(data?.jobs)) return;
    if (data.jobs.length > 0) verifiedNew.workable[slug] = co;
    for (const j of data.jobs) {
      if (!j.title || !j.url) continue;
      const locParts = [j.city, j.state, j.country].filter(Boolean);
      const loc = locParts.join(", ") || (j.telecommuting ? "Remote" : "United States");
      pushJob({
        source: co, company: co, title: cleanStr(j.title), url: j.url,
        meta: loc + (j.telecommuting && !/remote/i.test(loc) ? " | Remote" : ""),
        isRemote: Boolean(j.telecommuting),
        description: `${co} — ${cleanStr(j.title)} (${loc}).`,
        postedAt: parseRealDate(j.published_on) || 0
      });
    }
  });

  // 5. Microsoft Careers API
  await runPool([1, 2, 3, 4, 5, 6], 3, async (pg) => {
    const data = await fetchJson(
      `https://gcsservices.careers.microsoft.com/search/api/v1/search?l=en_us&pg=${pg}&pgSz=40&o=Recent&flt=true&q=software%20engineer&lc=United%20States`,
      {}, 10000
    );
    for (const j of (data?.operationResult?.result?.jobs || [])) {
      if (!j.title || !j.jobId) continue;
      const props = j.properties || {};
      const locs = Array.isArray(props.locations) ? props.locations.filter(Boolean).join(", ") : "United States";
      pushJob({
        source: "Microsoft", company: "Microsoft", title: cleanStr(j.title),
        url: `https://jobs.careers.microsoft.com/global/en/job/${j.jobId}`,
        meta: cleanStr(locs || "United States"),
        description: stripHtml(props.description || `${cleanStr(j.title)} (${locs})`).slice(0, 600),
        postedAt: parseRealDate(j.postingDate)
      });
    }
  });

  // 6. Amazon multi-category (capped tighter to reduce skew toward onsite giants)
  for (const cat of ["software-development", "systems-quality-security-engineering", "machine-learning-science"]) {
    await runPool(Array.from({ length: 12 }, (_, i) => i * 100), 6, async (off) => {
      const data = await fetchJson(`https://www.amazon.jobs/en/search.json?normalized_country_code[]=USA&category[]=${cat}&offset=${off}&result_limit=100`);
      for (const j of (data?.jobs || [])) {
        if (!j.title || !j.job_path) continue;
        pushJob({
          source: "Amazon", company: "Amazon", title: cleanStr(j.title),
          url: "https://www.amazon.jobs" + j.job_path,
          meta: cleanStr(j.normalized_location || "United States"),
          description: stripHtml((j.description || "") + " " + (j.basic_qualifications || "")).slice(0, 600),
          postedAt: parseRealDate(j.posted_date)
        });
      }
    });
  }

  // 7. Netflix Eightfold
  for (let start = 0; start < 360; start += 40) {
    const data = await fetchJson(`https://explore.jobs.netflix.net/api/apply/v2/jobs?domain=netflix.com&query=software+engineer&location=United+States&start=${start}&num=40&sort_by=new`);
    const arr = data?.positions || [];
    if (!arr.length) break;
    for (const j of arr) {
      if (!j.name || !j.canonicalPositionUrl) continue;
      pushJob({
        source: "Netflix", company: "Netflix", title: cleanStr(j.name), url: j.canonicalPositionUrl,
        meta: cleanStr(j.location || "United States"),
        description: stripHtml(j.job_description || "").slice(0, 600),
        postedAt: j.t_create ? j.t_create * 1000 : 0
      });
    }
    if (arr.length < 40) break;
  }

  // 8. Oracle Cloud HCM (Oracle & JPMorgan)
  for (const [co, baseApi, baseUrl] of [
    ["Oracle", "https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_45001,limit=50,keyword=", "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/"],
    ["JPMorgan Chase", "https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_1001,limit=50,keyword=", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/"]
  ]) {
    for (const kw of ["%22Software%20Engineer%22", "%22Developer%22"]) {
      await runPool(Array.from({ length: 20 }, (_, i) => i * 50), 6, async (off) => {
        const data = await fetchJson(`${baseApi}${kw},offset=${off}`);
        for (const j of (data?.items?.[0]?.requisitionList || [])) {
          if (!j.Title || !j.Id) continue;
          pushJob({
            source: co, company: co, title: cleanStr(j.Title), url: baseUrl + j.Id,
            meta: cleanStr(j.PrimaryLocation || "United States"),
            description: stripHtml(j.ShortDescriptionStr || `${co} — ${j.Title}`).slice(0, 550),
            postedAt: parseRealDate(j.PostedDate)
          });
        }
      });
    }
  }

  // 9. Fortune 500 Workday CXS tenants
  await runPool(WORKDAY_F500, 14, async ([co, api, base]) => {
    for (const q of ["Software Engineer", "Developer", "Cloud Engineer"]) {
      const maxOff = q === "Software Engineer" ? 400 : 180;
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
            source: co, company: co, title: cleanStr(j.title), url: base + j.externalPath,
            meta: cleanStr(j.locationsText || "United States"),
            description: `${co} — ${cleanStr(j.title)} (${cleanStr(j.locationsText || "United States")}).`,
            postedAt: parseWorkdayPostedOn(j.postedOn)
          });
        }
        if (arr.length < 20) break;
      }
    }
  });

  // 10. SmartRecruiters (capped at 12 tenants)
  for (const [slug, co] of [...srMap.values()].slice(0, 12)) {
    for (let off = 0; off < 400; off += 100) {
      const data = await fetchJson(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?q=software&limit=100&offset=${off}`);
      const arr = data?.content || [];
      if (!arr.length) break;
      if (!SMARTRECRUITERS_TENANTS.some(([s]) => s.toLowerCase() === slug.toLowerCase())) {
        verifiedNew.smartRecruiters[slug.toLowerCase()] = [slug, co];
      }
      for (const j of arr) {
        if (!j.name || !j.id) continue;
        const loc = [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(", ");
        pushJob({
          source: co, company: co, title: cleanStr(j.name),
          url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
          meta: (loc || "United States") + (j.location?.remote ? " | Remote" : ""),
          isRemote: Boolean(j.location?.remote),
          description: `${co} — ${cleanStr(j.name)} (${loc}).`,
          postedAt: parseRealDate(j.releasedDate)
        });
      }
      if (arr.length < 100) break;
    }
  }

  console.log(`Scanned ${rawCount} raw postings -> ${out.length} pure SWE IC jobs across ${companySet.size} companies (${remoteCount} remote, ${fresh72hCount} <=72h).`);
  if (out.length < 1000) {
    throw new Error(`Crawl degraded unexpectedly: only ${out.length} jobs collected — preserving existing docs/mega-index.json.gz`);
  }

  // Persist pruned 90-day seen-index.json.gz for accurate firstSeenAt
  const nextSeen = {};
  for (const [k, ts] of Object.entries(seenState.map)) {
    if (Number.isFinite(ts) && now - ts <= SEEN_TTL_MS) nextSeen[k] = ts;
  }
  for (const j of out) {
    nextSeen[urlHash(j.url)] = j.firstSeenAt;
  }
  fs.writeFileSync(SEEN_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(nextSeen), "utf8"), { level: 6 }));

  // Persist snowball-discovered verified boards
  const nextDisc = {
    greenhouse: { ...(discovered.greenhouse || {}), ...verifiedNew.greenhouse },
    ashby: { ...(discovered.ashby || {}), ...verifiedNew.ashby },
    lever: { ...(discovered.lever || {}), ...verifiedNew.lever },
    workable: { ...(discovered.workable || {}), ...verifiedNew.workable },
    smartRecruiters: { ...(discovered.smartRecruiters || {}), ...verifiedNew.smartRecruiters },
    deadProbes
  };
  fs.writeFileSync(DISCOVERED_PATH, JSON.stringify(nextDisc, null, 2) + "\n");

  const raw = Buffer.from(JSON.stringify(out), "utf8");
  const gz = zlib.gzipSync(raw, { level: 6 });
  const boardsDiscovered = {
    greenhouse: ghEntries.length,
    ashby: ashEntries.length,
    lever: levEntries.length,
    workable: wrkEntries.length,
    workday: WORKDAY_F500.length,
    smartRecruiters: Math.min(12, srMap.size)
  };
  const updatedAt = new Date(now).toISOString();
  fs.writeFileSync(path.join(DOCS_DIR, "mega-index.json.gz"), gz);
  fs.writeFileSync(path.join(DOCS_DIR, "status.json"), JSON.stringify({
    rawScanned: rawCount,
    pureSweCount: out.length,
    companiesCount: companySet.size,
    remoteCount,
    fresh72hCount,
    gzipBytes: gz.length,
    boardsDiscovered,
    updatedAt
  }, null, 2) + "\n");
  fs.writeFileSync(
    path.join(DOCS_DIR, "index.html"),
    `<!doctype html><title>Opportunity Radar Cloud SWE Index</title><pre>${out.length} pure SWE IC jobs across ${companySet.size} companies (${remoteCount} remote, ${fresh72hCount} <=72h, from ${rawCount} raw postings) at ${updatedAt}</pre>\n`
  );
}

main().catch((e) => { console.error(e); process.exit(1); });
