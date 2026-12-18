/// <reference types="mocha" />
import "mocha/mocha.js";
import { assert } from "chai";
import { getMochaConfig } from "@webwriter/build/test";
import {
  compareOutput,
  compareValues,
  firstDifferentLine,
  gradeOutcomes,
  parseTests,
} from "../src/model/exercise";
import { appendCTest } from "../src/model/cpp/cpp-tests";
import { loadWidgets, mount, mountHTML, outputText, part, removeAll, run, until, waitForLabel, waitForOutput, type CodeWidget } from "./helpers";

mocha.setup(getMochaConfig());

/** A cell with a data block and the given attributes, as the ingest service writes it. */
function exercise(language: string, data: object, attributes = "", children = "") {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<webwriter-code-${language} ${attributes}>${children}<script type="application/json" slot="data">${json}</script></webwriter-code-${language}>`;
}

const attribute = (value: unknown) => JSON.stringify(value).replace(/&/g, "&amp;").replace(/'/g, "&#39;");

async function mountExercise(language: string, data: object, attributes = "", children = "") {
  await loadWidgets(language);
  const widget = mountHTML(exercise(language, data, attributes, children));
  await until(() => widget.shadowRoot?.querySelector(".cm-content"), language + " editor");
  return widget;
}

const testStates = (widget: CodeWidget) =>
  Array.from(widget.shadowRoot!.querySelectorAll<HTMLElement>(".test-list > .test:not(.hidden-tests)")).map((item) => item.dataset.state);

const status = (widget: CodeWidget) => part(widget, ".tests-status")?.textContent?.trim() ?? "";

async function runTests(widget: CodeWidget, timeout = 60000) {
  part(widget, ".test-button")!.click();
  await until(() => /tests passed/.test(status(widget)), "test results", timeout).catch((error) => {
    throw new Error(`${error.message}; status: ${status(widget)}; ${part(widget, ".tests")?.textContent}`);
  });
}

/** A Task Results widget as @webwriter/tasks registers it, for the protocol between the two packages. */
function fakeResults() {
  const updates: [Element, number | undefined][] = [];
  const results = Object.assign(document.createElement("div"), {
    hideTaskTitle: false,
    hidePoints: false,
    requestUpdate() {},
    updateTaskScore(task: Element, share: number | undefined) {
      updates.push([task, share]);
    },
  });
  document.body.append(results);
  const registry = (window as any).__wwQuizTaskRegistry__;
  registry.results.add(results);
  return {
    element: results,
    updates,
    tasks: () => [...registry.tasks].filter((task: Element) => task.isConnected),
    remove() {
      registry.results.delete(results);
      results.remove();
    },
  };
}

describe("code exercises", function () {
  this.timeout(90000);
  afterEach(removeAll);

  describe("comparison", function () {
    it("reads only valid tests", function () {
      const tests = parseTests([
        { stdin: "1\n", expected: "1" },
        { expected: 5 },
        { call: "add", args: [1, 2], returns: 3, hidden: true },
        { call: "not valid", returns: 1 },
        { call: "f", args: "1", returns: 1 },
        { call: "g" },
        "text",
        { code: "assert f() == 1", name: "f" },
        { code: "print(f())", stdin: "2\n", expected: "2", hidden: true },
        { code: "x", expected: 1 },
        { code: 1 },
      ]);
      assert.deepEqual(tests, [
        { stdin: "1\n", expected: "1" },
        { call: "add", args: [1, 2], returns: 3, hidden: true },
        { code: "assert f() == 1", name: "f" },
        { code: "print(f())", stdin: "2\n", expected: "2", hidden: true },
      ]);
      assert.deepEqual(parseTests({ expected: "1" }), []);
    });

    it("replaces the program's main with a C test's own main", function () {
      assert.equal(appendCTest("int x;", "x = 1;"), "int x;\nx = 1;");
      assert.equal(
        appendCTest("int main(void) { return 0; }", "int main(void) { return 1; }"),
        "#define main main_of_the_program\n#line 1\nint main(void) { return 0; }\n#undef main\nint main(void) { return 1; }",
      );
    });

    it("compares output exactly, trimmed or with numeric tolerance", function () {
      assert.isTrue(compareOutput("5\r\n", "5", "exact"));
      assert.isFalse(compareOutput("5 \n", "5", "exact"));
      assert.isFalse(compareOutput("5\n\n", "5", "exact"));
      assert.isTrue(compareOutput("\n  a  \nb\t\n\n", "  a\nb", "trim"));
      assert.isFalse(compareOutput("a\n b", "a\nb", "trim"));
      assert.isTrue(compareOutput("x = 0.3333334\n", "x = 0.333333", "numeric", 1e-6));
      assert.isTrue(compareOutput("1e6 2", "1000000\n2.0", "numeric"));
      assert.isFalse(compareOutput("x = 0.34", "x = 0.33", "numeric", 1e-3));
      assert.isFalse(compareOutput("1 2", "1 2 3", "numeric"));
      assert.equal(firstDifferentLine("a\nb\nc", "a\nx\nc", "trim"), 1);
      assert.equal(firstDifferentLine("a\nb", "a\nb\n", "exact"), -1);
    });

    it("compares return values and grades", function () {
      assert.isTrue(compareValues([1, { a: "x" }], [1, { a: "x" }], "trim"));
      assert.isFalse(compareValues({ a: 1, b: 2 }, { a: 1 }, "trim"));
      assert.isFalse(compareValues(0.1 + 0.2, 0.3, "trim"));
      assert.isTrue(compareValues(0.1 + 0.2, 0.3, "numeric"));
      assert.isFalse(compareValues("5", 5, "numeric"));
      const outcomes = [{ passed: true }, { passed: false }, { passed: true }, { passed: true }];
      assert.equal(gradeOutcomes(outcomes, "partial"), 0.75);
      assert.equal(gradeOutcomes(outcomes, "pass-fail"), 0);
      assert.equal(gradeOutcomes([{ passed: true }], "pass-fail"), 1);
      assert.isUndefined(gradeOutcomes([], "partial"));
    });
  });

  describe("cells without tests", function () {
    it("stay plain cells: no task, no frame, no tests and no written attributes", async function () {
      const widget = await mount("python", 'print("plain")');
      const before = widget.outerHTML;
      await widget.updateComplete;
      assert.isFalse(widget.isTask);
      assert.notInclude([...(window as any).__wwQuizTaskRegistry__?.tasks ?? []], widget);
      assert.isNull(part(widget, ".frame"));
      assert.isNull(part(widget, ".tests"));
      assert.isNull(part(widget, ".task-actions"));
      assert.isNull(part(widget, ".stdin-field"));
      assert.isNull(part(widget, ".exercise-editor"));
      run(widget);
      await waitForOutput(widget, "plain");
      assert.equal(widget.outerHTML, before);
      assert.equal(widget.signals.score.signal.get(), 0);
      assert.isFalse(widget.signals.complete.signal.get());
    });
  });

  describe("standard input", function () {
    const programs: Record<string, string> = {
      python: "a = input()\nb = input()\nprint(int(a) + int(b))",
      javascript: "const a = prompt(); const b = readline(); console.log(Number(a) + Number(b));",
      typescript: "const a: string = prompt()!; const b: string = readline()!; console.log(Number(a) + Number(b));",
      lua: "local a = io.read('n')\nlocal b = io.read('n')\nprint(a + b)",
      scheme: "(display (+ (read) (string->number (read-line))))",
      shell: "read a\nread b\necho $((a + b))",
      c: '#include <stdio.h>\nint main(void) { int a, b; scanf("%d %d", &a, &b); printf("%d\\n", a + b); }',
      cpp: "#include <iostream>\nint main() { int a, b; std::cin >> a >> b; std::cout << a + b << std::endl; }",
      go: 'package main\nimport "fmt"\nfunc main() { var a, b int; fmt.Scan(&a, &b); fmt.Println(a + b) }',
      csharp: "using System;\nint a = int.Parse(Console.ReadLine()!);\nint b = int.Parse(Console.ReadLine()!);\nConsole.WriteLine(a + b);",
      php: '<?php $a = (int) fgets(STDIN); $b = (int) trim(fgets(STDIN)); echo $a + $b, "\\n";',
      haskell: "main :: IO ()\nmain = do\n  a <- readLn :: IO Int\n  b <- readLn :: IO Int\n  print (a + b)",
      java: "import java.util.Scanner;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner in = new Scanner(System.in);\n    System.out.println(in.nextInt() + in.nextInt());\n  }\n}",
    };
    for (const [language, code] of Object.entries(programs)) {
      it(`${language} reads the Input field`, async function () {
        this.timeout(120000);
        const widget = await mountExercise(language, { code, stdin: "20\n22\n" }, "show-input");
        const field = await until(() => part<HTMLTextAreaElement>(widget, ".stdin-field textarea"), "input field");
        assert.equal(field.value, "20\n22\n");
        await waitForLabel(widget, "Run (0)");
        run(widget);
        await waitForOutput(widget, "42", 110000);
      });
    }

    it("prolog reads user_input", async function () {
      const widget = await mountExercise(
        "prolog",
        { code: "first(C) :- get_char(C).", stdin: "xyz" },
        'show-input goal="first(C)."',
      );
      await waitForLabel(widget, "Run (0)");
      run(widget);
      await waitForOutput(widget, "C = x");
    });

    it("keeps the reader's input in the data block", async function () {
      const widget = await mountExercise("python", { code: "print(input())" }, "show-input");
      const field = await until(() => part<HTMLTextAreaElement>(widget, ".stdin-field textarea"), "input field");
      field.value = "typed";
      field.dispatchEvent(new Event("input"));
      await until(() => JSON.parse(widget.querySelector("script")!.textContent!).stdin === "typed", "saved input");
      run(widget);
      await waitForOutput(widget, "typed");
    });
  });

  describe("tests", function () {
    const pythonTests = [
      { stdin: "2 3\n", expected: "5\n", name: "Small numbers" },
      { stdin: "10 -4\n", expected: "6" },
      { stdin: "1000000 1\n", expected: "1000001", hidden: true },
    ];
    const pythonExercise = (code: string, extra = "") =>
      mountExercise(
        "python",
        { code },
        `tests='${attribute(pythonTests)}' solution="a, b = map(int, input().split())&#10;print(a + b)" points="2" ${extra}`,
        '<p slot="prompt">Read two integers and print their sum.</p>',
      );

    it("run on the program and show which passed and the first failure", async function () {
      const widget = await pythonExercise("a, b = map(int, input().split())\nprint(a + b if a < 5 else a - b)");
      assert.isTrue(widget.isTask);
      assert.include(part(widget, ".frame")!.textContent!, "2 points");
      assert.lengthOf(testStates(widget), 2, "the hidden test has no row of its own");
      assert.match(part(widget, ".hidden-tests")!.textContent!, /Hidden tests: 1, checked when you submit/);
      await runTests(widget);
      assert.deepEqual(testStates(widget), ["passed", "failed"]);
      assert.equal(status(widget), "1 of 2 tests passed");
      const failure = widget.shadowRoot!.querySelectorAll<HTMLDetailsElement>(".test-list details")[1];
      assert.isTrue(failure.open);
      assert.include(failure.textContent!, "Expected output");
      assert.equal(failure.querySelectorAll("mark").length, 2, "the differing line in expected and actual output");
      assert.match(failure.textContent!, /14/);
    });

    it("grade a standalone exercise with Check and show the model solution", async function () {
      const widget = await pythonExercise("a, b = map(int, input().split())\nprint(a + b)");
      part(widget, ".check")!.click();
      await widget.updateComplete;
      assert.equal(part(widget, ".result")?.dataset.state, "grading", "Check submits at once and grades in the background");
      await until(() => part(widget, ".result")?.dataset.state !== "grading", "result", 60000);
      assert.equal(part(widget, ".result")!.dataset.state, "correct");
      assert.include(part(widget, ".result")!.textContent!, "2 of 2");
      assert.equal(widget.signals.score.signal.get(), 1);
      assert.isTrue(widget.signals.complete.signal.get());
      assert.include(part(widget, ".solution")!.textContent!, "print(a + b)");
      assert.match(part(widget, ".hidden-tests")!.textContent!, /Hidden tests: 1 of 1 passed/);
      assert.isNotNull(part(widget, ".cm-content[aria-readonly=true]"), "locked after submitting");
      part(widget, ".retry")!.click();
      await until(() => !part(widget, ".result"), "reset feedback");
      assert.isFalse(widget.signals.complete.signal.get());
      assert.include(widget.code, "print(a + b)", "Try again keeps the program");
    });

    it("score pass-fail and partial grading", async function () {
      const partial = await pythonExercise("print(5)");
      part(partial, ".check")!.click();
      await until(() => part(partial, ".result")?.dataset.state !== "grading" && part(partial, ".result"), "result", 60000);
      assert.equal(part(partial, ".result")!.dataset.state, "partial");
      assert.closeTo(partial.signals.score.signal.get(), 1 / 3, 1e-9);
      partial.remove();
      const passFail = await pythonExercise("print(5)", 'grading-method="pass-fail"');
      part(passFail, ".check")!.click();
      await until(() => part(passFail, ".result")?.dataset.state !== "grading" && part(passFail, ".result"), "result", 60000);
      assert.equal(part(passFail, ".result")!.dataset.state, "incorrect");
      assert.equal(passFail.signals.score.signal.get(), 0);
    });

    it("count in Task Results through the shared task registry", async function () {
      const widget = await pythonExercise("a, b = map(int, input().split())\nprint(a + b)");
      const results = fakeResults();
      try {
        await until(() => results.tasks().includes(widget), "registered task");
        assert.equal(widget.maximumPoints, 2);
        assert.isFalse(widget.checkValidity(), "unanswered until the tests ran");
        widget.showRequiredWarning(true);
        await until(() => part(widget, ".unanswered"), "warning");
        await runTests(widget);
        assert.isTrue(widget.checkValidity());
        const share = widget.checkAnswer(true);
        assert.equal(share, 1);
        widget.showScore(share * widget.maximumPoints, true);
        await until(() => part(widget, ".solution"), "model solution");
        assert.isNull(part(widget, ".check"), "Task Results submits, not the exercise");
        widget.code = "print(0)";
        await widget.updateComplete;
        widget.reset();
        widget.resetFeedback();
        await widget.updateComplete;
        assert.include(widget.code, "print(a + b)", "reset restores the program as the page provided it");
        assert.isFalse(widget.checkValidity());
      } finally {
        results.remove();
      }
    });

    it("grade in Task Results in the background when the learner changed the program", async function () {
      const widget = await pythonExercise("print(0)");
      const results = fakeResults();
      try {
        await until(() => results.tasks().includes(widget), "registered task");
        assert.isFalse(widget.checkValidity(), "the program as the page provided it, without a test run");
        widget.code = "a, b = map(int, input().split())\nprint(a + b)";
        await widget.updateComplete;
        assert.isTrue(widget.checkValidity(), "a changed program counts as answered");
        widget.showScore(undefined);
        const share = widget.checkAnswer(true);
        assert.isNaN(share, "no score until the tests ran");
        widget.showScore(undefined, true);
        await widget.updateComplete;
        assert.equal(part(widget, ".result")!.dataset.state, "grading");
        await until(() => results.updates.length, "reported score", 60000);
        assert.deepEqual(results.updates, [[widget, 1]]);
        assert.equal(widget.signals.score.signal.get(), 1);
        assert.isTrue(widget.signals.complete.signal.get());
        await until(() => part(widget, ".result")?.dataset.state === "correct", "result");
        await until(() => part(widget, ".solution"), "model solution after detailed feedback");
      } finally {
        results.remove();
      }
    });

    it("cancel background grading on reset", async function () {
      const widget = await mountExercise("javascript", { code: "while (true) {}" }, `tests='${attribute([{ expected: "1" }])}'`);
      const results = fakeResults();
      try {
        await until(() => results.tasks().includes(widget), "registered task");
        widget.code = "while (true) {} // changed";
        await widget.updateComplete;
        widget.showScore(undefined);
        assert.isNaN(widget.checkAnswer(false));
        widget.showScore(undefined, true);
        await until(() => part(widget, ".stop-tests"), "running tests");
        widget.reset();
        widget.resetFeedback();
        await until(() => !part(widget, ".stop-tests") && !part(widget, ".result"), "cancelled grading");
        assert.deepEqual(results.updates, [], "no score for a cancelled run");
        assert.isFalse(widget.signals.complete.signal.get());
      } finally {
        results.remove();
      }
    });

    it("leave a cell without tests out of the registry and add one with tests", async function () {
      const widget = await mount("python", "print(1)");
      const registry = (window as any).__wwQuizTaskRegistry__;
      assert.isFalse(Boolean(registry?.tasks?.has(widget)));
      widget.setAttribute("tests", JSON.stringify([{ expected: "1" }]));
      await until(() => registry?.tasks?.has(widget), "registered");
      widget.removeAttribute("tests");
      await until(() => !registry.tasks.has(widget), "unregistered");
    });

    it("are ungraded with self-assessment or without execution", async function () {
      const widget = await mountExercise("python", { code: "print(1)" }, 'grading-method="self-assess" rubric="Uses a loop&#10;Has comments"');
      assert.isTrue(widget.isTask);
      assert.isTrue(widget.checkValidity());
      part(widget, ".check")!.click();
      await until(() => part(widget, ".rubric-checklist"), "rubric");
      const boxes = widget.shadowRoot!.querySelectorAll<HTMLInputElement>(".rubric-checklist input");
      boxes[0].click();
      await until(() => part(widget, ".result"), "self-assessment result");
      assert.equal(widget.signals.score.signal.get(), 0.5);
      widget.remove();
      const disabled = await mountExercise("python", { code: "print(1)" }, `disable-execution tests='${attribute([{ expected: "1" }])}'`);
      assert.isUndefined(disabled.checkAnswer);
      assert.isNull(part(disabled, ".tests"));
    });

    it("call JavaScript functions", async function () {
      const tests = [
        { call: "add", args: [2, 3], returns: 5 },
        { call: "add", args: [0.1, 0.2], returns: 0.3 },
        { call: "pair", args: ["a"], returns: ["a", "a"], hidden: true },
        { call: "missing", returns: 1 },
        // A function without return value does not return null.
        { call: "forgetful", returns: null },
        { call: "empty", returns: null },
      ];
      const widget = await mountExercise(
        "javascript",
        {
          code: "function add(a, b) { return a + b; }\nconst pair = (x) => [x, x];\nfunction forgetful() {}\nfunction empty() { return null; }",
        },
        `tests='${attribute(tests)}' compare="numeric"`,
      );
      await runTests(widget);
      assert.deepEqual(testStates(widget), ["passed", "passed", "failed", "failed", "passed"]);
      assert.include(part(widget, ".test-list")!.textContent!, "function 'missing' is not defined");
      assert.match(part(widget, ".test-list")!.textContent!, /Returned\s*undefined/);
    });

    it("call Python functions in new globals", async function () {
      const tests = [
        { call: "square", args: [4], returns: 16 },
        { call: "names", args: [{ a: 1, b: 2 }], returns: ["a", "b"] },
      ];
      const widget = await mountExercise(
        "python",
        { code: "def square(x):\n    return x * x\n\ndef names(d):\n    return sorted(d)" },
        `tests='${attribute(tests)}'`,
      );
      await runTests(widget);
      assert.deepEqual(testStates(widget), ["passed", "passed"]);
    });

    it("compile once and run each input in C#", async function () {
      this.timeout(120000);
      const tests = [
        { stdin: "3\n4\n", expected: "7" },
        { stdin: "-1\n1\n", expected: "0" },
      ];
      const widget = await mountExercise(
        "csharp",
        {
          code: "using System;\nint a = int.Parse(Console.ReadLine()!);\nint b = int.Parse(Console.ReadLine()!);\nConsole.WriteLine(a + b);",
        },
        `tests='${attribute(tests)}'`,
      );
      await runTests(widget, 110000);
      assert.deepEqual(testStates(widget), ["passed", "passed"]);
    });

    it("report a compile error for every test", async function () {
      const widget = await mountExercise("c", { code: "int main(void) { return x; }" }, `tests='${attribute([{ expected: "1" }])}'`);
      await runTests(widget, 110000);
      assert.deepEqual(testStates(widget), ["failed"]);
      assert.match(part(widget, ".test-list")!.textContent!, /undeclared identifier/);
    });
  });

  describe("code tests", function () {
    const cases: Record<string, { code: string; tests: object[]; states: string[] }> = {
      python: {
        code: "def add(a, b):\n    return a + b",
        tests: [
          { code: "assert add(2, 3) == 5" },
          { code: "assert add(2, 2) == 5, 'two and two'" },
          { code: "print(add(1, 1))", expected: "2" },
          { code: "print(input() * 2)", stdin: "ab\n", expected: "abab" },
        ],
        states: ["passed", "failed", "passed", "passed"],
      },
      javascript: {
        code: "function add(a, b) { return a + b; }",
        tests: [
          { code: "if (add(2, 3) !== 5) throw new Error('add');" },
          { code: "console.log(add(1, 2));", expected: "3" },
          { code: "throw new Error('nope');" },
        ],
        states: ["passed", "passed", "failed"],
      },
      typescript: {
        code: "function add(a: number, b: number): number { return a + b; }",
        tests: [{ code: "if (add(2, 3) !== 5) throw new Error('add');" }, { code: "const sum: number = add(1, 2);\nif (sum !== 4) throw new Error('sum');" }],
        states: ["passed", "failed"],
      },
      lua: { code: "function sq(x) return x * x end", tests: [{ code: "assert(sq(3) == 9)" }, { code: "assert(sq(3) == 10)" }], states: ["passed", "failed"] },
      scheme: { code: "(define (sq x) (* x x))", tests: [{ code: "(display (sq 4))", expected: "16" }], states: ["passed"] },
      shell: {
        code: "sq() { echo $(($1 * $1)); }",
        tests: [{ code: '[ "$(sq 5)" = 25 ]' }, { code: '[ "$(sq 5)" = 26 ]' }],
        states: ["passed", "failed"],
      },
      php: { code: "<?php function sq($x) { return $x * $x; } ?>", tests: [{ code: "echo sq(6);", expected: "36" }], states: ["passed"] },
      c: {
        code: "#include <stdio.h>\nint sq(int x) { return x * x; }\nint main(void) { puts(\"program\"); return 0; }",
        tests: [
          { code: "int main(void) { printf(\"%d\\n\", sq(3)); return 0; }", expected: "9" },
          { code: "int main(void) { return sq(2) == 5 ? 0 : 1; }" },
          { code: "int extra = 1;", expected: "program" },
        ],
        states: ["passed", "failed", "passed"],
      },
      cpp: {
        code: "#include <iostream>\nint sq(int x) { return x * x; }\nint main() { return 0; }",
        tests: [{ code: "int main() { std::cout << sq(4) << std::endl; return 0; }", expected: "16" }],
        states: ["passed"],
      },
      csharp: { code: "System.Console.WriteLine(1);", tests: [{ code: "x" }], states: ["failed"] },
    };
    for (const [language, { code, tests, states }] of Object.entries(cases)) {
      it(`${language} runs the program with each test's code`, async function () {
        this.timeout(120000);
        const widget = await mountExercise(language, { code }, `tests='${attribute(tests)}'`);
        assert.equal(widget.codeTestsSupported, language !== "csharp");
        await runTests(widget, 110000);
        assert.deepEqual(testStates(widget), states);
        const list = part(widget, ".test-list")!.textContent!;
        assert.include(list, "Test code");
        if (language === "python") assert.include(list, "two and two");
        if (language === "csharp") {
          assert.include(list, "C# has no code tests.");
          widget.lang = "de";
          const message = "Für C# sind keine Codetests verfügbar.";
          await until(() => part(widget, ".test-list")?.textContent?.includes("Testcode"), "German test labels");
          part(widget, ".test-button")!.click();
          await until(() => part(widget, ".test-list")?.textContent?.includes(message), "German test result");
          widget.setAttribute("contenteditable", "");
          await until(() => part(widget, ".test-code"), "exercise editor");
          assert.include(widget.shadowRoot!.textContent!, message, "German author guidance");
        }
      });
    }

    it("adds a code test in the Exercise panel", async function () {
      const widget = await mountExercise("python", { code: "x = 1" }, `tests='${attribute([{ code: "assert x == 1" }])}'`);
      widget.setAttribute("contenteditable", "");
      await until(() => part(widget, ".add-code-test"), "exercise editor");
      const code = part<HTMLTextAreaElement>(widget, ".test-code")!;
      assert.equal(code.value, "assert x == 1");
      code.value = "assert x == 2";
      code.dispatchEvent(new Event("change"));
      await until(() => (widget.tests[0] as { code: string }).code === "assert x == 2", "edited code test");
      const expected = part<HTMLTextAreaElement>(widget, ".expected-field")!;
      expected.value = "1";
      expected.dispatchEvent(new Event("change"));
      await until(() => (widget.tests[0] as { expected?: string }).expected === "1", "expected output");
      expected.value = "";
      expected.dispatchEvent(new Event("change"));
      await until(() => !("expected" in widget.tests[0]), "expected output removed");
      part(widget, ".add-code-test")!.click();
      await until(() => widget.tests.length === 2, "added code test");
      assert.deepEqual(widget.tests[1], { code: "" });
    });
  });

  describe("stopping and time limits", function () {
    it("stops a test run, which counts as not run", async function () {
      const widget = await mountExercise("javascript", { code: "while (true) {}" }, `tests='${attribute([{ expected: "1" }])}'`);
      part(widget, ".test-button")!.click();
      const stop = await until(() => part<HTMLElement>(widget, ".stop-tests"), "stop button");
      assert.isNotNull(part(widget, ".stop-button"), "Stop next to Run as well");
      stop.click();
      await until(() => /stopped/.test(status(widget)), "stopped status");
      assert.deepEqual(testStates(widget), ["pending"]);
      assert.isFalse(widget.running);
      assert.isFalse(widget.checkValidity());
    });

    it("stops a Python run and starts the interpreter again", async function () {
      const widget = await mount("python", "while True:\n    pass");
      await waitForLabel(widget, "Run (0)");
      run(widget);
      const stop = await until(() => part<HTMLElement>(widget, ".stop-button"), "stop button", 60000);
      stop.click();
      await until(() => part(widget, ".run-note"), "stopped note");
      widget.code = 'print("again")';
      await widget.updateComplete;
      run(widget);
      await waitForOutput(widget, "again", 60000);
    });

    it("fails a Python test that runs too long and keeps testing", async function () {
      this.timeout(120000);
      const tests = [{ code: "while True:\n    pass" }, { code: "assert True" }];
      const widget = await mountExercise("python", { code: "x = 1" }, `tests='${attribute(tests)}'`);
      await runTests(widget, 100000);
      assert.deepEqual(testStates(widget), ["failed", "passed"]);
      assert.include(part(widget, ".test-list")!.textContent!, "The test took too long.");
    });

    it("tests Java programs that read standard input", async function () {
      this.timeout(120000);
      const tests = [
        { stdin: "3\n4\n", expected: "7" },
        { stdin: "a b\n", expected: "2 words" },
      ];
      const code =
        "import java.io.*;\npublic class Main {\n  public static void main(String[] args) throws IOException {\n    BufferedReader in = new BufferedReader(new InputStreamReader(System.in));\n    String first = in.readLine();\n    String second = in.readLine();\n    if (second == null) System.out.println(first.split(\" \").length + \" words\");\n    else System.out.println(Integer.parseInt(first) + Integer.parseInt(second));\n  }\n}";
      const widget = await mountExercise("java", { code }, `tests='${attribute(tests)}'`);
      assert.isTrue(widget.inputSupported);
      await runTests(widget, 110000);
      assert.deepEqual(testStates(widget), ["passed", "passed"]);
    });
  });

  describe("authoring", function () {
    it("obfuscates tests and solution and edits tests", async function () {
      const tests = [{ stdin: "1\n", expected: "1" }];
      const widget = await mountExercise("python", { code: "print(input())" }, `tests='${attribute(tests)}' solution="print(input())"`);
      assert.equal(widget.getAttribute("tests"), JSON.stringify(tests));
      widget.setAttribute("contenteditable", "");
      await until(() => widget.getAttribute("tests") !== JSON.stringify(tests), "obfuscated tests");
      assert.notInclude(widget.getAttribute("tests")!, "expected");
      assert.notInclude(widget.getAttribute("solution")!, "print");
      assert.deepEqual(widget.tests, tests);
      assert.equal(widget.solution, "print(input())");
      const editor = await until(() => part<HTMLDetailsElement>(widget, ".exercise-editor"), "exercise editor");
      assert.isTrue(editor.open);
      part(widget, ".add-test")!.click();
      await until(() => widget.tests.length === 2, "added test");
      const expected = widget.shadowRoot!.querySelectorAll<HTMLTextAreaElement>(".test-editor textarea")[3];
      expected.value = "2";
      expected.dispatchEvent(new Event("change"));
      await until(() => (widget.tests[1] as { expected: string }).expected === "2", "edited test");
      part(widget, ".add-function-test")!.click();
      await until(() => widget.tests.length === 3, "function test");
      assert.deepEqual(widget.tests[2], { call: "f", args: [], returns: null });
    });

    it("adds and removes the task frame", async function () {
      const widget = await mount("python", "print(1)");
      widget.setAttribute("contenteditable", "");
      await until(() => part(widget, ".exercise-editor"), "exercise editor");
      const button = (text: string) =>
        Array.from(widget.shadowRoot!.querySelectorAll<HTMLElement>(".exercise-editor sl-button")).find((item) => item.textContent!.trim() === text)!;
      button("Add task text").click();
      button("Add hint").click();
      button("Add feedback").click();
      await until(() => widget.querySelector("webwriter-quiz-feedback"), "feedback");
      assert.deepEqual(
        Array.from(widget.children).map((child) => `${child.localName}[${child.getAttribute("slot")}]`),
        ["webwriter-quiz-hint[hint]", "p[prompt]", "script[data]", "webwriter-quiz-feedback[feedback]"],
      );
      await until(() => button("Remove hint"), "remove button");
      button("Remove hint").click();
      await until(() => !widget.querySelector("webwriter-quiz-hint"), "removed hint");
    });
  });
});

mocha.run();
