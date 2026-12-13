<!-- webwriter:metadata:start -->
# Code (`@webwriter/code@4.2.0`)
[License: MIT](LICENSE) · Version 4.2.0 · `npm install @webwriter/code`

Write and run code in languages such as HTML, JavaScript, Python, and Rust.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
Runnable code cells for programming lessons: readers edit a program, press Run and see its output in the page. With tests, a cell is a code exercise that checks itself and counts as a task in Task Results (`@webwriter/tasks`). There is one element per language; pick the one the lesson teaches. The program is in the data block; an exercise may also have the task frame of `@webwriter/tasks` as children (see below). Only `<webwriter-code-prolog>` also needs an attribute, `goal`, the query that Run answers.

## Writing cells

- For a fill-in exercise, write a scaffold: lock the given lines with `lockedLines` and leave the task lines open, each with a placeholder that keeps the program runnable. Here readers write the body of `square` on lines 2 and 3:

  ```html
  <webwriter-code-python>
    <script type="application/json" slot="data">{"code":"def square(n):\n    # TODO: return n times n\n    pass\n\nfor i in range(1, 4):\n    print(i, square(i))","lockedLines":[1,4,5,6]}</script>
  </webwriter-code-python>
  ```

  Number the lines by splitting `code` at each `\n`, then check every number in `lockedLines` against that list. Here: 1 `def square(n):`, 2 the comment, 3 `pass`, 4 blank, 5 `for …`, 6 `print …`.

- In SQL, create and fill the tables in locked lines and leave the query open.
- A cell without tests runs code but does not check it. To check it, add tests (see Exercises).
- Output, run counts and timings are not saved: readers see output after pressing Run, or on load with `autorun`.
- While a program runs, Stop next to Run ends it. A run also stops after 10 seconds in SQL, Lua, Prolog and Scheme, and after 2 minutes in Python, C, C++, C#, Go, PHP, Rust, Bash and Haskell. JavaScript, TypeScript, Java and WebAssembly have no limit: an endless loop runs until readers press Stop.
- Python cells share one interpreter, and so the names they define. Stopping a Python run, or one that reaches the limit, restarts that interpreter: the names that Python cells defined are gone, and the output says so. A Python test stops after 10 seconds and fails.

## Standard input

Standard input is empty unless the cell has `show-input`: then an Input field above the output holds the program's standard input, which readers can change. Its text is kept in the data block as `"stdin"`. Programs read it as usual: `input()` and `sys.stdin` in Python, `prompt()` or `readline()` (the next line, then `null`) in JavaScript and TypeScript, `io.read` and `io.lines` in Lua (formats `l`, `L`, `n`, `a` and a count), `read-line` (the next line) and `read` (a datum from the next line) in Scheme, `read`, `get_char` and the like in Prolog, `read` and pipes in Bash, `scanf`/`std::cin` in C and C++, `fmt.Scan` and `bufio` in Go, `Console.ReadLine` in C#, `fgets(STDIN)` and `php://stdin` in PHP, `std::io::stdin` in Rust, `getLine`, `readLn`, `getContents` and `interact` in Haskell, and `Scanner(System.in)`, `BufferedReader(new InputStreamReader(System.in))` and `System.in.read()` in Java. The whole input is there from the start; after it, reads get end of file. HTML, SQL and WebAssembly have no standard input.

TeaVM, which compiles Java here, has no `java.util.Scanner`, no `System.setIn` and no readable `System.in`, so Java programs are compiled with stand-ins from a package `webwriter`: `System.in` in the program's code becomes their input stream, and `java.util.Scanner`, `java.util.InputMismatchException` and `java.io.InputStreamReader` (also through `java.util.*` and `java.io.*` imports) become stand-ins with the same methods for reading text, lines and numbers (UTF-8 only). A program that declares its own class `Scanner` keeps it. Compiler messages keep the program's line numbers.

## Exercises

An exercise is a cell with a `tests` attribute, a JSON array ([schema](schemas/tests.schema.json)). Readers press Run tests to see which tests passed, with the expected and actual output of the first failure and its first differing line marked. An output test runs the program with `stdin` and compares what it prints with `expected`; a function test (JavaScript, TypeScript and Python) calls a top-level function with JSON `args` and compares its return value with `returns`; a code test runs the program followed by a line break and its `code`, as one program with `stdin`:

