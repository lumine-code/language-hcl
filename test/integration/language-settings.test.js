const { describe, before, after, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("hcl editing settings", () => {
  let editor, pairingWasActive;
  before(() => {
    pairingWasActive = lumine.packages.isPackageActive("bracket-matcher");
  });
  after(async () => {
    if (!pairingWasActive) await lumine.packages.deactivatePackage("bracket-matcher");
  });
  beforeEach(async () => {
    editor = null;
    await lumine.packages.activatePackage("language-hcl");
    await lumine.packages.activatePackage("bracket-matcher");
  });
  afterEach(() => editor?.destroy());
  async function start(scope, text = "value") {
    editor ??= await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName(scope));
    editor.setText(text);
    assert.equal(await editor.whenGrammarSettled(), true);
    editor.update({ autoIndent: false });
  }
  for (const [scope, line, block] of [
    ["source.hcl", "#", ["/*", "*/"]],
    ["source.terraform", "#", ["/*", "*/"]],
  ]) {
    it("exposes line and block comment metadata in " + scope, async () => {
      await start(scope);
      assert.deepEqual(await editor.getCommentDelimitersForBufferPosition([0, 0]), { line, block });
      await editor.toggleLineCommentsForBufferRows(0, 0);
      assert.equal(editor.getText(), line + " value");
      await editor.toggleLineCommentsForBufferRows(0, 0);
      assert.equal(editor.getText(), "value");
    });
    it("round trips block comments using the advertised delimiters in " + scope, async () => {
      await start(scope);
      const { block } = await editor.getCommentDelimitersForBufferPosition([0, 0]);
      const options = {
        commentStrings: { commentStartString: block[0], commentEndString: block[1] },
      };
      await editor.toggleLineCommentsForBufferRows(0, 0, options);
      assert.equal(editor.getText(), block[0] + " value " + block[1]);
      await editor.toggleLineCommentsForBufferRows(0, 0, options);
      assert.equal(editor.getText(), "value");
    });
  }
  it("pairs valid punctuation without duplicating unsupported quote or escape characters", async () => {
    for (const [scope, character, expected] of [
      ["source.hcl", "'", "'"],
      ["source.terraform", "'", "'"],
      ["source.hcl", '"', '""'],
      ["source.terraform", '"', '""'],
    ]) {
      await start(scope, "");
      await editor.insertText(character, { autoIndent: false, autoDecreaseIndent: false });
      await editor.whenGrammarSettled();
      assert.equal(editor.getText(), expected, scope + " " + character);
    }
  });
  it("keeps language identifier characters inside word selection", async () => {
    for (const [scope, text, column, expected] of [
      ["source.hcl", "local.foo-bar", 8, "foo-bar"],
      ["source.terraform", "var.foo-bar", 6, "foo-bar"],
    ]) {
      await start(scope, text);
      editor.setCursorBufferPosition([0, column]);
      assert.equal(editor.getWordUnderCursor(), expected, scope + " " + text);
    }
  });
});
