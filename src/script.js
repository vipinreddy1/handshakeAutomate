const url = ""; //graphql endpoint URL here;

// Paste the exact escaped JSON string that appears after `"body":` in your copied request.
const requestBodyTemplate = "";
const requestOptionsBase = {
  credentials: "include",
  headers: {
    "content-type": "application/json",
  },
  method: "POST",
  mode: "cors",
};

const buildRequestBody = ({ first, after }) => {
  if (!requestBodyTemplate) {
    throw new Error(
      "Set requestBodyTemplate to the copied JobSearchQuery request body string.",
    );
  }

  const payload = JSON.parse(requestBodyTemplate);
  payload.variables.first = first;
  payload.variables.after = after;
  return JSON.stringify(payload);
};

const fetchPage = async ({ first, after }) => {
  const response = await fetch(url, {
    ...requestOptionsBase,
    body: buildRequestBody({ first, after }),
  });

  if (!response.ok) {
    throw new Error(`JobSearchQuery failed with status ${response.status}`);
  }

  return response.json();
};

const PAGE_SIZE = 25;
const MAX_JOBS_TO_FETCH = 10000;
const REQUEST_INTERVAL_MS = 2000;
const HANDSHAKE_ORIGIN = new URL(url).origin;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toBase64 = (value) => {
  const text = String(value);

  if (typeof btoa === "function") {
    return btoa(text);
  }

  if (typeof Buffer !== "undefined") {
    return Buffer.from(text, "utf8").toString("base64");
  }

  throw new Error("No base64 encoder available in this runtime.");
};

const toAfter = (offset) => toBase64(offset);

const getJobSearch = (payload) => {
  const root = payload?.data ?? payload;
  return root?.jobSearch ?? null;
};

const inferSchema = (value) => {
  if (value === null) return "null";

  if (Array.isArray(value)) {
    if (value.length === 0) return ["unknown"];
    return [inferSchema(value[0])];
  }

  if (typeof value === "object") {
    const shape = {};
    for (const [key, innerValue] of Object.entries(value)) {
      shape[key] = inferSchema(innerValue);
    }
    return shape;
  }

  return typeof value;
};

const extractSchema = (payload) => {
  const root = payload?.data ?? payload;
  return inferSchema(root);
};

const getJobs = (payload) => {
  const root = payload?.data ?? payload;
  const edges = root?.jobSearch?.edges ?? [];
  return edges.map((edge) => edge?.node?.job).filter(Boolean);
};

const fetchPaginatedJobs = async ({
  first = PAGE_SIZE,
  maxJobs = MAX_JOBS_TO_FETCH,
} = {}) => {
  const collectedJobs = [];
  let firstPagePayload = null;
  let totalCount = null;
  const maxPages = Math.ceil(maxJobs / first);

  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * first;
    const after = toAfter(offset);
    const payload = await fetchPage({ first, after });

    if (!firstPagePayload) {
      firstPagePayload = payload;
    }

    const jobSearch = getJobSearch(payload);
    if (typeof jobSearch?.totalCount === "number") {
      totalCount = jobSearch.totalCount;
    }

    const pageJobs = getJobs(payload);
    if (pageJobs.length === 0) {
      break;
    }

    collectedJobs.push(...pageJobs);

    const targetCount = Math.min(maxJobs, totalCount ?? maxJobs);
    if (collectedJobs.length >= targetCount) {
      break;
    }

    // Rate limit: wait before the next API call.
    if (page < maxPages - 1) {
      await sleep(REQUEST_INTERVAL_MS);
    }
  }

  return {
    jobs: collectedJobs.slice(0, maxJobs),
    firstPagePayload,
    totalCount,
  };
};

