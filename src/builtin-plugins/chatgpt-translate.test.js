import {
  CHATGPT_TRANSLATE_MAX_LENGTH,
  createChatGPTConfig,
  createChatGPTTranslateExecutor,
  parseChatGPTStreamData,
  solveProofOfWork,
} from "./chatgpt-translate";

const proofConfig = () => [
  3000,
  "Fri Oct 16 2026 23:10:00 GMT+0200",
  1792191746000.5,
  0,
  "Mozilla/5.0 (X11; Linux x86_64)",
  "https://chatgpt.com/cdn/assets/entry.client.js",
  "20260219f9f6",
  "en-US",
  "en-US,en",
  0,
  "webdriver-function",
  "hidden",
  "location",
  1234.5,
  "00000000-0000-4000-8000-000000000000",
  "",
  8,
  { totalJSHeapSize: 1000000 },
  0,
  0,
  0,
  0,
  0,
  0,
  0,
];

const failedStream = (error) => ({
  [Symbol.asyncIterator]: () => ({
    next: () => Promise.reject(error),
  }),
});

test("builds the verified 25-field prepare config from browser values", () => {
  const config = createChatGPTConfig({
    date: new Date("2026-12-07T00:00:00.000Z"),
    deviceId: "00000000-0000-4000-8000-000000000000",
    navigator: {
      userAgent: "Test Browser/1.0",
      language: "fr-FR",
      languages: ["fr-FR", "en-US"],
      hardwareConcurrency: 12,
    },
    performanceNow: 42.5,
    performanceTimeOrigin: 1792191746000,
  });

  expect(config).toHaveLength(25);
  expect(config.slice(3, 10)).toEqual([
    1,
    "Test Browser/1.0",
    "https://chatgpt.com/cdn/assets/entry.client.js",
    "20260219f9f6",
    "fr-FR",
    "fr-FR,en-US",
    1,
  ]);
  expect(config[1]).toContain("Dec 07 2026");
  expect(config[2]).toBe(1792191746042.5);
  expect(config[13]).toBe(42.5);
  expect(config[14]).toBe("00000000-0000-4000-8000-000000000000");
  expect(config[16]).toBe(12);
});

test("solves the proof of work using the seed, difficulty, attempt, and elapsed fields", () => {
  const result = solveProofOfWork("test-seed", "2", {
    config: proofConfig(),
    now: () => 0,
  });

  expect(result.attempts).toBe(3);
  expect(result.elapsedMs).toBe(0);
  expect(result.proofToken.startsWith("gAAAAAB")).toBe(true);
  expect(result.proofToken.endsWith("~S")).toBe(true);
  const solvedConfig = JSON.parse(
    Buffer.from(result.proofToken.slice(7, -2), "base64").toString("utf8")
  );
  expect(solvedConfig[3]).toBe(2);
  expect(solvedConfig[9]).toBe(0);
});

test("parses ChatGPT Translate delta events and ignores DONE frames", () => {
  expect(
    parseChatGPTStreamData(
      JSON.stringify({ delta: "你好", detectedLanguageCode: "en" })
    )
  ).toEqual({ delta: "你好", detectedLanguageCode: "en" });
  expect(parseChatGPTStreamData("[DONE]")).toBeNull();
  expect(parseChatGPTStreamData("not json")).toBeNull();
});

test("restarts the handshake once after a stream 403 and merges fragmented deltas", async () => {
  const fetchData = jest
    .fn()
    .mockResolvedValueOnce({
      prepare_token: "prepare-one",
      proofofwork: { seed: "seed-one", difficulty: "f" },
    })
    .mockResolvedValueOnce({ token: "chat-one" })
    .mockResolvedValueOnce({
      prepare_token: "prepare-two",
      proofofwork: { seed: "seed-two", difficulty: "f" },
    })
    .mockResolvedValueOnce({ token: "chat-two" });
  const forbidden = Object.assign(new Error("HTTP error! status: 403"), {
    status: 403,
  });
  const fetchStream = jest
    .fn()
    .mockImplementationOnce(() => failedStream(forbidden))
    .mockImplementationOnce(async function* () {
      yield JSON.stringify({ delta: "你" });
      yield JSON.stringify({ delta: "好" });
      yield JSON.stringify({ detectedLanguageCode: "en" });
    });
  const execute = createChatGPTTranslateExecutor({
    fetchData,
    fetchStream,
    getDeviceId: () => "00000000-0000-4000-8000-000000000000",
    configFactory: proofConfig,
    now: () => 0,
  });
  const events = [];

  for await (const event of execute({
    text: "Hello",
    from: "detect",
    to: "zh-CN",
    usePool: false,
    signal: undefined,
  })) {
    events.push(event);
  }

  expect(fetchData).toHaveBeenCalledTimes(4);
  expect(fetchStream).toHaveBeenCalledTimes(2);
  expect(fetchStream.mock.calls[0][0]).toBe(
    "https://chatgpt.com/backend-anon/translate/stream"
  );
  expect(fetchStream.mock.calls[1][1].headers).toMatchObject({
    Cookie: "oai-did=00000000-0000-4000-8000-000000000000",
    Origin: "https://chatgpt.com",
    Referer: "https://chatgpt.com/translate/",
    "OAI-Device-Id": "00000000-0000-4000-8000-000000000000",
    "OpenAI-Sentinel-Chat-Requirements-Token": "chat-two",
    "OpenAI-Sentinel-Chat-Requirements-Prepare-Token": "prepare-two",
    Accept: "text/event-stream",
  });
  expect(JSON.parse(fetchStream.mock.calls[1][1].body)).toEqual({
    text: "Hello",
    sourceLanguageCode: "detect",
    targetLanguageCode: "zh-CN",
  });
  expect(events).toEqual([
    { delta: "你", detectedLanguageCode: "" },
    { delta: "好", detectedLanguageCode: "" },
    { delta: "", detectedLanguageCode: "en" },
  ]);
});

test("does not retry stream failures other than HTTP 403", async () => {
  const fetchData = jest
    .fn()
    .mockResolvedValueOnce({
      prepare_token: "prepare-test",
      proofofwork: { seed: "seed-test", difficulty: "f" },
    })
    .mockResolvedValueOnce({ token: "chat-test" });
  const unavailable = Object.assign(new Error("HTTP error! status: 500"), {
    status: 500,
  });
  const fetchStream = jest.fn(() => failedStream(unavailable));
  const execute = createChatGPTTranslateExecutor({
    fetchData,
    fetchStream,
    getDeviceId: () => "00000000-0000-4000-8000-000000000000",
    configFactory: proofConfig,
    now: () => 0,
  });

  await expect(
    (async () => {
      for await (const event of execute({
        text: "Hello",
        from: "detect",
        to: "zh-CN",
      })) {
        void event;
      }
    })()
  ).rejects.toMatchObject({ status: 500 });
  expect(fetchData).toHaveBeenCalledTimes(2);
  expect(fetchStream).toHaveBeenCalledTimes(1);
});

test("rejects over-limit text before sending any request", async () => {
  const fetchData = jest.fn();
  const fetchStream = jest.fn();
  const execute = createChatGPTTranslateExecutor({ fetchData, fetchStream });

  await expect(
    (async () => {
      for await (const event of execute({
        text: "x".repeat(CHATGPT_TRANSLATE_MAX_LENGTH + 1),
        from: "detect",
        to: "zh-CN",
      })) {
        // This loop intentionally observes the async generator's validation error.
        void event;
      }
    })()
  ).rejects.toThrow(/7500/);
  expect(fetchData).not.toHaveBeenCalled();
  expect(fetchStream).not.toHaveBeenCalled();
});
