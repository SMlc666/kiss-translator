import { mapChatGPTLanguageCode } from "./languageMappings";

const CHATGPT_TRANSLATE_BASE_URL = "https://chatgpt.com";
export const CHATGPT_TRANSLATE_MAX_LENGTH = 7500;
const MAX_POW_ATTEMPTS = 500000;

let pageDeviceId;

const createUuid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1)
      bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10).join(""),
  ].join("-");
};

const getPageDeviceId = () => {
  // 该匿名接口要求稳定的 oai-did，但不需要读取站点 Cookie 或写入页面存储。
  if (!pageDeviceId) pageDeviceId = createUuid();
  return pageDeviceId;
};

export const createChatGPTConfig = ({
  date = new Date(),
  deviceId = createUuid(),
  navigator: nav = globalThis.navigator || {},
  performanceNow = globalThis.performance?.now?.() || 0,
  performanceTimeOrigin = globalThis.performance?.timeOrigin ||
    Date.now() - performanceNow,
} = {}) => [
  3000,
  date.toString(),
  performanceTimeOrigin + performanceNow,
  1,
  nav.userAgent || "",
  "https://chatgpt.com/cdn/assets/entry.client.js",
  "20260219f9f6",
  nav.language || "en-US",
  Array.from(nav.languages || [nav.language || "en-US"]).join(","),
  1,
  "webdriver-function",
  "hidden",
  "location",
  performanceNow,
  deviceId,
  "",
  nav.hardwareConcurrency || 8,
  { totalJSHeapSize: 1000000 },
  0,
  0,
  0,
  0,
  0,
  0,
  0,
];

const base64Json = (value) => {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fnv = (value) => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 2246822507) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 3266489909) >>> 0;
  hash ^= hash >>> 16;
  return (hash >>> 0).toString(16).padStart(8, "0");
};

export const solveProofOfWork = (
  seed,
  difficulty,
  {
    config,
    now = () => globalThis.performance?.now?.() || Date.now(),
    maxAttempts = MAX_POW_ATTEMPTS,
  } = {}
) => {
  const started = now();
  const limit = String(difficulty || "").toLowerCase();
  const proofConfig = [...config];

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const elapsedMs = Math.max(0, Math.round(now() - started));
    proofConfig[3] = attempt;
    proofConfig[9] = elapsedMs;
    const encodedConfig = base64Json(proofConfig);
    if (fnv(`${seed}${encodedConfig}`).slice(0, limit.length) <= limit) {
      return {
        proofToken: `gAAAAAB${encodedConfig}~S`,
        attempts: attempt + 1,
        elapsedMs,
      };
    }
  }

  throw new Error(
    "ChatGPT Translate proof of work exceeded its attempt limit."
  );
};

export const parseChatGPTStreamData = (data) => {
  if (data === "[DONE]") return null;
  try {
    const event = JSON.parse(data);
    return {
      delta: typeof event.delta === "string" ? event.delta : "",
      detectedLanguageCode:
        typeof event.detectedLanguageCode === "string"
          ? event.detectedLanguageCode
          : "",
    };
  } catch {
    return null;
  }
};

const requestHeaders = (deviceId) => ({
  Cookie: `oai-did=${deviceId}`,
  Origin: CHATGPT_TRANSLATE_BASE_URL,
  Referer: `${CHATGPT_TRANSLATE_BASE_URL}/translate/`,
  "OAI-Device-Id": deviceId,
});

export const createChatGPTTranslateExecutor = ({
  fetchData,
  fetchStream,
  getDeviceId = getPageDeviceId,
  configFactory = createChatGPTConfig,
  now,
  maxAttempts = MAX_POW_ATTEMPTS,
}) =>
  async function* execute({
    text,
    from,
    to,
    signal,
    usePool,
    fetchInterval,
    fetchLimit,
    httpTimeout,
    diagnostic,
  }) {
    if (typeof text !== "string")
      throw new Error("ChatGPT Translate expects one text string.");
    if (text.length > CHATGPT_TRANSLATE_MAX_LENGTH) {
      throw new Error(
        `ChatGPT Translate supports at most ${CHATGPT_TRANSLATE_MAX_LENGTH} UTF-16 code units per request; the text was not truncated.`
      );
    }

    const deviceId = getDeviceId();
    const headers = requestHeaders(deviceId);
    const requestOptions = {
      usePool,
      fetchInterval,
      fetchLimit,
      httpTimeout,
      diagnostic,
      signal,
      useCache: false,
    };

    for (let streamAttempt = 0; streamAttempt < 2; streamAttempt += 1) {
      const prepareConfig = configFactory({ deviceId });
      // prepare 阶段与 PoW 阶段共用同一数组协议，但有各自固定的初始计数。
      prepareConfig[3] = 1;
      prepareConfig[9] = 1;
      const prepareResponse = await fetchData(
        `${CHATGPT_TRANSLATE_BASE_URL}/backend-api/sentinel/chat-requirements/prepare`,
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ p: `gAAAAAC${base64Json(prepareConfig)}` }),
        },
        requestOptions
      );
      if (!prepareResponse?.prepare_token || !prepareResponse?.proofofwork) {
        throw new Error(
          "ChatGPT Translate returned an invalid prepare response."
        );
      }

      const proof = solveProofOfWork(
        prepareResponse.proofofwork.seed,
        prepareResponse.proofofwork.difficulty,
        { config: configFactory({ deviceId }), now, maxAttempts }
      );
      const finalizeResponse = await fetchData(
        `${CHATGPT_TRANSLATE_BASE_URL}/backend-api/sentinel/chat-requirements/finalize`,
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prepare_token: prepareResponse.prepare_token,
            proofofwork: proof.proofToken,
          }),
        },
        requestOptions
      );
      if (!finalizeResponse?.token) {
        throw new Error(
          "ChatGPT Translate returned an invalid finalize response."
        );
      }

      const streamHeaders = {
        ...headers,
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        "OpenAI-Sentinel-Chat-Requirements-Token": finalizeResponse.token,
        "OpenAI-Sentinel-Chat-Requirements-Prepare-Token":
          prepareResponse.prepare_token,
        "OpenAI-Sentinel-Proof-Token": proof.proofToken,
      };
      try {
        let receivedDelta = false;
        let detectedLanguageCode = "";
        for await (const data of fetchStream(
          `${CHATGPT_TRANSLATE_BASE_URL}/backend-anon/translate/stream`,
          {
            method: "POST",
            headers: streamHeaders,
            body: JSON.stringify({
              text,
              sourceLanguageCode: mapChatGPTLanguageCode(from || "auto"),
              targetLanguageCode: mapChatGPTLanguageCode(to),
            }),
          },
          requestOptions
        )) {
          const event = parseChatGPTStreamData(data);
          if (!event) continue;
          if (event.detectedLanguageCode)
            detectedLanguageCode = event.detectedLanguageCode;
          if (event.delta) receivedDelta = true;
          if (event.delta || event.detectedLanguageCode) {
            yield { ...event, detectedLanguageCode };
          }
        }
        if (!receivedDelta) {
          throw new Error("ChatGPT Translate returned an empty translation.");
        }
        return;
      } catch (error) {
        if (signal?.aborted || error?.name === "AbortError") throw error;
        if (error?.status === 403 && streamAttempt === 0) continue;
        throw error;
      }
    }
  };
