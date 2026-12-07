// This suite covers base web defaults; extension defaults have their own suite.
const originalClient = process.env.REACT_APP_CLIENT;
process.env.REACT_APP_CLIENT = "web";
afterAll(() => {
  if (originalClient === undefined) delete process.env.REACT_APP_CLIENT;
  else process.env.REACT_APP_CLIENT = originalClient;
});

const {
  DEFAULT_INPUT_RULE,
  DEFAULT_MOUSE_HOVER_SETTING,
  DEFAULT_SETTING,
  DEFAULT_SUBTITLE_SETTING,
  DEFAULT_TRANBOX_SETTING,
  DEFAULT_IMAGE_TRANSLATE_SETTING,
} = require("./setting");
const {
  DEFAULT_API_LIST,
  OPT_TRANS_MICROSOFT,
  OPT_TRANS_CHATGPTTRANSLATE,
} = require("./api");
const { GLOBAL_KEY } = require("./rules");

describe("translation box defaults", () => {
  test("translates language variants by default", () => {
    expect(DEFAULT_SETTING.translateVariants).toBe(true);
  });

  test("does not convert LaTeX in translations by default", () => {
    expect(DEFAULT_SETTING.parseLatex).toBe(false);
  });

  test("does not read the clipboard automatically by default", () => {
    expect(DEFAULT_SETTING.autoTranslateClipboard).toBe(false);
  });

  test("does not enhance selection translation with context by default", () => {
    expect(DEFAULT_TRANBOX_SETTING.contextAwareTranslate).toBe(false);
  });

  test("uses Microsoft for every default translation entry point", () => {
    expect(DEFAULT_INPUT_RULE.apiSlug).toBe(OPT_TRANS_MICROSOFT);
    expect(DEFAULT_TRANBOX_SETTING.apiSlugs).toEqual([OPT_TRANS_MICROSOFT]);
    expect(DEFAULT_SUBTITLE_SETTING.apiSlug).toBe(OPT_TRANS_MICROSOFT);
  });

  test("does not ignore any language by default", () => {
    expect(DEFAULT_TRANBOX_SETTING.skipLangs).toEqual([]);
  });

  test("does not remember the subtitle position by default", () => {
    expect(DEFAULT_SUBTITLE_SETTING.rememberPosition).toBe(false);
    expect(DEFAULT_SUBTITLE_SETTING.positionRatio).toBe(0.05);
  });

  test("follows the current page rule for hover bubbles by default", () => {
    expect(DEFAULT_MOUSE_HOVER_SETTING.apiSlug).toBe(GLOBAL_KEY);
  });

  test("omits userscript-only services from web defaults", () => {
    expect(DEFAULT_SETTING.transApis).toEqual(
      DEFAULT_API_LIST.filter(
        (api) => api.apiType !== OPT_TRANS_CHATGPTTRANSLATE
      )
    );
    expect(
      DEFAULT_SETTING.transApis.some(
        (api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE
      )
    ).toBe(false);
    expect(DEFAULT_SETTING).not.toHaveProperty("deletedTransApiSlugs");
  });

  test("new web settings resolve defaults after the userscript marker arrives", () => {
    const previousClient = process.env.REACT_APP_CLIENT;
    const previousAppName = process.env.REACT_APP_NAME;
    const previousAppInfo = window.APP_INFO;
    const previousBridge = window.KISS_GM;
    process.env.REACT_APP_CLIENT = "web";
    process.env.REACT_APP_NAME = "KISS Translator";
    delete window.KISS_GM;

    try {
      // 设置模块先于宿主设置页中的 userscript 注入加载，需覆盖晚到的标记。
      window.APP_INFO = { name: "KISS Translator" };
      const { normalizeStoredSetting } = require("../libs/storage");
      const setting = normalizeStoredSetting(null);
      expect(
        setting.transApis.some(
          (api) => api.apiType === OPT_TRANS_CHATGPTTRANSLATE
        )
      ).toBe(true);
    } finally {
      if (previousClient === undefined) delete process.env.REACT_APP_CLIENT;
      else process.env.REACT_APP_CLIENT = previousClient;
      if (previousAppName === undefined) delete process.env.REACT_APP_NAME;
      else process.env.REACT_APP_NAME = previousAppName;
      if (previousAppInfo === undefined) delete window.APP_INFO;
      else window.APP_INFO = previousAppInfo;
      if (previousBridge === undefined) delete window.KISS_GM;
      else window.KISS_GM = previousBridge;
    }
  });

  test("configures default image translation setting properly", () => {
    expect(DEFAULT_SETTING.imageTranslateSetting).toBe(
      DEFAULT_IMAGE_TRANSLATE_SETTING
    );
    expect(DEFAULT_IMAGE_TRANSLATE_SETTING.apiSlug).toBe(OPT_TRANS_MICROSOFT);
    expect(DEFAULT_IMAGE_TRANSLATE_SETTING.layoutApiSlug).toBe("");
    expect(DEFAULT_IMAGE_TRANSLATE_SETTING.recognitionService).toEqual({
      apiSlug: "LocalAI-OCR",
      capability: "recognizeText",
    });
  });

  test("ships lucide icon style and default morandi icon color", () => {
    expect(DEFAULT_SETTING.iconStyle).toBe("lucide");
    expect(DEFAULT_SETTING.iconColor).toBe("#90b2ba");
  });
});
