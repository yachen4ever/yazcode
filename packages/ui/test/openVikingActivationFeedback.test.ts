import assert from "node:assert/strict";
import { describe, it } from "node:test";
import enUS from "../src/i18n/locales/en-US.js";
import faIR from "../src/i18n/locales/fa.js";
import zhCN from "../src/i18n/locales/zh-CN.js";
import { resolveOpenVikingFeedbackKind } from "../src/settings/openVikingActivationFeedback.js";

/** issue #64：install 成功后必须先提示「需重启应用后生效」，不能被校验态覆盖。 */

describe("OpenViking activation feedback", () => {
  it("error wins over restart and verification states", () => {
    assert.equal(
      resolveOpenVikingFeedbackKind({ error: "boom", activated: true, verified: true }),
      "error",
    );
  });

  it("activation asks for a restart even when the connection was verified", () => {
    assert.equal(
      resolveOpenVikingFeedbackKind({ error: null, activated: true, verified: true }),
      "restart-required",
    );
  });

  it("verified is shown before activation", () => {
    assert.equal(
      resolveOpenVikingFeedbackKind({ error: null, activated: false, verified: true }),
      "verified",
    );
  });

  it("defaults to unverified", () => {
    assert.equal(
      resolveOpenVikingFeedbackKind({ error: null, activated: false, verified: false }),
      "unverified",
    );
  });

  it("restart hint exists in every supported locale", () => {
    for (const messages of [enUS, zhCN, faIR]) {
      const hint = messages["settings.memory.ov.restartHint"];
      assert.equal(typeof hint, "string");
      assert.ok(hint.length > 0);
    }
  });
});
