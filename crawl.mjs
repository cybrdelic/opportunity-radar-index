import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DOCS_DIR = path.resolve("docs");
fs.mkdirSync(DOCS_DIR, { recursive: true });

const GREENHOUSE_BOARDS = [
  ["stripe", "Stripe"], ["anthropic", "Anthropic"], ["figma", "Figma"], ["discord", "Discord"],
  ["cloudflare", "Cloudflare"], ["databricks", "Databricks"], ["coinbase", "Coinbase"], ["scaleai", "Scale AI"],
  ["airbnb", "Airbnb"], ["brex", "Brex"], ["doordashusa", "DoorDash"], ["robinhood", "Robinhood"],
  ["xai", "xAI"], ["algolia", "Algolia"], ["descript", "Descript"], ["vercel", "Vercel"],
  ["instacart", "Instacart"], ["lyft", "Lyft"], ["pinterest", "Pinterest"], ["reddit", "Reddit"],
  ["roblox", "Roblox"], ["airtable", "Airtable"], ["dropbox", "Dropbox"], ["gitlab", "GitLab"],
  ["gusto", "Gusto"], ["chime", "Chime"], ["samsara", "Samsara"], ["datadog", "Datadog"],
  ["okta", "Okta"], ["mongodb", "MongoDB"], ["elastic", "Elastic"], ["cockroachlabs", "Cockroach Labs"],
  ["confluent", "Confluent"], ["hashicorp", "HashiCorp"], ["twilio", "Twilio"], ["asana", "Asana"],
  ["duolingo", "Duolingo"], ["affirm", "Affirm"], ["sofi", "SoFi"], ["block", "Block"],
  ["squarespace", "Squarespace"], ["intercom", "Intercom"], ["amplitude", "Amplitude"], ["crowdstrike", "CrowdStrike"],
  ["zscaler", "Zscaler"], ["rubrik", "Rubrik"], ["nuro", "Nuro"], ["andurilindustries", "Anduril"],
  ["waymo", "Waymo"], ["rivian", "Rivian"], ["toast", "Toast"], ["klaviyo", "Klaviyo"],
  ["hubspot", "HubSpot"], ["zendesk", "Zendesk"], ["docusign", "DocuSign"], ["box", "Box"],
  ["grammarly", "Grammarly"], ["canva", "Canva"], ["udemy", "Udemy"], ["coursera", "Coursera"],
  ["twitch", "Twitch"], ["niantic", "Niantic"], ["mixpanel", "Mixpanel"], ["mercury", "Mercury"],
  ["benchling", "Benchling"], ["lattice", "Lattice"], ["carta", "Carta"], ["checkr", "Checkr"],
  ["gong", "Gong"], ["braze", "Braze"], ["fivetran", "Fivetran"], ["dbtlabsinc", "dbt Labs"],
  ["temporaltechnologies", "Temporal"], ["planetscale", "PlanetScale"], ["launchdarkly", "LaunchDarkly"],
  ["pagerduty", "PagerDuty"], ["snyk", "Snyk"], ["wiz", "Wiz"], ["verkada", "Verkada"],
  ["flexport", "Flexport"], ["webflow", "Webflow"], ["rippling", "Rippling"], ["plaid", "Plaid"],
  ["sentry", "Sentry"], ["grafanalabs", "Grafana Labs"], ["postman", "Postman"], ["docker", "Docker"],
  ["circleci", "CircleCI"], ["sourcegraph", "Sourcegraph"], ["fastly", "Fastly"], ["newrelic", "New Relic"],
  ["redis", "Redis"], ["airbyte", "Airbyte"], ["honeycomb", "Honeycomb"], ["cribl", "Cribl"],
  ["tailscale", "Tailscale"], ["replit", "Replit"], ["anyscale", "Anyscale"], ["groq", "Groq"],
  ["cerebras", "Cerebras"], ["aurora", "Aurora"], ["rocketlab", "Rocket Lab"], ["planet", "Planet"],
  ["turo", "Turo"], ["marqeta", "Marqeta"], ["adyen", "Adyen"], ["chainalysis", "Chainalysis"],
  ["alchemy", "Alchemy"], ["consensys", "Consensys"], ["zillow", "Zillow"], ["redfin", "Redfin"],
  ["compass", "Compass"], ["calendly", "Calendly"], ["miro", "Miro"], ["clickup", "ClickUp"],
  ["zapier", "Zapier"], ["workato", "Workato"], ["drata", "Drata"], ["sentinelone", "SentinelOne"],
  ["outreach", "Outreach"], ["clari", "Clari"], ["highspot", "Highspot"], ["bungie", "Bungie"],
  ["riotgames", "Riot Games"], ["quizlet", "Quizlet"], ["carvana", "Carvana"], ["oscar", "Oscar Health"],
  ["scopely", "Scopely"], ["epicgames", "Epic Games"], ["ripple", "Ripple"], ["chainguard", "Chainguard"],
  ["abnormalsecurity", "Abnormal Security"], ["faire", "Faire"], ["bitgo", "BitGo"], ["monzo", "Monzo"],
  ["contentful", "Contentful"], ["singlestore", "SingleStore"], ["bitwarden", "Bitwarden"], ["peloton", "Peloton"],
  ["fireblocks", "Fireblocks"], ["starburst", "Starburst"], ["mavenclinic", "Maven Clinic"], ["upgrade", "Upgrade"],
  ["bandwidth", "Bandwidth"], ["cultureamp", "Culture Amp"], ["stockx", "StockX"], ["nextdoor", "Nextdoor"],
  ["greenhouse", "Greenhouse"], ["gemini", "Gemini"], ["customerio", "Customer.io"], ["komodohealth", "Komodo Health"],
  ["flatironhealth", "Flatiron Health"], ["pendo", "Pendo"], ["wise", "Wise"], ["tripadvisor", "Tripadvisor"],
  ["project44", "project44"], ["taskrabbit", "TaskRabbit"], ["buildkite", "Buildkite"], ["storyblok", "Storyblok"],
  ["doximity", "Doximity"], ["descope", "Descope"], ["imply", "Imply"], ["spacex", "SpaceX"],
  ["lucidmotors", "Lucid"], ["purestorage", "Pure Storage"], ["fanduel", "FanDuel"], ["mozilla", "Mozilla"],
  ["wayfair", "Wayfair"], ["etsy", "Etsy"], ["chewy", "Chewy"], ["opendoor", "Opendoor"],
  ["tempus", "Tempus"], ["gopuff", "Gopuff"], ["whatnot", "Whatnot"], ["poshmark", "Poshmark"],
  ["automattic", "Automattic"], ["nytimes", "NY Times"], ["soundcloud", "SoundCloud"], ["valve", "Valve"]
];

