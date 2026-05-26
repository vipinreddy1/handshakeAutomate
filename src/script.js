const url = ""//graphql endpoint URL here;

// Paste the exact escaped JSON string that appears after `"body":` in your copied request.
const requestBodyTemplate = "";// paste here;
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
const MAX_JOBS_TO_FETCH = 1000;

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

const DEFAULT_AI_SWE_STRATEGY = {
  titleKeywordsAny: [
    "software",
    "engineer",
    "developer",
    "machine learning",
    "artificial intelligence",
    "ai",
    "ml",
    "data science",
    "full stack",
    "backend",
    "frontend",
    "devops",
    "llm",
  ],
  titleKeywordsAll: [],
  weightedKeywords: {
    "software engineer": 8,
    "software developer": 7,
    "machine learning": 9,
    "artificial intelligence": 9,
    "data engineer": 7,
    "data scientist": 7,
    "python": 5,
    "java": 4,
    "c++": 4,
    ".net": 4,
    "node.js": 4,
    "typescript": 4,
    "aws": 3,
    "nlp": 6,
    "computer vision": 6,
    "deep learning": 6,
  },
  negativeKeywords: {
    "recruiter": -5,
    "sales": -6,
    "marketing": -6,
    "accountant": -5,
    "nurse": -8,
    "teacher": -5,
  },
  minimumScore: 8,
};

const keywordMatching = (job, strategy = DEFAULT_AI_SWE_STRATEGY) => {
  const title = normalize(job?.title);
  const description = normalize(stripHtml(job?.description));
  const industry = normalize(job?.employer?.industry?.name);
  const locations = normalize(
    (job?.locations ?? [])
      .map((location) => location?.displayName ?? location?.name ?? "")
      .join(" "),
  );
  const fullText = [title, description, industry, locations].join(" ");

  const titleMatchesAny =
    strategy.titleKeywordsAny.length === 0 ||
    strategy.titleKeywordsAny.some((keyword) =>
      title.includes(normalize(keyword)),
    );
  const titleMatchesAll =
    strategy.titleKeywordsAll.length === 0 ||
    strategy.titleKeywordsAll.every((keyword) =>
      title.includes(normalize(keyword)),
    );
  const titleMatch = titleMatchesAny && titleMatchesAll;

  if (!titleMatch) {
    return {
      isMatch: false,
      score: 0,
      titleMatch: false,
      matchedKeywords: [],
      rejectedKeywords: [],
    };
  }

  let score = 0;
  const matchedKeywords = [];
  const rejectedKeywords = [];

  for (const [keyword, weight] of Object.entries(strategy.weightedKeywords)) {
    if (fullText.includes(normalize(keyword))) {
      score += weight;
      matchedKeywords.push(keyword);
    }
  }

  for (const [keyword, penalty] of Object.entries(strategy.negativeKeywords)) {
    if (fullText.includes(normalize(keyword))) {
      score += penalty;
      rejectedKeywords.push(keyword);
    }
  }

  const isMatch = score >= strategy.minimumScore;

  return {
    isMatch,
    score,
    titleMatch,
    matchedKeywords,
    rejectedKeywords,
  };
};

const { jobs, firstPagePayload, totalCount } = await fetchPaginatedJobs();
const schema = extractSchema(firstPagePayload ?? {});
const evaluations = jobs.map((job) => ({
  job,
  match: keywordMatching(job),
}));
const filteredJobs = evaluations
  .filter((entry) => entry.match.isMatch)
  .sort((a, b) => b.match.score - a.match.score)
  .map((entry) => ({
    id: entry.job.id,
    title: entry.job.title,
    employer: entry.job?.employer?.name ?? "Unknown",
    score: entry.match.score,
    matchedKeywords: entry.match.matchedKeywords,
  }));

console.log("Schema:", schema);
console.log("API totalCount:", totalCount ?? "Unknown");
console.log("Total jobs:", jobs.length);
console.log("AI/SWE matches:", filteredJobs.length);
console.table(filteredJobs);
