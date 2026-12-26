const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const VARIANTS = [
  {
    name: "HCL",
    scopeName: "source.hcl",
    suffix: "hcl",
    query: "hcl-highlights.scm",
  },
  {
    name: "Terraform",
    scopeName: "source.terraform",
    suffix: "terraform",
    query: "terraform-hcl-highlights.scm",
  },
];

describe("HCL Tree-sitter highlights", () => {
  let editor;
  let languageMode;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-hcl");
  });

  afterEach(() => editor?.destroy());

  async function setUp(variant, text) {
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName(variant.scopeName));
    editor.setText(text);
    languageMode = editor.getBuffer().languageMode;
    await languageMode.ready;
  }

  function indexOfOccurrence(needle, occurrence = 0) {
    const text = editor.getText();
    let index = -1;
    for (let count = 0; count <= occurrence; count++) {
      index = text.indexOf(needle, index + 1);
    }
    assert.notEqual(index, -1);
    return index;
  }

  function scopesIn(needle, offset = 0, occurrence = 0) {
    const index = indexOfOccurrence(needle, occurrence) + offset;
    const point = editor.getBuffer().positionForCharacterIndex(index);
    return editor.scopeDescriptorForBufferPosition(point).getScopesArray();
  }

  async function rawCaptures(startRow, endRow) {
    const options =
      startRow == null
        ? undefined
        : {
            startPosition: new Point(startRow, 0),
            endPosition: new Point(endRow, 0),
          };
    const queryCaptures = (await editor.getGrammar().getQuery("highlightsQuery")).captures(
      editor.languageMode.tree.rootNode,
      options,
    );
    return queryCaptures;
  }

  for (const variant of VARIANTS) {
    describe(variant.name, () => {
      it("preserves block kinds, identifier labels, quoted labels, and attribute scopes", async () => {
        await setUp(
          variant,
          [
            "service root {",
            '  name = "outer"',
            "  nested child {",
            "    value = var.region",
            "  }",
            "}",
            'job "quoted" {}',
          ].join("\r\n"),
        );

        const keywordScope = `keyword.control.${variant.suffix}`;
        const supportScope = `support.type.${variant.suffix}`;

        assert.ok(scopesIn("service").includes(keywordScope));
        assert.ok(scopesIn("root").includes(keywordScope));
        assert.ok(!scopesIn("service").includes(supportScope));
        assert.ok(!scopesIn("root").includes(supportScope));
        assert.ok(scopesIn("nested").includes(keywordScope));
        assert.ok(scopesIn("nested").includes(supportScope));
        assert.ok(scopesIn("child").includes(keywordScope));
        assert.ok(scopesIn("child").includes(supportScope));
        assert.ok(scopesIn("value").includes(`variable.other.member.${variant.suffix}`));
        assert.ok(!scopesIn("value").includes(supportScope));
        assert.ok(scopesIn('"quoted"', 1).includes(`string.quoted.double.${variant.suffix}`));
        assert.ok(!scopesIn('"quoted"', 1).includes(keywordScope));
      });

      it("returns nested block-label captures when the outer block starts before the viewport", async () => {
        await setUp(
          variant,
          [
            "service root {",
            '  name = "outer"',
            "  enabled = true",
            "  nested child {",
            "    value = var.region",
            "  }",
            "}",
          ].join("\n"),
        );

        const captures = (await rawCaptures(3, 4)).filter(
          (capture) =>
            capture.name === `keyword.control.${variant.suffix}` ||
            capture.name === `support.type.${variant.suffix}`,
        );
        assert.equal(
          captures.every((capture) => capture.node.startPosition.row === 3),
          true,
        );
        assert.deepEqual(
          captures.map((capture) => `${capture.name}:${capture.node.text}`).sort(),
          [
            `keyword.control.${variant.suffix}:child`,
            `keyword.control.${variant.suffix}:nested`,
            `support.type.${variant.suffix}:child`,
            `support.type.${variant.suffix}:nested`,
          ].sort(),
        );
      });

      it("keeps tile captures bounded and local inside a large block parent", async () => {
        const lines = ["service root {"];
        for (let index = 0; index < 6000; index++) lines.push(`  value_${index} = var.item`);
        lines.push("}");
        await setUp(variant, lines.join("\r\n"));

        const captures = await rawCaptures(3000, 3006);
        assert.ok(captures.length <= (variant.suffix === "hcl" ? 90 : 100));
        assert.equal(
          captures.every(
            (capture) =>
              capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
          ),
          true,
        );
      });
    });
  }

  it("keeps unbounded block contexts leaf-rooted in both base queries", () => {
    for (const variant of VARIANTS) {
      const query = fs
        .readFileSync(path.join(__dirname, "../..", "grammars", variant.query), "utf8")
        .replaceAll("\r\n", "\n");
      assert.ok(
        query.includes(
          `((identifier) @keyword.control.${variant.suffix}\n  (#is? test.childOfType block))`,
        ),
      );
      assert.ok(
        query.includes(
          `((identifier) @support.type.${variant.suffix}\n  (#is? test.childOfType block)\n  (#is? test.typeAt "parent.parent.parent block"))`,
        ),
      );
    }
  });
});