const ASHBY_BOARDS = [
  ["openai", "OpenAI"], ["linear", "Linear"], ["ramp", "Ramp"], ["notion", "Notion"],
  ["retool", "Retool"], ["elevenlabs", "ElevenLabs"], ["perplexity", "Perplexity"], ["modal", "Modal"],
  ["posthog", "PostHog"], ["supabase", "Supabase"], ["deel", "Deel"], ["vanta", "Vanta"],
  ["anysphere", "Cursor"], ["cursor", "Cursor"], ["cohere", "Cohere"], ["cognition", "Cognition"],
  ["harvey", "Harvey"], ["glean", "Glean"], ["character", "Character.AI"], ["runway", "Runway"],
  ["watershed", "Watershed"], ["ironclad", "Ironclad"], ["zip", "Zip"], ["clay", "Clay"],
  ["ashby", "Ashby"], ["hex", "Hex"], ["baseten", "Baseten"], ["langchain", "LangChain"],
  ["pinecone", "Pinecone"], ["weaviate", "Weaviate"], ["replicate", "Replicate"], ["together", "Together AI"],
  ["wandb", "Weights & Biases"], ["crusoe", "Crusoe"], ["quora", "Quora"], ["stytch", "Stytch"],
  ["mercor", "Mercor"], ["neon", "Neon"], ["sierra", "Sierra"], ["fireworks", "Fireworks AI"],
  ["lambda", "Lambda"], ["writer", "Writer"], ["midjourney", "Midjourney"], ["resend", "Resend"],
  ["plaid", "Plaid"], ["replit", "Replit"], ["clerk", "Clerk"], ["raycast", "Raycast"]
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

function stripHtml(s) {
  return String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function parseWorkdayPostedOn(s) {
  const now = Date.now();
  if (!s) return now - 86400000;
  const low = String(s).toLowerCase();
  if (low.includes("today")) return now;
  if (low.includes("yesterday")) return now - 86400000;
  const m = low.match(/(\d+)/);
  return m ? now - Number(m[1]) * 86400000 : now - 7 * 86400000;
}

async function fetchJson(url, opts = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { "User-Agent": "OpportunityRadarCloud/28.0", ...(opts.headers || {}) } });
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
  const pushJob = (j) => {
    if (!j || !j.title || !j.url || seenUrl.has(j.url)) return;
    seenUrl.add(j.url);
    out.push(j);
  };

  // 1. Greenhouse (175+ boards)
  await runPool(GREENHOUSE_BOARDS, 16, async ([slug, co]) => {
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {}, 12000);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !j.absolute_url) continue;
      pushJob({
        source: co, company: co, title: j.title, url: j.absolute_url,
        meta: j.location?.name || "United States",
        description: stripHtml(j.content).slice(0, 650),
        postedAt: Date.parse(j.updated_at || "") || Date.now()
      });
    }
  });

  // 2. Ashby (48 AI & High-Growth boards)
  await runPool(ASHBY_BOARDS, 14, async ([slug, co]) => {
    const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !j.jobUrl) continue;
      const comp = j.compensation?.compensationTierSummary || "";
      pushJob({
        source: co, company: co, title: j.title, url: j.jobUrl,
        meta: (j.location || "United States") + (j.isRemote ? " | Remote" : ""),
        payText: comp,
        description: stripHtml(j.descriptionPlain || j.descriptionHtml || "").slice(0, 650),
        postedAt: Date.parse(j.publishedAt || "") || Date.now()
      });
    }
  });

  // 3. Amazon deep paginated (up to 1,800 US SWE roles)
  await runPool(Array.from({ length: 18 }, (_, i) => i * 100), 6, async (off) => {
    const data = await fetchJson(`https://www.amazon.jobs/en/search.json?normalized_country_code[]=USA&category[]=software-development&offset=${off}&result_limit=100`);
    for (const j of (data?.jobs || [])) {
      if (!j.title || !j.job_path) continue;
      pushJob({
        source: "Amazon", company: "Amazon", title: j.title,
        url: "https://www.amazon.jobs" + j.job_path,
        meta: j.normalized_location || "United States",
        description: stripHtml((j.description || "") + " " + (j.basic_qualifications || "")).slice(0, 650),
        postedAt: Date.parse(j.posted_date || "") || Date.now()
      });
    }
  });

  // 4. Netflix Eightfold
  for (let start = 0; start < 400; start += 40) {
    const data = await fetchJson(`https://explore.jobs.netflix.net/api/apply/v2/jobs?domain=netflix.com&query=software+engineer&location=United+States&start=${start}&num=40&sort_by=new`);
    const arr = data?.positions || [];
    if (!arr.length) break;
    for (const j of arr) {
      if (!j.name || !j.canonicalPositionUrl) continue;
      pushJob({
        source: "Netflix", company: "Netflix", title: j.name, url: j.canonicalPositionUrl,
        meta: j.location || "United States",
        description: stripHtml(j.job_description || "").slice(0, 650),
        postedAt: j.t_create ? j.t_create * 1000 : Date.now()
      });
    }
    if (arr.length < 40) break;
  }

  // 5. Oracle Cloud HCM (Oracle & JPMorgan)
  for (const [co, api, base] of [
    ["Oracle", "https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_45001,limit=50,keyword=%22Software%20Engineer%22,offset=", "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/"],
    ["JPMorgan Chase", "https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_1001,limit=50,keyword=%22Software%20Engineer%22,offset=", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/"]
  ]) {
    await runPool(Array.from({ length: 28 }, (_, i) => i * 50), 6, async (off) => {
      const data = await fetchJson(api + off);
      for (const j of (data?.items?.[0]?.requisitionList || [])) {
        if (!j.Title || !j.Id) continue;
        pushJob({
          source: co, company: co, title: j.Title, url: base + j.Id,
          meta: j.PrimaryLocation || "United States",
          description: stripHtml(j.ShortDescriptionStr || `${co} — ${j.Title}`).slice(0, 600),
          postedAt: Date.parse(j.PostedDate || "") || Date.now()
        });
      }
    });
  }

  // 6. 55 Fortune 500 Workday CXS tenants
  await runPool(WORKDAY_F500, 12, async ([co, api, base]) => {
    for (let off = 0; off < 360; off += 20) {
      const data = await fetchJson(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: off, searchText: "Software Engineer" })
      }, 8000);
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
  });

  // 7. SmartRecruiters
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
          postedAt: Date.parse(j.releasedDate || "") || Date.now()
        });
      }
      if (arr.length < 100) break;
    }
  }

  // 8. Remote Open Market Aggregators (Himalayas 1,000 + RemoteOK + Jobicy + Remotive)
  await runPool(Array.from({ length: 50 }, (_, i) => i * 20), 6, async (off) => {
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
        description: stripHtml(j.excerpt || "").slice(0, 600),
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
        description: stripHtml(j.description || "").slice(0, 600),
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
      description: stripHtml(j.jobExcerpt || "").slice(0, 600),
      postedAt: Date.parse(j.pubDate || "") || Date.now()
    });
  }

  console.log(`Crawled ${out.length} unique live jobs.`);
  const raw = Buffer.from(JSON.stringify(out), "utf8");
  const gz = zlib.gzipSync(raw, { level: 6 });
  fs.writeFileSync(path.join(DOCS_DIR, "mega-index.json.gz"), gz);
  fs.writeFileSync(path.join(DOCS_DIR, "status.json"), JSON.stringify({
    count: out.length,
    gzipBytes: gz.length,
    updatedAt: new Date().toISOString()
  }, null, 2));
  fs.writeFileSync(path.join(DOCS_DIR, "index.html"), `<!doctype html><title>Opportunity Radar Cloud Index</title><pre>${out.length} live jobs indexed at ${new Date().toISOString()}</pre>`);
}

main().catch((e) => { console.error(e); process.exit(1); });