const stripHtml = (html) =>
  String(html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const normalize = (value) => String(value ?? "").toLowerCase();

const hashString = (value) => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const dedupeJobsByDescription = (jobs) => {
  const seenDescriptionHashes = new Set();
  const uniqueJobs = [];

  for (const job of jobs) {
    const normalizedDescription = normalize(stripHtml(job?.description));

    if (!normalizedDescription) {
      uniqueJobs.push(job);
      continue;
    }

    const descriptionHash = hashString(normalizedDescription);
    if (seenDescriptionHashes.has(descriptionHash)) {
      continue;
    }

    seenDescriptionHashes.add(descriptionHash);
    uniqueJobs.push(job);
  }

  return uniqueJobs;
};

const buildJobUrl = (jobId) => `${HANDSHAKE_ORIGIN}/job-search/${jobId}`;

const toTimestamp = (value) => {
  const ts = Date.parse(value ?? "");
  return Number.isNaN(ts) ? 0 : ts;
};

const formatDatePosted = (value) => {
  const ts = toTimestamp(value);
  if (!ts) return "Unknown";
  return new Date(ts).toISOString().slice(0, 10);
};

// Set this to 3 or 4 based on how strict you want matching to be.
const MIN_MATCHED_KEYWORDS = 4;

// Main keyword list used for naive unweighted matching on title + description + industry + locations.
const MATCH_KEYWORDS = [
  "applied ai",
  "generative ai",
  "llm",
  "rag",
  "retrieval augmented generation",
  "langchain",
  "langgraph",
  "prompt engineering",
  "vector search",
  "vector database",
  "embedding",
  "embeddings",
  "chroma",
  "chromadb",
  "openai",
  "gemini",
  "codex",
  "claude code",
  "python",
  "django",
  "django rest framework",
  "fastapi",
  "java",
  "spring boot",
  ".net",
  ".net core",
  "c#",
  "node",
  "node.js",
  "typescript",
  "javascript",
  "react",
  "react.js",
  "redux",
  "tanstack query",
  "react query",
  "rest api",
  "microservices",
  "api integration",
  "sqlalchemy",
  "backend",
  "frontend",
  "quality assurance",
  "qa engineer",
  "qa automation",
  "test automation",
  "integration testing",
  "unit testing",
  "regression testing",
  "e2e testing",
  "jest",
  "pytest",
  "react testing library",
  "junit",
  "mockito",
  "tdd",
  "sdet",
  "ci/cd",
  "jenkins",
  "docker",
  "github actions",
  "aws",
  "aws ec2",
  "aws s3",
  "aws lambda",
  "aws cognito",
  "aws iam",
  "cloudwatch",
  "azure",
  "linux",
  "sql",
  "postgresql",
  "mysql",
  "mongodb",
  "nosql",
  "redis",
  "cybersecurity",
  "security engineer",
  "application security",
  "vulnerability",
  "xss",
  "sql injection",
  "input validation",
  "html sanitization",
  "secrets manager",
  "wireshark",
  "burp suite",
  "network security",
  "oauth",
  "authentication",
  "authorization",
];

// Separate title-only matching. If title matches, job is included even if score < MIN_MATCHED_KEYWORDS.
const TITLE_MATCH_KEYWORDS = [
  "ai engineer",
  "applied ai engineer",
  "ai intern",
  "applied ai intern",
  "generative ai intern",
  "llm intern",
  "software engineer",
  "software developer",
  "software engineer intern",
  "software developer intern",
  "full stack intern",
  "python developer",
  "python intern",
  "python developer intern",
  "java developer",
  "java intern",
  "java developer intern",
  ".net developer",
  ".net intern",
  ".net developer intern",
  "node.js developer",
  "node intern",
  "node.js intern",
  "node.js developer intern",
  "backend engineer",
  "backend intern",
  "frontend engineer",
  "frontend intern",
  "full stack engineer",
  "full stack engineer intern",
  "backend engineer intern",
  "frontend engineer intern",
  "web developer intern",
  "quality assurance engineer",
  "qa engineer",
  "qa automation engineer",
  "qa analyst",
  "quality assurance analyst",
  "test analyst",
  "quality assurance intern",
  "qa intern",
  "qa automation intern",
  "qa analyst intern",
  "quality assurance analyst intern",
  "test analyst intern",
  "sdet intern",
  "test engineer intern",
  "sdet",
  "test engineer",
  "cybersecurity engineer",
  "security engineer",
  "application security engineer",
  "cybersecurity intern",
  "security intern",
  "application security intern",
  "cybersecurity engineer intern",
  "security engineer intern",
  "application security engineer intern",
];

const DEFAULT_NAIVE_KEYWORD_STRATEGY = {
  minMatchedKeywords: MIN_MATCHED_KEYWORDS,
  keywords: MATCH_KEYWORDS,
  titleKeywords: TITLE_MATCH_KEYWORDS,
};

const keywordMatching = (job, strategy = DEFAULT_NAIVE_KEYWORD_STRATEGY) => {
  const title = normalize(job?.title);
  const description = normalize(stripHtml(job?.description));
  const industry = normalize(job?.employer?.industry?.name);
  const locations = normalize(
    (job?.locations ?? [])
      .map((location) => location?.displayName ?? location?.name ?? "")
      .join(" "),
  );
  const fullText = [title, description, industry, locations].join(" ");

  const uniqueKeywords = Array.from(
    new Set((strategy.keywords ?? []).map((keyword) => String(keyword).trim())),
  ).filter(Boolean);
  const uniqueTitleKeywords = Array.from(
    new Set(
      (strategy.titleKeywords ?? []).map((keyword) => String(keyword).trim()),
    ),
  ).filter(Boolean);

  const matchedKeywords = uniqueKeywords.filter((keyword) =>
    fullText.includes(normalize(keyword)),
  );
  const titleMatchedKeywords = uniqueTitleKeywords.filter((keyword) =>
    title.includes(normalize(keyword)),
  );

  const score = matchedKeywords.length;
  const hasTitleMatch = titleMatchedKeywords.length > 0;
  const isMatch = hasTitleMatch || score >= strategy.minMatchedKeywords;

  return {
    isMatch,
    hasTitleMatch,
    score,
    titleMatchedKeywords,
    matchedKeywords,
  };
};

const { jobs, firstPagePayload, totalCount } = await fetchPaginatedJobs();
const uniqueJobs = dedupeJobsByDescription(jobs);
const schema = extractSchema(firstPagePayload ?? {});
const evaluations = uniqueJobs.map((job) => ({
  job,
  match: keywordMatching(job),
}));
const filteredJobs = evaluations
  .filter((entry) => entry.match.isMatch)
  // Default sort: newest posted jobs first.
  .sort((a, b) => {
    const postedDiff =
      toTimestamp(b.job?.applyStart) - toTimestamp(a.job?.applyStart);
    if (postedDiff !== 0) return postedDiff;
    return b.match.score - a.match.score;
  })
  .map((entry) => ({
    jobUrl: buildJobUrl(entry.job.id),
    title: entry.job.title,
    employer: entry.job?.employer?.name ?? "Unknown",
    datePosted: formatDatePosted(entry.job?.applyStart),
    titleMatch: entry.match.hasTitleMatch,
    score: entry.match.score,
    titleMatchedKeywords: entry.match.titleMatchedKeywords.join(", "),
    matchedKeywords: entry.match.matchedKeywords.join(", "),
  }));

console.log("Schema:", schema);
console.log("API totalCount:", totalCount ?? "Unknown");
console.log("Total jobs:", jobs.length);
console.log("Unique jobs after description de-dupe:", uniqueJobs.length);
console.log("Keyword matches:", filteredJobs.length);
console.table(filteredJobs);
