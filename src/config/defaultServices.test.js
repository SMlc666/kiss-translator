import { defaultServices } from "./defaultServices";
import { DEFAULT_API_LIST } from "./api";
import { supportedApiCapabilities } from "./serviceSelection";
import { OPT_TRANS_CHATGPTTRANSLATE } from "./apiConstants";

test.each(["chrome", "edge", "firefox"])(
  "%s installs ready-to-configure local services without changing templates",
  (client) => {
    const services = defaultServices(client);
    expect(services).toHaveLength(40);
    expect(
      services.some((api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE)
    ).toBe(false);
    expect(new Set(services.map((api) => api.apiSlug)).size).toBe(40);
    expect(services.filter((api) => !api.isDisabled)).toHaveLength(11);
    const local = services.filter((api) => api.apiType === "LocalAI");
    expect(local.map((api) => [api.modelRef, api.device])).toEqual([
      ["laya-multilingual-int8", "webgpu"],
      ["whisper-small-timestamped", "webgpu"],
      ["ppocr-v6-medium", "webgpu"],
      ["paddleocr-vl-1.6-onnx-q8", "webgpu"],
      ["hy-mt2-1.8b", "webgpu"],
      ["pp-doclayout-v3-onnx", "wasm"],
    ]);
    for (const api of local) {
      expect(api.enabledCapabilities).toEqual(supportedApiCapabilities(api));
      expect(api.enabledCapabilities.length).toBeGreaterThan(0);
    }
    expect(services.find((api) => api.apiType === "SystemTTS")).toMatchObject({
      isDisabled: false,
      enabledCapabilities: ["speak"],
    });
    expect(DEFAULT_API_LIST).toHaveLength(36);
    expect(
      DEFAULT_API_LIST.find((api) => api.apiType === "LocalAI").modelRef
    ).toBe("");
  }
);

test.each(["web", "userscript", "safari", "thunderbird"])(
  "%s exposes ChatGPT Translate only in userscript defaults",
  (client) => {
    const services = defaultServices(client);
    const isUserscript = client === "userscript";
    expect(
      services.some((api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE)
    ).toBe(isUserscript);
    expect(services).toHaveLength(
      DEFAULT_API_LIST.length - Number(!isUserscript)
    );
    expect(services === DEFAULT_API_LIST).toBe(isUserscript);
  }
);

test("web defaults include ChatGPT Translate when the GM bridge is present", () => {
  const previousBridge = window.KISS_GM;
  window.KISS_GM = {};
  try {
    const services = defaultServices("web");
    expect(
      services.some((api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE)
    ).toBe(true);
  } finally {
    if (previousBridge === undefined) delete window.KISS_GM;
    else window.KISS_GM = previousBridge;
  }
});

test("web defaults detect userscript context before the GM adapter attaches", () => {
  const previousBridge = window.KISS_GM;
  const previousAppInfo = window.APP_INFO;
  delete window.KISS_GM;
  window.APP_INFO = {
    name: "KISS Translator",
    version: "2.2.7",
    eventName: "kiss-options-ping",
  };
  try {
    const services = defaultServices("web");
    expect(
      services.some((api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE)
    ).toBe(true);
  } finally {
    if (previousBridge === undefined) delete window.KISS_GM;
    else window.KISS_GM = previousBridge;
    if (previousAppInfo === undefined) delete window.APP_INFO;
    else window.APP_INFO = previousAppInfo;
  }
});