```html
<webwriter-code-python points="2" tests='[{"stdin":"2 3\n","expected":"5"},{"stdin":"10 -4\n","expected":"6"},{"stdin":"1000000 2345\n","expected":"1002345","hidden":true}]' solution="a, b = map(int, input().split())&#10;print(a + b)">
  <p slot="prompt">Read two whole numbers from one line of input and print their sum.</p>
  <script type="application/json" slot="data">{"code":"line = input()\n"}</script>
</webwriter-code-python>
```

- A code test such as `{"code": "assert square(3) == 9"}` checks the program with code of its own (Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++; in PHP, the test code continues in PHP mode, and an opening `<?php` is optional; in C and C++, a test code with a `main` of its own replaces the program's `main`, so that it can call the program's functions). With `expected`, it compares everything printed, the program's output included, as an output test does; without `expected`, it passes when the run ends without an error: no exception, failed assertion, compile error or failed exit. Learners see the test code unless the test is hidden, and the expected output if it has one. In other languages a code test fails with a message that the language has no code tests. Python runs it in new globals.
- `compare`: `trim` (default) ignores spaces at line ends and blank lines at the start and end; `exact` normalizes only line breaks and one final line break; `numeric` compares words separated by any whitespace and numbers within `tolerance` (default 0.000001, absolute or relative), also the numbers that function tests return. Tests compare everything the output area shows, standard error and exit messages included, so a crash fails a test.
- `"hidden": true` keeps a test's input and expected result from learners; they see after submitting how many hidden tests passed. `"name"` labels a test. In Prolog, a test's `"goal"` replaces the cell's query for that run.
- `grading-method`: `partial` (default) scores the share of tests passed, `pass-fail` all or nothing, `self-assess` the share of `rubric` lines (one criterion per line) that learners tick after submitting, and `ungraded` none. A cell is an exercise with tests, or with `self-assess` or `ungraded` and no tests. `points` (default 1), `label` (the title instead of `#n`) and `hide-scoring` work as in `@webwriter/tasks`. With `disable-execution`, tests cannot run and the exercise is ungraded.
- `solution` is the model solution's program text, which learners see after submitting (with detailed feedback in Task Results). Write the starter code in the data block as usual, with locked lines if needed.
- The task frame is that of `@webwriter/tasks`: an optional `<webwriter-quiz-hint slot="hint">`, a `<p slot="prompt">` with the task text, the data block, and an optional `<webwriter-quiz-feedback slot="feedback">` that learners see after submitting. Load `@webwriter/tasks` for the hint and feedback elements. All parts are optional.
- Alone, an exercise has a Check button: it submits at once and shows the score as soon as the tests ran on the current program, running them first if needed (meanwhile the result reads "Grading"); Try again keeps the program. With a Task Results widget, the widget grades it with the other tasks: an exercise counts as answered when its tests ran on the current program or its program differs from the one the page started with. If the tests did not run on the current program yet, they run in the background after submitting, and the exercise sends its score to Task Results when they are done. Try again, Reset (which restores the program the page started with) and removing the cell cancel that run. The `score` (0 to 1) and `complete` signals work as for tasks.
- While tests run, Stop ends them. Stopped tests count as not run: the exercise is not graded until they run again.
- Authors edit the tests, the model solution and the frame in the Exercise panel below the cell, and can run the tests on the model solution. When an author opens the document, `tests` and `solution` are obfuscated, as `@webwriter/tasks` does with solutions; plain JSON and plain text are accepted. Obfuscation keeps answers from a quick look, not from a determined reader.
- Each output test runs the program once per distinct input, and each code test once per distinct test code and input; C, C++, Go, Rust, C#, Java, PHP, Bash and Haskell compile or load once for all inputs. JavaScript and TypeScript run each test in a new worker and stop it after 10 seconds; Python runs tests in new globals, not in those the Python cells share, and stops each after 10 seconds.

## Runtimes

The first Run of a language downloads its runtime: under 150 KB for JavaScript, Lua, Scheme and Prolog, under 0.5 MB for SQL, Bash and WebAssembly, about 1 MB for TypeScript, 1.4 MB for Haskell plus each package it imports, 4 to 8 MB for Java, Python and PHP, 14 MB for C#, 22 MB for Go, 30 MB for C and C++ (one download for both) and 60 MB for Rust, from unpkg.com. HTML needs none. Runs need network access unless the document was exported as offline HTML, which embeds the runtimes of all cells without `disable-execution`, with every Haskell package; exporting Rust cells needs network access. Python packages outside the standard library, such as numpy, always come from the network.

