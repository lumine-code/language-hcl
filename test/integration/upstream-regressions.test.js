const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("OpenTofu grammar selection", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-hcl");
  });

  it("selects the Terraform dialect for .tofu source files", () => {
    assert.equal(lumine.grammars.selectGrammar("main.tofu", "").scopeName, "source.terraform");
  });
});
