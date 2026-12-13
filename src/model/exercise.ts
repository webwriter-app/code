/** A test that runs the program with standard input and compares what it prints. */
export type OutputTest = {
    /** Standard input of the run. Default: empty. */
    stdin?: string;
    /** The output the program has to print. */
    expected: string;
    /** Prolog only: the query of this run instead of the cell's `goal`. */
    goal?: string;
    /** Learners see only whether the test passed, after submitting. */
    hidden?: boolean;
    /** A short name that learners see instead of "Test n". */
    name?: string;
};

/** A test that calls a function of the program and compares its return value (JavaScript, TypeScript, Python). */
export type FunctionTest = {
    /** The name of the function, a plain identifier. */
    call: string;
    /** The arguments, as JSON values. Default: none. */
    args?: unknown[];
    /** The value the function has to return, as a JSON value. */
    returns: unknown;
    hidden?: boolean;
    name?: string;
};

/**
 * A code test: runs the program followed by a line break and `code`, as one program, with `stdin` as standard
 * input (Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP). With `expected`, it passes when what the run
 * printed matches; without, when the run ends without an error, such as a failed `assert`.
 */
export type ScriptTest = {
    /** The test code, appended to the program. */
    code: string;
    /** Standard input of the run. Default: empty. */
    stdin?: string;
    /** The output the program and the test code have to print; without it, only errors count. */
    expected?: string;
    hidden?: boolean;
    name?: string;
};

export type CodeTest = OutputTest | FunctionTest | ScriptTest;

/** How printed output is compared with the expected output. */
export type CompareMode = "exact" | "trim" | "numeric";

/** How the test results become a score. */
export type GradingMethod = "partial" | "pass-fail" | "self-assess" | "ungraded";

/** What one test gave. `actual` is the printed output or the return value as JSON text. */
export type TestOutcome = { passed: boolean; actual?: string; error?: string };

/** What one test run printed; `failed` when it ended with an error that the output shows, such as an exception. */
export type RunOutput = { output: string; error?: string; failed?: boolean };

/** The outcome of an output or code test from what its run printed. */
export function outputOutcome(
    test: OutputTest | ScriptTest,
    run: RunOutput,
    mode: CompareMode,
    tolerance = 1e-6,
): TestOutcome {
    if (run.error) return { passed: false, actual: run.output, error: run.error };
    if (test.expected === undefined) return { passed: !run.failed, actual: run.output };
    return { passed: compareOutput(run.output, test.expected, mode, tolerance), actual: run.output };
}

/** A function name that a test may call. */
export const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

export const isFunctionTest = (test: CodeTest): test is FunctionTest => "call" in test;

export const isScriptTest = (test: CodeTest): test is ScriptTest => "code" in test && !("call" in test);

/** The program of a code test: the program, a line break and the test code. */
export const appendTestCode = (program: string, code: string) => program + "\n" + code;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether a value is plain JSON data: null, a boolean, a finite number, a string, or an array or object of them. */
export function isJsonValue(value: unknown, depth = 0): boolean {
    if (depth > 32) return false;
    if (value === null || typeof value === "boolean" || typeof value === "string") return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (Array.isArray(value)) return value.every((item) => isJsonValue(item, depth + 1));
    if (isRecord(value)) return Object.values(value).every((item) => isJsonValue(item, depth + 1));
    return false;
}

