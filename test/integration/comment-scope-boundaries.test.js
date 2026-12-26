const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

// A line-comment scope is also a promise that appending ordinary text at its
// end stays inside the comment. Closed blocks and comment-styled syntax must
// not make that promise to the editor's retained highlighting.
describe("language-hcl comment scope boundaries", () => {
  const samples = [
    ["/* note */", "note", "comment.block.hcl"],
    ["# note", "note", "comment.line.hcl"],
    ["// note", "note", "comment.line.hcl"],
    ["/* note */", "note", "comment.block.terraform", "source.terraform"],
    ["# note", "note", "comment.line.terraform", "source.terraform"],
    ["// note", "note", "comment.line.terraform", "source.terraform"],
  ];
  for (const [text, token, expected, grammarScope = "source.hcl"] of samples) {
    it("classifies " + JSON.stringify(text) + " as " + expected, async (t) => {
      const editor = await globalThis.grammarFixtures.open(t, "language-hcl", grammarScope);
      editor.setText(text);
      await editor.languageMode.ready;
      await editor.languageMode.atGrammarSettlement();
      await editor.languageMode.refresh?.();
      const position = editor.getBuffer().positionForCharacterIndex(text.indexOf(token));
      const scopes = editor.scopeDescriptorForBufferPosition(position).getScopesArray();
      assert.ok(scopes.includes(expected));
      const opposite = expected.startsWith("comment.line.") ? "comment.block." : "comment.line.";
      assert.equal(
        scopes.some((scope) => scope.startsWith(opposite)),
        false,
      );
    });
  }
});