There is no R cell. webR, the R build for the browser, ships its R binaries (R.wasm, its libraries and the file system with R's packages, about 45 MB) under the GNU GPL version 3; its JavaScript API is MIT-licensed, but its npm package `webr` puts both in one `dist` folder with no SPDX licence (`SEE LICENSE IN LICENCE.md`, a file the package names `LICENSE.md`) and has React and about 20 other runtime dependencies for its REPL. Bundling those binaries in this MIT package, or embedding them in offline HTML exports as the other runtimes are, would put every export under GPL terms (licence text and source offer). An R cell that fits would load webR at Run from unpkg like Rust, leave it out of offline exports, start webR's own worker from the cell's worker, and replace R's `readline`, `readLines("stdin")` and `scan` to read the Input field.

## Files and embedding

A `pre` element converts to a cell and back, and a source file with the language's extension (such as `.py`) can be imported or exported. An import replaces the program and clears locked lines; an export saves the program without lock markings or output.

To embed the widgets on a plain web page, serve the whole `dist` directory (including `dist/chunks` and `dist/runtime`): the entry scripts find their workers relative to themselves, and no import map is needed. A page with a Content Security Policy must allow the HTML cell's runner hash (`sandboxScriptHash` from `@webwriter/widget/sandbox`) with `'strict-dynamic'`.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script and a stylesheet. From a CDN:

```html
<link href="https://cdn.jsdelivr.net/npm/@webwriter/code/dist/widgets/webwriter-code-javascript.css" rel="stylesheet">
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/code/dist/widgets/webwriter-code-javascript.js"></script>
<webwriter-code-javascript></webwriter-code-javascript>
```

With a bundler, run `npm install @webwriter/code` and import `@webwriter/code/widgets/webwriter-code-javascript.js`.

## `WebwriterCodeJavascript` (`<webwriter-code-javascript>`)

Runnable JavaScript cell: readers edit the program, press Run and see its console output. The program runs as a plain script in a Web Worker, so it has no DOM, no `import` statements and no top-level `await`; `console.log`, `info`, `warn`, `error` and `clear` write to the output. Logged objects and arrays can be expanded in the output. An uncaught error is logged as an error line.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (JavaScript)` · `importFormats: .js, .mjs` · `exportFormats: .js` · `content: widget? p? widget?`

## `WebwriterCodeHtml` (`<webwriter-code-html>`)

Live HTML editor: readers edit an HTML page or fragment, which may include `<style>` and `<script>`, and press Run to render it below the code; add `autorun` to show it at once. Each Run renders in a fresh sandboxed frame that allows scripts and nothing else, so `alert`, pop-ups and form submission do not work. Attach event handlers with `addEventListener` in a `<script>`; inline `on…` attributes and `document.write` are not supported. Images and other files the page loads need network access unless they are data URLs. The `output` and `failed` signals stay empty and false.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.
- `preview`: The frame that shows the rendered page.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (HTML)` · `importFormats: .html, .htm` · `exportFormats: .html`

## `WebwriterCodeJava` (`<webwriter-code-java>`)

Runnable Java 21 cell (compiled with TeaVM): the program needs a `public class` with `public static void main(String[] args)`; the first `public class` in the code is the one that runs. `System.out` and `System.err` output is shown, and compiler errors are listed with line numbers. Programs read standard input with `Scanner(System.in)`, `BufferedReader(new InputStreamReader(System.in))` or `System.in.read()`. `System.err` lines are red but do not set `failed`; an uncaught exception does.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `uninsertable: true` · `label: Code (Java)` · `importFormats: .java` · `exportFormats: .java` · `content: widget? p? widget?`

## `WebwriterCodeTypescript` (`<webwriter-code-typescript>`)

Runnable TypeScript cell: the program is transpiled without type checking (syntax errors stop the run with line numbers, type errors are not reported), then runs like the JavaScript cell in a Web Worker with console output.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (TypeScript)` · `importFormats: .ts` · `exportFormats: .ts` · `content: widget? p? widget?`

## `WebwriterCodePython` (`<webwriter-code-python>`)

Runnable Python 3 cell (Pyodide): readers edit the program, press Run and see what it printed once the run ends. All Python cells on a page share one interpreter, so names defined by a cell that ran earlier stay available. Packages from Pyodide's distribution that the program imports, such as numpy, are downloaded on first use. Only standard output is shown, not `sys.stderr`; an uncaught exception adds its traceback in red after the output. `sys.exit()` and `sys.exit(0)` end the run as a success.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (Python)` · `importFormats: .py` · `exportFormats: .py` · `content: widget? p? widget?`

## `WebwriterCodeWebassembly` (`<webwriter-code-webassembly>`)

Runnable WebAssembly Text Format (WAT) cell, assembled with WABT: the module must export a function named `main` without parameters, and the output is its return value, such as `42`. The module gets no imports, so it cannot print. A `main` without a result shows `undefined`. Syntax errors are listed with line numbers.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (WebAssembly)` · `importFormats: .wat, .wast` · `exportFormats: .wat` · `content: widget? p? widget?`

## `WebwriterCodeSql` (`<webwriter-code-sql>`)

SQLite cell (sql.js) for practising SQL: every Run starts with an empty in-memory database, so the program must create and fill its tables before it queries them. Each statement that returns rows, such as `SELECT`, gets its own result table with up to 500 rows. `NULL` values are shown as `NULL` and blobs as hexadecimal `X'…'` literals.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.
- `table` (table): The first result table of the last run as `{columns, rows}` with string cells (`NULL` as "NULL"), or null when no statement is a query.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `uninsertable: true` · `label: Code (SQL)` · `importFormats: .sql` · `exportFormats: .sql` · `content: widget? p? widget?`

## `WebwriterCodeLua` (`<webwriter-code-lua>`)

Runnable Lua 5.4 cell (Wasmoon): `print` output is shown, and a program that prints nothing shows the value it returns, if any.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `uninsertable: true` · `label: Code (Lua)` · `importFormats: .lua` · `exportFormats: .lua` · `content: widget? p? widget?`

## `WebwriterCodeProlog` (`<webwriter-code-prolog>`)

Prolog cell (Tau Prolog): the program holds facts and rules, and Run answers the query in `goal`. Each solution is listed with its variable bindings (up to 100), or `false.` when there is none. The `lists` library is loaded. Text that the program writes, such as with `write/1`, appears before the answers.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `goal` | `string` | Required. The query that Run answers, as Prolog text such as `grandparent(ada, Who).`; a leading `?-` and the final period are optional. Readers can change it in the Query field. | `""` |

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `uninsertable: true` · `label: Code (Prolog)` · `importFormats: .pl, .pro` · `exportFormats: .pl` · `content: widget? p? widget?`

## `WebwriterCodeScheme` (`<webwriter-code-scheme>`)

Runnable Scheme cell (BiwaScheme): the output is what the program displays, followed by the value of its last expression.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `uninsertable: true` · `label: Code (Scheme)` · `importFormats: .scm, .ss` · `exportFormats: .scm` · `content: widget? p? widget?`

## `WebwriterCodeC` (`<webwriter-code-c>`)

Runnable C cell (Clang, compiled to WebAssembly with WASI): write a complete program with `int main(void)` and the C standard library, printing with `printf` or `puts`. Compiler errors and the output are shown as text; a nonzero exit status is reported after the output.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (C)` · `uninsertable: true` · `importFormats: .c` · `exportFormats: .c` · `content: widget? p? widget?`

## `WebwriterCodeCpp` (`<webwriter-code-cpp>`)

Runnable C++ cell (Clang, compiled to WebAssembly with WASI): write a complete program with `int main()` and the standard library, such as `iostream` and `vector`. Exceptions are disabled, so `throw` and `try` do not compile. Compiler errors and the output are shown as text; a nonzero exit status is reported after the output.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (C++)` · `uninsertable: true` · `importFormats: .cpp, .cc, .cxx` · `exportFormats: .cpp` · `content: widget? p? widget?`

## `WebwriterCodeCsharp` (`<webwriter-code-csharp>`)

Runnable C# cell (Roslyn and .NET 10 in the browser): top-level statements work, such as `Console.WriteLine("Hello");`, and `Console` output is shown. A returned exit code is ignored, so it does not set `failed`.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (C#)` · `uninsertable: true` · `importFormats: .cs` · `exportFormats: .cs` · `content: widget? p? widget?`

## `WebwriterCodePhp` (`<webwriter-code-php>`)

Runnable PHP 8.4 cell (WordPress Playground's PHP build): `echo` output is shown, followed by warnings and errors. The opening `<?php` tag is optional.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (PHP)` · `uninsertable: true` · `importFormats: .php` · `exportFormats: .php` · `content: widget? p? widget?`

## `WebwriterCodeGo` (`<webwriter-code-go>`)

Runnable Go cell (Go 1.27 compiler and linker in the browser, compiled to WASI): write `package main` with `func main()`, printing with `fmt`. Only a subset of the standard library is available. Compiler errors and the output are shown as text.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (Go)` · `uninsertable: true` · `importFormats: .go` · `exportFormats: .go` · `content: widget? p? widget?`

## `WebwriterCodeRust` (`<webwriter-code-rust>`)

Runnable Rust cell (rustc's Miri interpreter via LiveCodes): write one source file with `fn main()` that uses only the standard library; `println!` output is shown and panics are reported.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (Rust)` · `uninsertable: true` · `importFormats: .rs` · `exportFormats: .rs` · `content: widget? p? widget?`

## `WebwriterCodeShell` (`<webwriter-code-shell>`)

Runnable Bash cell (just-bash): a Bash-compatible shell with a virtual file system and common commands such as `echo`, `ls`, `grep`, `sed`, `awk` and `sort`. Each Run starts with a fresh file system; the output is stdout, then stderr, then a note about a nonzero exit status.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (Bash)` · `uninsertable: true` · `importFormats: .sh` · `exportFormats: .sh` · `content: widget? p? widget?`

## `WebwriterCodeHaskell` (`<webwriter-code-haskell>`)

Runnable Haskell cell (MicroHs): write a single `Main` module with `main :: IO ()`; its text output is shown. Optional packages such as QuickCheck, Parsec and mtl load when imported. MicroHs supports extended Haskell 2010, with gaps including Template Haskell and type families. Canvas and audio APIs are not available.

**Shared attributes:** `tests`, `solution`, `disable-execution`, `autorun`, `autocomplete`, `hide-code`, `show-input`, `showexecutiontime`, `hide-execution-count`, `grading-method`, `points`, `label`, `hide-scoring`, `rubric`, `compare`, `tolerance` (see Shared attributes).

**Data block:** The program, its locked lines and the reader's standard input.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/code@4/schemas/program.schema.json",
  "title": "Code cell program",
  "description": "A code cell's program, its locked lines and the reader's standard input. An empty block is an empty program.",
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "The source text, with \\n for line breaks. Write each < as \\u003c, as WebWriter does, so that no </script> ends the block."
    },
    "lockedLines": {
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1
      },
      "description": "One-based numbers of the lines of `code` that readers cannot edit: line 1 is the text before the first \\n, line n the text after the (n-1)th \\n, blank lines included. Numbers past the last line are ignored. Any change touching a locked line is refused, joining the next line to it included, so lock every given line (each function header too) and none of the lines readers write. Locked lines still run, and the locks move with the text when readers add or remove lines."
    },
    "stdin": {
      "type": "string",
      "description": "The text of the Input field (with the `show-input` attribute): the program's standard input at Run, which readers can change. Tests have their own input (schemas/tests.schema.json)."
    }
  }
}
```

</details>

**Signals:**
- `output` (string): The text of the last run's output, or its error messages.
- `failed` (boolean): True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`.
- `score` (number): Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded.
- `complete` (boolean): Exercises: whether the exercise was submitted.

**Properties:**
- `executionTime`: The execution time in milliseconds of the last code run.
- `executionCount`: The number of times the code has been executed.
- `results`: The results from the last code execution.
- `diagnostics`: Compilation or runtime errors from the last code execution.
- `inputSupported`: Whether programs in this language can read standard input.
- `testsSupported`: Whether the cell can have tests: all languages but HTML.
- `functionsSupported`: Whether tests can call a function of the program.
- `codeTestsSupported`: Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++.
- `isTask`: Whether the cell is an exercise that counts as a task: it has tests, or the grading method is `self-assess` or `ungraded`.
- `stdin`: The standard input of Run: the Input field's text when the cell shows it.
- `code`: The program text: `code` in the data block, or the legacy `code` attribute when the block has none.
- `lockedLines`: The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON array) when the block has none.
- `showExecutionCount`: Whether the run button displays the execution count.

**Slots:**
- `prompt`: The task text of an exercise: a `p`.
- `hint`: A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
- `feedback`: Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.

**CSS parts:**
- `editor`: The code editor.
- `output`: The area for results, console lines and tables.

**Methods:**
- `loadPre(fragment)`: Takes the program from a `pre` element (conversion). Declines when the fragment has none.
- `toPre()`: The program as a `pre` element with a `code` child (conversion).
- `importSource(file)`: Reads a source file and returns the function that replaces the program with it (import).
- `exportSource()`: The whole program as a source file with the language's extension (export), without the lock markings.
- `resetExecutionCount()`: Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer).
- `stop()`: Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python cells share). A stopped test run counts as not run.
- `runTests(solution)`: Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in workers, so the page stays responsive; `stop()` ends the run.

**Editing config:** `label: Code (Haskell)` · `uninsertable: true` · `importFormats: .hs` · `exportFormats: .hs` · `content: widget? p? widget?`

## Shared attributes
Shared by `<webwriter-code-javascript>`, `<webwriter-code-html>`, `<webwriter-code-java>`, `<webwriter-code-typescript>`, `<webwriter-code-python>`, `<webwriter-code-webassembly>`, `<webwriter-code-sql>`, `<webwriter-code-lua>`, `<webwriter-code-prolog>`, `<webwriter-code-scheme>`, `<webwriter-code-c>`, `<webwriter-code-cpp>`, `<webwriter-code-csharp>`, `<webwriter-code-php>`, `<webwriter-code-go>`, `<webwriter-code-rust>`, `<webwriter-code-shell>`, `<webwriter-code-haskell>`:

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `tests` | `CodeTest[]` | The tests of an exercise, a JSON array (schemas/tests.schema.json). An output test `{"stdin": "2 3\n", "expected": "5"}` runs the program with that standard input and compares what it prints; a function test `{"call": "add", "args": [2, 3], "returns": 5}` (JavaScript, TypeScript and Python) calls a function of the program; a code test `{"code": "assert add(2, 3) == 5"}` (Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++) runs the program followed by its code and passes when the run ends without an error, or with `expected` when it prints that. `"hidden": true` keeps a test's details from learners, and `"name"` labels it. The widget obfuscates the value when an author opens the document; plain JSON is accepted. | `[]` |
| `solution` | `string` | The model solution of an exercise, which learners see after submitting: the program text, obfuscated when an author opens the document. Plain text and a JSON string are accepted. | `""` |
| `disableExecution` (`disable-execution`) | `boolean` | Shows the program without Run and Clear Output buttons and never runs it, even with `autorun`; offline HTML then leaves out its runtime. Readers can still edit unlocked lines. | - |
| `autorun` | `boolean` | Runs the program once when the cell loads, for readers too, so its output (printed text, SQL result tables or the rendered page) shows without pressing Run. | - |
| `autocomplete` | `boolean` | The editor suggests completions while typing. | - |
| `hideCode` (`hide-code`) | `boolean` | Readers do not see the cell at all (editor, Run button and output); authors see it dimmed. | - |
| `showInput` (`show-input`) | `boolean` | Shows an Input field above the output whose text is the program's standard input at Run. Readers can change it; the text is kept in the data block as `stdin`. Not for HTML, SQL and WebAssembly. | - |
| `showexecutiontime` | `boolean` | Shows the duration of the last run in milliseconds next to the Run button. | - |
| `hideExecutionCount` (`hide-execution-count`) | `boolean` | The Run button reads "Run" instead of "Run (n)" with the number of runs. | - |
| `gradingMethod` (`grading-method`) | `"partial" \| "pass-fail" \| "self-assess" \| "ungraded"` | How an exercise is scored. `partial` (default): the share of tests passed. `pass-fail`: all points only when every test passes. `self-assess`: learners tick the `rubric` criteria after submitting. `ungraded`: submitted without a score. A cell is an exercise when it has tests, or with `self-assess` or `ungraded`. With `disable-execution`, tests cannot run and an exercise is ungraded. | `"partial"` |
| `points` | `number` | The points of an exercise (default 1). At least 0. | `1` |
| `label` | `string` | The title of an exercise; without it, the task number such as `#2`. | - |
| `hideScoring` (`hide-scoring`) | `boolean` | Hides the points of an exercise; learners still see which tests passed. | - |
| `rubric` | `string` | Self-check criteria for `grading-method="self-assess"`, one per line. The score is the share that learners tick. | - |
| `compare` | `"trim" \| "exact" \| "numeric"` | How printed output is compared with the expected output of a test. `trim` (default): spaces at the ends of lines and blank lines at the start and end do not count. `exact`: only line breaks are normalized, and one line break at the very end does not count. `numeric`: words separated by any whitespace; numbers match within `tolerance`, also the numbers that function tests return. | `"trim"` |
| `tolerance` | `number` | With `compare="numeric"`: how far a number may be from the expected one, absolute or relative (default 0.000001). At least 0. | `0.000001` |

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>Code (HTML): <code>&lt;webwriter-code-html&gt;</code></summary>

```html
<webwriter-code-html></webwriter-code-html>
```

</details>

<details>
<summary>Code (Java): <code>&lt;webwriter-code-java&gt;</code></summary>

```html
<webwriter-code-java><script type="application/json" slot="data">{"code":"public class CodeCell {\n  public static void main(String[] args) {\n    \n  }\n}"}</script></webwriter-code-java>
```

</details>

<details>
<summary>Code exercise (Python): <code>&lt;webwriter-code-python&gt;</code></summary>

```html
<webwriter-code-python tests="[{&quot;stdin&quot;:&quot;2 3\n&quot;,&quot;expected&quot;:&quot;5&quot;},{&quot;stdin&quot;:&quot;10 -4\n&quot;,&quot;expected&quot;:&quot;6&quot;},{&quot;stdin&quot;:&quot;1000000 2345\n&quot;,&quot;expected&quot;:&quot;1002345&quot;,&quot;hidden&quot;:true}]" solution="a, b = map(int, input().split())
print(a + b)"><p slot="prompt">Read two whole numbers from one line of input and print their sum.</p><script type="application/json" slot="data">{"code": "line = input()\n"}</script></webwriter-code-python>
```

</details>

<details>
<summary>Code exercise (JavaScript): <code>&lt;webwriter-code-javascript&gt;</code></summary>

```html
<webwriter-code-javascript tests="[{&quot;call&quot;:&quot;isPalindrome&quot;,&quot;args&quot;:[&quot;level&quot;],&quot;returns&quot;:true},{&quot;call&quot;:&quot;isPalindrome&quot;,&quot;args&quot;:[&quot;code&quot;],&quot;returns&quot;:false},{&quot;call&quot;:&quot;isPalindrome&quot;,&quot;args&quot;:[&quot;Anna&quot;],&quot;returns&quot;:true,&quot;hidden&quot;:true}]" solution="function isPalindrome(word) {
  const lower = word.toLowerCase();
  return lower === [...lower].reverse().join(&quot;&quot;);
}" grading-method="pass-fail"><p slot="prompt">Write a function <code>isPalindrome(word)</code> that returns whether a word reads the same backwards, ignoring upper and lower case.</p><script type="application/json" slot="data">{"code": "function isPalindrome(word) {\n  \n}"}</script></webwriter-code-javascript>
```

</details>

<details>
<summary>Code (SQL): <code>&lt;webwriter-code-sql&gt;</code></summary>

```html
<webwriter-code-sql>
  <script type="application/json" slot="data">{"code":"CREATE TABLE books (title TEXT, published INTEGER);\nINSERT INTO books VALUES\n  ('The Hobbit', 1937),\n  ('A Wizard of Earthsea', 1968),\n  ('The Left Hand of Darkness', 1969);\n\nSELECT title, published\nFROM books\nORDER BY published;"}</script>
</webwriter-code-sql>
```

</details>

<details>
<summary>Code (Lua): <code>&lt;webwriter-code-lua&gt;</code></summary>

```html
<webwriter-code-lua>
  <script type="application/json" slot="data">{"code":"local fruits = {\"apple\", \"pear\", \"plum\"}\nfor index, fruit in ipairs(fruits) do\n    print(index, fruit)\nend"}</script>
</webwriter-code-lua>
```

</details>

<details>
<summary>Code (Prolog): <code>&lt;webwriter-code-prolog&gt;</code></summary>

```html
<webwriter-code-prolog goal="grandparent(ada, Who).">
  <script type="application/json" slot="data">{"code":"parent(ada, grace).\nparent(grace, linus).\nparent(grace, alan).\n\ngrandparent(X, Y) :- parent(X, Z), parent(Z, Y)."}</script>
</webwriter-code-prolog>
```

</details>

<details>
<summary>Code (Scheme): <code>&lt;webwriter-code-scheme&gt;</code></summary>

```html
<webwriter-code-scheme>
  <script type="application/json" slot="data">{"code":"(define (square x) (* x x))\n(map square '(1 2 3 4 5))"}</script>
</webwriter-code-scheme>
```

</details>

<details>
<summary>Code (C): <code>&lt;webwriter-code-c&gt;</code></summary>

```html
<webwriter-code-c>
  <script type="application/json" slot="data">{"code": "#include \u003cstdio.h>\n\nint main(void) {\n    puts(\"Hello from C\");\n    return 0;\n}"}</script>
</webwriter-code-c>
```

</details>

<details>
<summary>Code (C++): <code>&lt;webwriter-code-cpp&gt;</code></summary>

```html
<webwriter-code-cpp>
  <script type="application/json" slot="data">{"code": "#include \u003ciostream>\n\nint main() {\n    std::cout \u003c\u003c \"Hello from C++\" \u003c\u003c std::endl;\n}"}</script>
</webwriter-code-cpp>
```

</details>

<details>
<summary>Code (C#): <code>&lt;webwriter-code-csharp&gt;</code></summary>

```html
<webwriter-code-csharp>
  <script type="application/json" slot="data">{"code": "using System;\n\nConsole.WriteLine(\"Hello from C#\");"}</script>
</webwriter-code-csharp>
```

</details>

<details>
<summary>Code (PHP): <code>&lt;webwriter-code-php&gt;</code></summary>

```html
<webwriter-code-php>
  <script type="application/json" slot="data">{"code": "\u003c?php\n\necho \"Hello from PHP\\n\";"}</script>
</webwriter-code-php>
```

</details>

<details>
<summary>Code (Go): <code>&lt;webwriter-code-go&gt;</code></summary>

```html
<webwriter-code-go>
  <script type="application/json" slot="data">{"code": "package main\n\nimport \"fmt\"\n\nfunc main() {\n    fmt.Println(\"Hello from Go\")\n}"}</script>
</webwriter-code-go>
```

</details>

<details>
<summary>Code (Rust): <code>&lt;webwriter-code-rust&gt;</code></summary>

```html
<webwriter-code-rust>
  <script type="application/json" slot="data">{"code": "fn main() {\n    println!(\"Hello from Rust\");\n}"}</script>
</webwriter-code-rust>
```

</details>

<details>
<summary>Code (Bash): <code>&lt;webwriter-code-shell&gt;</code></summary>

```html
<webwriter-code-shell>
  <script type="application/json" slot="data">{"code": "for value in Hello from Bash; do\n    printf \"%s \" \"$value\"\ndone\nprintf \"\\n\""}</script>
</webwriter-code-shell>
```

</details>

<details>
<summary>Code (Haskell): <code>&lt;webwriter-code-haskell&gt;</code></summary>

```html
<webwriter-code-haskell>
  <script type="application/json" slot="data">{"code":"main :: IO ()\nmain = print (sum (map (^ 2) [1 .. 10]))"}</script>
</webwriter-code-haskell>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: Code (HTML) (`@webwriter/code/snippets/HTML.html`), Code (Java) (`@webwriter/code/snippets/java.html`), Code exercise (Python) (`@webwriter/code/snippets/python-exercise.html`), Code exercise (JavaScript) (`@webwriter/code/snippets/javascript-exercise.html`), Code (SQL) (`@webwriter/code/snippets/sql.html`), Code (Lua) (`@webwriter/code/snippets/lua.html`), Code (Prolog) (`@webwriter/code/snippets/prolog.html`), Code (Scheme) (`@webwriter/code/snippets/scheme.html`), Code (C) (`@webwriter/code/snippets/c.html`), Code (C++) (`@webwriter/code/snippets/cpp.html`), Code (C#) (`@webwriter/code/snippets/csharp.html`), Code (PHP) (`@webwriter/code/snippets/php.html`), Code (Go) (`@webwriter/code/snippets/go.html`), Code (Rust) (`@webwriter/code/snippets/rust.html`), Code (Bash) (`@webwriter/code/snippets/shell.html`), Code (Haskell) (`@webwriter/code/snippets/haskell.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@1.16.0*