/** The valid tests of a `tests` value, in their order. Entries that are not tests are left out. */
export function parseTests(value: unknown): CodeTest[] {
    if (!Array.isArray(value)) return [];
    const tests: CodeTest[] = [];
    for (const entry of value) {
        if (!isRecord(entry)) continue;
        const common = {
            ...(entry.hidden === true ? { hidden: true } : {}),
            ...(typeof entry.name === "string" && entry.name.trim() ? { name: entry.name.trim() } : {}),
        };
        if (typeof entry.call === "string") {
            const args = entry.args ?? [];
            if (!IDENTIFIER.test(entry.call) || !Array.isArray(args) || !isJsonValue(args)) continue;
            if (!("returns" in entry) || !isJsonValue(entry.returns)) continue;
            tests.push({ call: entry.call, args, returns: entry.returns, ...common });
        } else if (typeof entry.code === "string") {
            if (entry.stdin !== undefined && typeof entry.stdin !== "string") continue;
            if (entry.expected !== undefined && typeof entry.expected !== "string") continue;
            tests.push({
                code: entry.code,
                ...(entry.stdin ? { stdin: entry.stdin } : {}),
                ...(typeof entry.expected === "string" ? { expected: entry.expected } : {}),
                ...common,
            });
        } else if (typeof entry.expected === "string") {
            if (entry.stdin !== undefined && typeof entry.stdin !== "string") continue;
            if (entry.goal !== undefined && typeof entry.goal !== "string") continue;
            tests.push({
                ...(entry.stdin ? { stdin: entry.stdin } : {}),
                expected: entry.expected,
                ...(typeof entry.goal === "string" && entry.goal.trim() ? { goal: entry.goal } : {}),
                ...common,
            });
        }
    }
    return tests;
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Line breaks as `\n`. */
const lines = (text: string) => text.replace(/\r\n?/g, "\n");

/** Output as it is compared: see `compareOutput`. */
export function normalizeOutput(text: string, mode: CompareMode) {
    const normalized = lines(text);
    if (mode === "exact") return normalized.replace(/\n$/, "");
    return normalized
        .split("\n")
        .map((line) => line.replace(/[ \t\f\v]+$/, ""))
        .join("\n")
        .replace(/^\n+|\n+$/g, "");
}

/** Whether two numbers are equal within an absolute or relative tolerance. */
export function closeTo(actual: number, expected: number, tolerance: number) {
    if (actual === expected) return true;
    const difference = Math.abs(actual - expected);
    return difference <= tolerance || difference <= tolerance * Math.abs(expected);
}

/**
 * Whether printed output matches the expected output.
 *
 * - `exact`: the same text; only line breaks (`\r\n`) and one line break at the very end are not counted.
 * - `trim`: also spaces at the ends of lines and blank lines at the start and end are not counted.
 * - `numeric`: the same words, separated by any whitespace; numbers match within `tolerance` (absolute or relative).
 */
export function compareOutput(actual: string, expected: string, mode: CompareMode, tolerance = 1e-6) {
    if (mode !== "numeric") return normalizeOutput(actual, mode) === normalizeOutput(expected, mode);
    const words = (text: string) => text.split(/\s+/).filter(Boolean);
    const got = words(actual);
    const want = words(expected);
    return (
        got.length === want.length &&
        want.every((word, index) =>
            NUMBER.test(word) && NUMBER.test(got[index])
                ? closeTo(Number(got[index]), Number(word), tolerance)
                : got[index] === word,
        )
    );
}

/** Whether a return value equals the expected JSON value. Numbers match within `tolerance` in `numeric` mode. */
export function compareValues(actual: unknown, expected: unknown, mode: CompareMode, tolerance = 1e-6): boolean {
    if (typeof actual === "number" && typeof expected === "number") {
        return mode === "numeric" ? closeTo(actual, expected, tolerance) : actual === expected;
    }
    if (Array.isArray(expected)) {
        return (
            Array.isArray(actual) &&
            actual.length === expected.length &&
            expected.every((item, index) => compareValues(actual[index], item, mode, tolerance))
        );
    }
    if (isRecord(expected)) {
        if (!isRecord(actual)) return false;
        const keys = Object.keys(expected);
        return (
            keys.length === Object.keys(actual).length &&
            keys.every((key) => key in actual && compareValues(actual[key], expected[key], mode, tolerance))
        );
    }
    return actual === expected;
}

/** The index of the first line where two outputs differ, after normalizing them as compared. */
export function firstDifferentLine(actual: string, expected: string, mode: CompareMode) {
    const normalize = (text: string) => normalizeOutput(text, mode === "numeric" ? "trim" : mode).split("\n");
    const got = normalize(actual);
    const want = normalize(expected);
    const length = Math.max(got.length, want.length);
    for (let index = 0; index < length; index++) if (got[index] !== want[index]) return index;
    return -1;
}

/** The share of the points, 0 to 1, for automatic grading; undefined without tests. */
export function gradeOutcomes(outcomes: readonly TestOutcome[], method: GradingMethod) {
    if (!outcomes.length) return undefined;
    const passed = outcomes.filter((outcome) => outcome.passed).length;
    return method === "pass-fail" ? (passed === outcomes.length ? 1 : 0) : passed / outcomes.length;
}

/** The call of a function test as learners read it, such as `add(2, 3)`. */
export const callText = (test: FunctionTest) =>
    `${test.call}(${(test.args ?? []).map((arg) => JSON.stringify(arg)).join(", ")})`;
