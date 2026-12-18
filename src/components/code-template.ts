import "@webwriter/lit/shoelace.css";
import { LitElementWw, computed, signal } from "@webwriter/lit";
import { jsonData } from "@webwriter/lit/data";
import { Permissions } from "@webwriter/lit/permissions";
import { Settings } from "@webwriter/lit/settings";
import { LitElement, html, nothing } from "lit";
import type { CSSResultGroup, PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { styleMap } from "lit/directives/style-map.js";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";
import { sandboxDocument } from "@webwriter/widget/sandbox";
import { isObfuscated, obfuscate, reveal } from "@webwriter/widget/obfuscate";
import { transaction } from "@webwriter/widget/transaction";

import { style } from "./code.styles";
import { exerciseStyle } from "./exercise.styles";

// CodeMirror
import { autocompletion } from "@codemirror/autocomplete";
import type { LanguageSupport } from "@codemirror/language";
import { Compartment, EditorSelection, EditorState, Transaction } from "@codemirror/state";
import type { StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
    editingMode,
    hostUpdate,
    lineLockEffect,
    lineLockField,
    lockedLineNumbers,
    setupCodeMirror,
} from "./codemirror-setup";

// Shoelace Components
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.js";
import PlayIcon from "@tabler/icons/filled/player-play.svg";
import PlayAutoIcon from "@tabler/icons/outline/player-play.svg";
import WarningIcon from "@tabler/icons/filled/alert-triangle.svg";
import CircleCheckIcon from "@tabler/icons/filled/circle-check.svg";
import CircleXIcon from "@tabler/icons/filled/circle-x.svg";
import CircleHalfIcon from "@tabler/icons/outline/circle-half-2.svg";
import ListCheckIcon from "@tabler/icons/outline/list-check.svg";
import TestIcon from "@tabler/icons/outline/checklist.svg";
import StopIcon from "@tabler/icons/filled/player-stop.svg";

import { str, type MsgFn } from "@lit/localize";
import { localizer } from "@webwriter/lit/localize";
// @ts-ignore Lit generates JavaScript locale codes in this package.
import { sourceLocale, targetLocales } from "../../localization/generated/locale-codes.js";
import { drawerLabel } from "../../localization/localizer";
import { withRuntimeAssets, type LoadedRuntime, type RuntimeDownload } from "./runtime-download";
import type { RuntimeAsset } from "../model/runtime-assets";
import type { SerializedValue } from "../model/javascript/javascript.worker";
import type { SqlTable } from "../model/sql/sql-runtime";
import { resultText } from "../model/output-text";
import { fileNameOf, languageOf, maxSourceBytes, readSource, sourceFileAccept } from "../model/source-files";
import {
    callText,
    compareValues,
    firstDifferentLine,
    gradeOutcomes,
    isFunctionTest,
    isScriptTest,
    outputOutcome,
    parseTests,
    type CodeTest,
    type CompareMode,
    type FunctionTest,
    type GradingMethod,
    type RunOutput,
    type ScriptTest,
    type TestOutcome,
} from "../model/exercise";
import { onQuizMembersChanged, resultsOf, setQuizTaskConnected, taskGroupOf } from "../model/quiz-registry";

/**
 * What a language runner reads and writes. The widget is one for Run; a test run gets a context that
 * only collects the output.
 */
export interface RunContext {
    results: CodeResult[];
    diagnostics: Diagnostic[];
    /** Standard input of the run; undefined when the cell has none, as before standard input existed. */
    readonly stdin?: string;
    /** Prolog: the query of the run. */
    readonly goal?: string;
    /** The run is a test: Python runs it in new globals instead of those the Python cells share. */
    readonly isolated?: boolean;
    readonly ownerDocument: Document;
    readonly msg: MsgFn;
    withRuntimeAssets<T>(
        assets: readonly RuntimeAsset[],
        signal: AbortSignal,
        use: (runtime: LoadedRuntime) => Promise<T>,
    ): Promise<T>;
}

export type CodeRunner = (code: string, context: RunContext, signal: AbortSignal) => void | Promise<void>;

export type LanguageModule = {
    name: string;
    languageExtension: LanguageSupport;
    execute: CodeRunner;
    /** Whether programs can read standard input. Default: true. */
    input?: boolean;
    /** Whether the cell can have tests. Default: true. */
    tests?: boolean;
    /**
     * Code tests: the program that runs the program, then a test's code (usually `appendTestCode`). Languages
     * without it have no code tests.
     */
    appendTest?: (program: string, code: string) => string;
};

/** The input of one test run. */
export type RunInput = { stdin: string; goal?: string };

/** What one test run printed, or why it did not run; `failed` when it ended with an error that the output shows. */
export type RunCapture = RunOutput;

/** What a function test call gave. */
export type CallResult = { value?: unknown; output: string; error?: string };

/** Collects the output of a test run; runtime downloads still show on the widget. */
class CaptureContext implements RunContext {
    results: CodeResult[] = [];
    diagnostics: Diagnostic[] = [];
    readonly isolated = true;

    constructor(
        private readonly widget: Code,
        readonly stdin: string,
        readonly goal?: string,
    ) {}

    get ownerDocument() {
        return this.widget.ownerDocument;
    }

    get msg() {
        return this.widget.msg;
    }

    withRuntimeAssets<T>(assets: readonly RuntimeAsset[], signal: AbortSignal, use: (runtime: LoadedRuntime) => Promise<T>) {
        return this.widget.withRuntimeAssets(assets, signal, use);
    }

    /** What the run printed, or the compiler errors. */
    capture(): RunCapture {
        if (this.diagnostics.length) {
            return { output: "", error: this.diagnostics.map((diagnostic) => diagnostic.message).join("\n") };
        }
        const output = this.results.map(resultText).filter((text) => text !== undefined).join("\n");
        const failed = this.results.some((result) => (result as LogResult).label === "error" || (result as TextResult).failed);
        return failed ? { output, failed } : { output };
    }
}

/**
 * The state of the last test run. `key` tells whether it still belongs to the program and the tests; `stopped`
 * marks a run that was stopped before it ended, which counts as not run.
 */
type TestRun = { key: string; outcomes: (TestOutcome | undefined)[]; running: boolean; solution?: boolean; stopped?: boolean };

/** The message of an error or a rejection reason. */
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A model solution: obfuscated JSON text, plain JSON text, or the program itself. */
function revealSolution(text: string | null) {
    if (!text) return "";
    const value = reveal(text);
    return typeof value === "string" ? value : text;
}

// Text output. `failed` marks a program that ended with an error printed as output, such as an exception or exit status.
export type TextResult = { text: string; color?: string; failed?: boolean };
export type LogResult = { label: string; logs: SerializedValue[] };
/** One entry of a run's output: HTML source, text, console log lines or a SQL table. */
export type CodeResult = string | TextResult | LogResult | SqlTable;

export type Diagnostic = {
    message: string;
    start?: number;
    line?: number;
    character?: number;
};

/** What a drawer label reads from the widget: its catalog and its locale. */
type DrawerTexts = { msg: MsgFn; localize: { getLocale(): string } };
/** What the exercise settings read to tell whether they apply. */
type ExerciseState = { isTask: boolean; testsSupported: boolean; gradingMethod: string; compare: string };
/** A drawer label in the widget's language: the catalog first, the older drawer translations as a fallback. */
const drawerText = (previous: Record<string, string>, translate: (msg: MsgFn) => string) => (widget: DrawerTexts) =>
    drawerLabel(translate(widget.msg), previous, widget.localize.getLocale());

/**
 * Base class of all code cells: the program in the data block, the settings, the signals and the Run controls.
 * With tests, a cell is a code exercise that checks itself and counts as a task in Task Results.
 *
 * @data {schemas/program.schema.json} - The program, its locked lines and the reader's standard input.
 * @slot prompt - The task text of an exercise: a `p`.
 * @slot hint - A hint that learners can open: a `webwriter-quiz-hint` from @webwriter/tasks.
 * @slot feedback - Feedback shown after submitting: a `webwriter-quiz-feedback` from @webwriter/tasks.
 */
export abstract class Code extends Settings(LitElementWw, {
    /** Shows the program without Run and Clear Output buttons and never runs it, even with `autorun`; offline HTML then leaves out its runtime. Readers can still edit unlocked lines. */
    disableExecution: {
        type: "checkbox",
        attribute: "disable-execution",
        label: drawerText({ en: "Disable code execution", de: "Codeausführung deaktivieren" }, (msg) => msg("Disable code execution")),
    },
    /** Runs the program once when the cell loads, for readers too, so its output (printed text, SQL result tables or the rendered page) shows without pressing Run. */
    autoRun: {
        type: "checkbox",
        attribute: "autorun",
        label: drawerText({ en: "Run on load", de: "Beim Laden ausführen" }, (msg) => msg("Run on load")),
    },
    /** The editor suggests completions while typing. */
    autocomplete: {
        type: "checkbox",
        attribute: "autocomplete",
        label: drawerText({ en: "Autocompletion", de: "Autovervollständigung" }, (msg) => msg("Autocompletion")),
    },
    /** Readers do not see the cell at all (editor, Run button and output); authors see it dimmed. */
    hideCode: {
        type: "checkbox",
        attribute: "hide-code",
        label: drawerText({ en: "Hide code", de: "Code ausblenden" }, (msg) => msg("Hide code")),
    },
    /** Shows an Input field above the output whose text is the program's standard input at Run. Readers can change it; the text is kept in the data block as `stdin`. Not for HTML, SQL and WebAssembly. */
    showInput: {
        type: "checkbox",
        attribute: "show-input",
        label: drawerText({ en: "Input field", de: "Eingabefeld" }, (msg) => msg("Input field")),
        disabled: (widget: { inputSupported: boolean }) => !widget.inputSupported,
    },
    /** Shows the duration of the last run in milliseconds next to the Run button. */
    showExecutionTime: {
        type: "checkbox",
        attribute: "showexecutiontime",
        label: drawerText({ en: "Show execution time", de: "Ausführungszeit anzeigen" }, (msg) => msg("Show execution time")),
    },
    /** The Run button reads "Run" instead of "Run (n)" with the number of runs. */
    hideExecutionCount: {
        type: "checkbox",
        attribute: "hide-execution-count",
        label: drawerText({ en: "Hide execution count", de: "Anzahl der Ausführungen ausblenden" }, (msg) => msg("Hide execution count")),
    },
    /**
     * How an exercise is scored. `partial` (default): the share of tests passed. `pass-fail`: all points only when
     * every test passes. `self-assess`: learners tick the `rubric` criteria after submitting. `ungraded`: submitted
     * without a score. A cell is an exercise when it has tests, or with `self-assess` or `ungraded`. With
     * `disable-execution`, tests cannot run and an exercise is ungraded.
     */
    gradingMethod: {
        type: "select",
        attribute: "grading-method",
        default: "partial",
        label: drawerText({ en: "Grading method", de: "Bewertung" }, (msg) => msg("Grading method")),
        options: [
            { value: "partial", label: drawerText({ en: "Share of tests passed", de: "Anteil bestandener Tests" }, (msg) => msg("Share of tests passed")) },
            { value: "pass-fail", label: drawerText({ en: "All tests must pass", de: "Alle Tests müssen bestehen" }, (msg) => msg("All tests must pass")) },
            { value: "self-assess", label: drawerText({ en: "Self-assessment", de: "Selbsteinschätzung" }, (msg) => msg("Self-assessment")) },
            { value: "ungraded", label: drawerText({ en: "Ungraded", de: "Unbewertet" }, (msg) => msg("Ungraded")) },
        ],
        disabled: (widget: ExerciseState) => !widget.testsSupported,
    },
    /** The points of an exercise (default 1). */
    points: {
        type: "number",
        attribute: "points",
        default: 1,
        min: 0,
        label: drawerText({ en: "Points", de: "Punkte" }, (msg) => msg("Points")),
        disabled: (widget: ExerciseState) => !widget.isTask,
    },
    /** The title of an exercise; without it, the task number such as `#2`. */
    label: {
        type: "text",
        attribute: "label",
        label: drawerText({ en: "Title", de: "Titel" }, (msg) => msg("Title")),
        disabled: (widget: ExerciseState) => !widget.isTask,
    },
    /** Hides the points of an exercise; learners still see which tests passed. */
    hideScoring: {
        type: "checkbox",
        attribute: "hide-scoring",
        label: drawerText({ en: "Hide points", de: "Punkte ausblenden" }, (msg) => msg("Hide points")),
        disabled: (widget: ExerciseState) => !widget.isTask,
    },
    /** Self-check criteria for `grading-method="self-assess"`, one per line. The score is the share that learners tick. */
    rubric: {
        type: "textarea",
        attribute: "rubric",
        label: drawerText({ en: "Self-check criteria", de: "Kriterien zur Selbstkontrolle" }, (msg) => msg("Self-check criteria")),
        disabled: (widget: ExerciseState) => widget.gradingMethod !== "self-assess",
    },
    /**
     * How printed output is compared with the expected output of a test. `trim` (default): spaces at the ends of
     * lines and blank lines at the start and end do not count. `exact`: only line breaks are normalized, and one
     * line break at the very end does not count. `numeric`: words separated by any whitespace; numbers match within
     * `tolerance`, also the numbers that function tests return.
     */
    compare: {
        type: "select",
        attribute: "compare",
        default: "trim",
        label: drawerText({ en: "Compare output", de: "Ausgabe vergleichen" }, (msg) => msg("Compare output")),
        options: [
            { value: "trim", label: drawerText({ en: "Ignore surrounding whitespace", de: "Leerraum am Rand ignorieren" }, (msg) => msg("Ignore surrounding whitespace")) },
            { value: "exact", label: drawerText({ en: "Exact text", de: "Genauer Text" }, (msg) => msg("Exact text")) },
            { value: "numeric", label: drawerText({ en: "Numbers with tolerance", de: "Zahlen mit Toleranz" }, (msg) => msg("Numbers with tolerance")) },
        ],
        disabled: (widget: ExerciseState) => !widget.isTask,
    },
    /** With `compare="numeric"`: how far a number may be from the expected one, absolute or relative (default 0.000001). */
    tolerance: {
        type: "number",
        attribute: "tolerance",
        default: 0.000001,
        min: 0,
        label: drawerText({ en: "Tolerance", de: "Toleranz" }, (msg) => msg("Tolerance")),
        disabled: (widget: ExerciseState) => widget.compare !== "numeric",
    },
}) {
    static styles: CSSResultGroup = [style, exerciseStyle];

    /** @internal */
    static get scopedElements() {
        return {
            "sl-button": SlButton,
            "sl-icon": SlIcon,
        };
    }

    /** @internal */
    static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };

    static conversions = { pre: { from: "loadPre", to: "toPre" } };
    get options() {
        const {
            disableExecution, autoRun, showInput,
            autocomplete, hideCode,
            showExecutionTime, hideExecutionCount,
            gradingMethod, points, label, hideScoring, rubric, compare, tolerance,
        } = this.settingsCore.editorOptions();
        return {
            importSource: { type: "file" as const, accept: sourceFileAccept(languageOf(this.localName)), label: { _: "Import source", de: "Quelltext importieren" } },
            exportSource: { type: "button" as const, label: { _: "Export source", de: "Quelltext exportieren" } },
            execution: {
                label: drawerLabel(this.msg("Execution"), { en: "Execution", de: "Ausführung" }, this.localize.getLocale()),
                controls: {
                    disableExecution,
                    autoRun,
                    showInput,
                },
            },
            editor: {
                label: { _: this.msg("Editor") },
                controls: {
                    autocomplete,
                    hideCode,
                },
            },
            results: {
                label: drawerLabel(this.msg("Results"), { en: "Results", de: "Ergebnisse" }, this.localize.getLocale()),
                controls: {
                    showExecutionTime,
                    hideExecutionCount,
                    resetExecutionCount: {
                        type: "button" as const,
                        label: drawerLabel(this.msg("Reset execution count"), { en: "Reset execution count", de: "Anzahl der Ausführungen zurücksetzen" }, this.localize.getLocale()),
                    },
                },
            },
            exercise: {
                label: drawerLabel(this.msg("Exercise"), { en: "Exercise", de: "Übung" }, this.localize.getLocale()),
                controls: {
                    gradingMethod,
                    points,
                    label,
                    hideScoring,
                    rubric,
                    compare,
                    tolerance,
                },
            },
        };
    }

    protected localize = localizer(this, {
        sourceLocale,
        targetLocales,
        load: (locale) => import(`../../localization/generated/${locale}.ts`),
        drawer: true,
    });
    readonly msg = this.localize.msg;

    #permissions = new Permissions(this);
    #output = signal("");
    #failed = signal(false);
    #score = signal(0);
    #complete = signal(false);

    #outputSignal = computed(() => this.#output.get());
    #failedSignal = computed(() => this.#failed.get());
    #scoreSignal = computed(() => this.#score.get());
    #completeSignal = computed(() => this.#complete.get());

    get signals() {
        return {
            /** The text of the last run's output, or its error messages. */
            output: { signal: this.#outputSignal, shape: "string", label: "Output" },
            /** True when the last run did not compile or start, threw an uncaught exception, exited with a nonzero status or, in JavaScript and TypeScript, called `console.error`. */
            failed: { signal: this.#failedSignal, shape: "boolean", label: "Failed" },
            /** Exercises: the share of the points reached, 0 to 1; 0 until submitted and when ungraded. */
            score: { signal: this.#scoreSignal, shape: "number", label: "Score" },
            /** Exercises: whether the exercise was submitted. */
            complete: { signal: this.#completeSignal, shape: "boolean", label: "Submitted" },
        };
    }
    #program = jsonData<{ code?: string; lockedLines?: number[]; stdin?: string }>(this, { defaults: {} });

    /**
     * The tests of an exercise, a JSON array (schemas/tests.schema.json). An output test `{"stdin": "2 3\n",
     * "expected": "5"}` runs the program with that standard input and compares what it prints; a function test
     * `{"call": "add", "args": [2, 3], "returns": 5}` (JavaScript, TypeScript and Python) calls a function of the
     * program; a code test `{"code": "assert add(2, 3) == 5"}` (Python, JavaScript, TypeScript, Lua, Scheme, Bash and
     * PHP) runs the program followed by its code and passes when the run ends without an error, or with `expected`
     * when it prints that. `"hidden": true` keeps a test's details from learners, and `"name"` labels it. The widget
     * obfuscates the value when an author opens the document; plain JSON is accepted.
     */
    @property({ attribute: "tests", converter: { fromAttribute: (text: string | null) => parseTests(reveal(text)) } })
    accessor tests: CodeTest[] = [];

    /**
     * The model solution of an exercise, which learners see after submitting: the program text, obfuscated when an
     * author opens the document. Plain text and a JSON string are accepted.
     */
    @property({ attribute: "solution", converter: { fromAttribute: revealSolution } })
    accessor solution = "";

    /** The execution time in milliseconds of the last code run. */
    @state()
    accessor executionTime: number = 0;

    /** The number of times the code has been executed. */
    @state()
    accessor executionCount = 0;

    @state()
    private accessor running = false;

    /** The last Run or test run was stopped (Stop or a time limit of the runtime). */
    @state()
    private accessor stopped = false;

    /** Submitted: the tests run in the background and the score follows. */
    @state()
    private accessor grading = false;

    @state()
    private accessor runtimeDownload: RuntimeDownload | undefined;

    @state()
    private accessor runtimeError = "";

    /** The results from the last code execution. */
    @state()
    accessor results: CodeResult[] = [];

    /** Compilation or runtime errors from the last code execution. */
    @state()
    accessor diagnostics: Diagnostic[] = [];

    @query(".editor")
    private accessor editorPane!: HTMLDivElement;

    @state()
    private accessor testRun: TestRun | undefined;

    /** The exercise was submitted: the program is locked and the result shows. */
    @state()
    private accessor submitted = false;

    /** The points reached, or undefined without a score. */
    @state()
    private accessor taskScore: number | undefined;

    /** Learners see the model solution after submitting (with detailed feedback). */
    @state()
    private accessor revealSolution = false;

    @state()
    private accessor requiredWarning = false;

    @state()
    private accessor checkedRubric = new Set<number>();

    /** Whether programs in this language can read standard input. */
    get inputSupported() {
        return this.languageModule.input !== false;
    }

    /** Whether the cell can have tests: all languages but HTML. */
    get testsSupported() {
        return this.languageModule.tests !== false;
    }

    /** Whether tests can call a function of the program. */
    get functionsSupported() {
        return typeof this.callFunction === "function";
    }

    /** Whether the cell can have code tests: Python, JavaScript, TypeScript, Lua, Scheme, Bash, PHP, C and C++. */
    get codeTestsSupported() {
        return typeof this.languageModule.appendTest === "function";
    }

    /**
     * Whether the cell is an exercise that counts as a task: it has tests, or the grading method is
     * `self-assess` or `ungraded`.
     */
    get isTask() {
        if (!this.testsSupported) return false;
        return this.tests.length > 0 || this.gradingMethod === "self-assess" || this.gradingMethod === "ungraded";
    }

    /** The grading method that applies: without tests, or when tests cannot run, automatic grading is off. */
    private get effectiveGrading(): GradingMethod {
        const method = this.gradingMethod as GradingMethod;
        if (method === "self-assess" || method === "ungraded") return method;
        return this.tests.length && !this.disableExecution ? method : "ungraded";
    }

    private get gradesAutomatically() {
        const method = this.effectiveGrading;
        return method === "partial" || method === "pass-fail";
    }

    /** The standard input of Run: the Input field's text when the cell shows it. */
    get stdin(): string | undefined {
        if (!this.showInput || !this.inputSupported) return undefined;
        const { stdin } = this.#program.get();
        return typeof stdin === "string" ? stdin : "";
    }

    private set input(stdin: string) {
        if (stdin !== this.stdin) this.#program.set({ stdin });
    }

    /** The program text: `code` in the data block, or the legacy `code` attribute when the block has none. */
    get code() {
        const { code } = this.#program.get();
        return typeof code === "string" ? code : (this.getAttribute("code") ?? "");
    }

    set code(code: string) {
        if (code !== this.code) this.#program.set({ code });
    }

    /**
     * The lines readers cannot edit: `lockedLines` in the data block, or the legacy `lockedlines` attribute (a JSON
     * array) when the block has none.
     */
    get lockedLines(): number[] {
        const { lockedLines } = this.#program.get();
        const lines = lockedLines ?? this.legacyLockedLines();
        return Array.isArray(lines) ? lines.filter((line) => Number.isSafeInteger(line) && line > 0) : [];
    }

    set lockedLines(lockedLines: number[]) {
        if (JSON.stringify(lockedLines) !== JSON.stringify(this.lockedLines)) {
            this.#program.set({ lockedLines });
        }
    }

    private legacyLockedLines(): unknown {
        try {
            return JSON.parse(this.getAttribute("lockedlines") ?? "[]");
        } catch {
            return [];
        }
    }

    /** Whether the run button displays the execution count. */
    get showExecutionCount() {
        return !this.hideExecutionCount;
    }

    set showExecutionCount(value: boolean) {
        this.hideExecutionCount = !value;
    }

    /** Calls a function of the program for a function test. Languages with function tests define it. */
    protected callFunction?(code: string, name: string, args: unknown[], signal: AbortSignal): Promise<CallResult>;

    private codeMirror?: EditorView;
    private readOnly = new Compartment();
    private starter?: { code: string; lockedLines: number[]; stdin?: string };
    private registered = false;
    private stopMembers?: () => void;
    private childObserver = new MutationObserver(() => this.requestUpdate());
    private readonly languageModule: LanguageModule;
    private connection = new AbortController();
    /** Stops the current Run or test run. */
    private runControl?: AbortController;
    /** The current Run or test run, until it ends. */
    private activeRun?: Promise<void>;
    /** The current test run: the program it checks, and whether it checks the model solution. */
    private pendingTests?: { key: string; solution: boolean; done: Promise<void> };
    /** Whether learners see the model solution once background grading ends. */
    private gradeDetailed = false;
    private hasAutoRun = false;
    private runProgram?: string;
    private editableMode = false;
    private programObserver = new MutationObserver(() => this.requestUpdate());
    private autocompletion = new Compartment();
    private editMode = new Compartment();

    constructor(languageModule: LanguageModule) {
        super();
        this.languageModule = languageModule;
    }

    connectedCallback() {
        super.connectedCallback();
        this.connection = new AbortController();
        this.programObserver.observe(this, { attributes: true, attributeFilter: ["code", "lockedlines", "style"] });
        this.childObserver.observe(this, { childList: true, attributes: true, attributeFilter: ["slot"], subtree: false });
        this.stopMembers = onQuizMembersChanged(() => {
            if (this.registered) this.requestUpdate();
        });
        this.requestUpdate();
    }

    disconnectedCallback() {
        this.programObserver.disconnect();
        this.childObserver.disconnect();
        this.stopMembers?.();
        this.registered = false;
        setQuizTaskConnected(this, false);
        this.connection.abort();
        this.grading = false;
        this.codeMirror?.destroy();
        this.codeMirror = undefined;
        this.running = false;
        this.runtimeDownload = undefined;
        super.disconnectedCallback();
    }

    protected willUpdate(changed: PropertyValues) {
        super.willUpdate(changed);
        if (changed.has("results") || changed.has("diagnostics") || changed.has("runtimeError")) this.publishOutput();
        // Only exercises are tasks; a Task Results widget does not count other cells.
        const task = this.isConnected && this.isTask;
        if (task !== this.registered) {
            this.registered = task;
            setQuizTaskConnected(this, task);
        }
    }

    private publishOutput() {
        const errors = [this.runtimeError, ...this.diagnostics.map((diagnostic) => diagnostic.message)].filter(Boolean);
        const lines = errors.length
            ? errors
            : this.results.map(resultText).filter((text) => text !== undefined);
        this.#output.set(lines.join("\n"));
        // A JavaScript run reports an uncaught error as a console line of level "error"; other runtimes
        // mark the output of an uncaught exception or a nonzero exit status.
        this.#failed.set(
            errors.length > 0 ||
                this.results.some((result) => (result as LogResult).label === "error" || (result as TextResult).failed),
        );
    }

    protected updated(changed: PropertyValues) {
        if (!this.isConnected) return;
        if (!this.codeMirror) {
            this.editableMode = this.#permissions.editing;
            this.codeMirror = setupCodeMirror(
                this.editorSource(),
                this.editorPane,
                () => this.#permissions.editing,
                [
                    this.languageModule.languageExtension,
                    this.readOnly.of(EditorState.readOnly.of(this.submitted)),
                    this.editMode.of(editingMode(this.editableMode)),
                    this.autocompletion.of(this.autocomplete ? autocompletion() : []),
                    EditorView.contentAttributes.of({
                        tabindex: "0",
                        "aria-label": this.languageModule.name + " " + this.msg("Editor"),
                        "aria-description": this.msg("Press Escape, then Tab to leave the editor."),
                    }),
                    EditorView.updateListener.of((update) => {
                        if (update.transactions.some((tr) => tr.annotation(hostUpdate))) return;
                        if (update.docChanged) {
                            // If a host update has arrived but has not rendered yet,
                            // leave the authored program in place for syncProgram.
                            if (update.startState.doc.toString() !== this.editorSource()) {
                                this.requestUpdate();
                                return;
                            }
                            this.code = update.state.doc.toString();
                        }
                        if (
                            update.docChanged ||
                            update.transactions.some((tr) => tr.effects.some((effect) => effect.is(lineLockEffect)))
                        ) {
                            this.lockedLines = lockedLineNumbers(update.state);
                        }
                    }),
                ],
                () => this.msg("This section of code is locked and cannot be edited"),
            );
        }

        const view = this.codeMirror;
        if (!this.#permissions.editing) this.starter ??= { code: this.code, lockedLines: this.lockedLines, stdin: this.#program.get().stdin };
        if (changed.has("submitted")) {
            view.dispatch({ effects: this.readOnly.reconfigure(EditorState.readOnly.of(this.submitted)) });
        }
        if (this.#permissions.editing) this.editExercise();
        if (this.editableMode !== this.#permissions.editing) {
            this.editableMode = this.#permissions.editing;
            view.dispatch({ effects: this.editMode.reconfigure(editingMode(this.editableMode)) });
        }
        if (changed.has("autocomplete")) {
            view.dispatch({ effects: this.autocompletion.reconfigure(this.autocomplete ? autocompletion() : []) });
        }

        this.syncProgram(view);

        if (!this.hasAutoRun) {
            this.hasAutoRun = true;
            if (this.autoRun) void this.runCode();
        }
    }

    /** @internal */
    withRuntimeAssets<T>(
        assets: readonly RuntimeAsset[],
        signal: AbortSignal,
        use: (runtime: LoadedRuntime) => Promise<T>,
    ) {
        return withRuntimeAssets(
            assets,
            this.ownerDocument,
            signal,
            (download) => {
                this.runtimeDownload = download;
            },
            use,
        );
    }

    /** Takes the program from a `pre` element (conversion). Declines when the fragment has none. */
    loadPre(fragment: DocumentFragment) {
        const pre = fragment.querySelector("pre");
        if (!pre) return false;
        this.applySource(pre.textContent ?? "");
    }

    /** The program as a `pre` element with a `code` child (conversion). */
    toPre() {
        const pre = this.ownerDocument.createElement("pre");
        const code = pre.appendChild(this.ownerDocument.createElement("code"));
        code.className = "language-" + languageOf(this.localName);
        code.textContent = this.editorSource();
        return pre;
    }

    /** Reads a source file and returns the function that replaces the program with it (import). */
    async importSource([file]: File[]) {
        const text = file.size > maxSourceBytes ? undefined : readSource(new Uint8Array(await file.arrayBuffer()));
        if (text === undefined) throw new Error(this.msg("The file is not a text file, or it is larger than 1 MB."));
        return () => this.applySource(text);
    }

    /** The whole program as a source file with the language's extension (export), without the lock markings. */
    exportSource() {
        const code = this.editorSource();
        return new File([code], fileNameOf(languageOf(this.localName), code), { type: "text/plain" });
    }

    private applySource(text: string) {
        this.code = text;
        this.lockedLines = [];
    }

    /** Sets the run count on the Run button back to 0 (the Reset execution count action of the drawer). */
    resetExecutionCount() {
        this.executionCount = 0;
    }

    /** A signal for a new run: it aborts when the cell leaves the document and on Stop. */
    private beginRun() {
        const control = (this.runControl = new AbortController());
        return { control, connection: this.connection.signal, signal: AbortSignal.any([this.connection.signal, control.signal]) };
    }

    /**
     * Stops the current Run or test run: the runtime's worker ends (in Python, the interpreter that the Python
     * cells share). A stopped test run counts as not run.
     */
    stop() {
        if (this.running) this.runControl?.abort(new DOMException("Stopped", "AbortError"));
    }

    protected runCode() {
        if (!this.isConnected || this.disableExecution || this.running) return Promise.resolve();
        const done = this.runProgramOnce();
        this.activeRun = done;
        return done;
    }

    private async runProgramOnce() {
        const { control, connection, signal } = this.beginRun();
        const code = (this.runProgram = this.code);
        this.running = true;
        this.stopped = false;
        this.results = [];
        this.diagnostics = [];
        this.runtimeError = "";
        this.executionCount++;
        const start = performance.now();

        try {
            await this.languageModule.execute(code, this, signal);
        } catch (error) {
            if (!signal.aborted) this.runtimeError = errorText(error);
        } finally {
            if (!connection.aborted) {
                this.executionTime = performance.now() - start;
                this.stopped = control.signal.aborted;
                this.running = false;
            }
        }
    }


    //#region Exercise

    /** Tests and settings that the result of a test run depends on, with the program. */
    private testKey(code: string) {
        return JSON.stringify([code, this.tests, this.compare, this.tolerance, this.goalOf()]);
    }

    private goalOf() {
        return (this as { goal?: string }).goal;
    }

    /** Whether the last test run belongs to the current program and tests. */
    private get hasCurrentTestRun() {
        const run = this.testRun;
        return Boolean(run && !run.running && !run.solution && !run.stopped && run.key === this.testKey(this.code));
    }

    /** Whether learners changed the program from the one the page started with. */
    private get programChanged() {
        return Boolean(this.starter && this.code !== this.starter.code);
    }

    /** Runs the program once per input and collects what each run printed. Compiled languages override it to compile once. */
    protected async runInputs(code: string, inputs: RunInput[], signal: AbortSignal): Promise<RunCapture[]> {
        const captures: RunCapture[] = [];
        for (const { stdin, goal } of inputs) {
            const context = new CaptureContext(this, stdin, goal);
            try {
                await this.languageModule.execute(code, context, signal);
                captures.push(context.capture());
            } catch (error) {
                signal.throwIfAborted();
                const { output } = context.capture();
                captures.push({ output, error: errorText(error) });
            }
        }
        return captures;
    }

    /**
     * Runs the tests on the program, or with `solution` on the model solution (authors). The runtimes run in
     * workers, so the page stays responsive; `stop()` ends the run.
     */
    async runTests(solution = false) {
        if (!this.isConnected || this.disableExecution || this.running || !this.tests.length) return;
        const done = this.testProgram(solution);
        const pending = (this.pendingTests = { key: this.testKey(this.code), solution, done });
        this.activeRun = done;
        try {
            await done;
        } finally {
            if (this.pendingTests === pending) this.pendingTests = undefined;
        }
    }

    private async testProgram(solution: boolean) {
        const program = solution ? this.solution : this.code;
        const tests = this.tests;
        const key = this.testKey(this.code);
        const { control, connection, signal } = this.beginRun();
        const outcomes: (TestOutcome | undefined)[] = tests.map(() => undefined);
        this.testRun = { key, outcomes, running: true, solution };
        this.running = true;
        this.stopped = false;
        this.requiredWarning = false;
        const mode = this.compare as CompareMode;
        const tolerance = this.tolerance;
        const update = () => {
            if (!signal.aborted) this.testRun = { key, outcomes: [...outcomes], running: true, solution };
        };
        try {
            // Output and code tests: one run per program (the program, or the program and a test's code) and
            // distinct input, since runs with the same program and input print the same.
            const runs = new Map<string, Map<string, RunInput>>();
            const places = tests.map((test, index) => {
                if (isFunctionTest(test)) return undefined;
                let source = program;
                if (isScriptTest(test)) {
                    const append = this.languageModule.appendTest;
                    if (!append) {
                        outcomes[index] = { passed: false, error: this.msg(str`${this.languageModule.name} has no code tests.`) };
                        return undefined;
                    }
                    source = append(program, test.code);
                }
                const input: RunInput = { stdin: this.inputSupported ? (test.stdin ?? "") : "" };
                if (!isScriptTest(test) && test.goal) input.goal = test.goal;
                const inputKey = JSON.stringify([input.stdin, input.goal]);
                const inputs = runs.get(source) ?? new Map<string, RunInput>();
                runs.set(source, inputs.set(inputKey, input));
                return { source, inputKey };
            });
            for (const [source, inputs] of runs) {
                let captures: RunCapture[];
                try {
                    captures = await this.runInputs(source, [...inputs.values()], signal);
                } catch (error) {
                    signal.throwIfAborted();
                    const message = errorText(error);
                    captures = [...inputs.values()].map(() => ({ output: "", error: message }));
                }
                const byKey = new Map([...inputs.keys()].map((inputKey, index) => [inputKey, captures[index]]));
                tests.forEach((test, index) => {
                    const place = places[index];
                    const capture = place?.source === source ? byKey.get(place.inputKey) : undefined;
                    if (capture && !isFunctionTest(test)) outcomes[index] = outputOutcome(test, capture, mode, tolerance);
                });
                update();
            }
            for (const [index, test] of tests.entries()) {
                if (!isFunctionTest(test)) continue;
                outcomes[index] = await this.runFunctionTest(program, test, mode, tolerance, signal);
                update();
            }
        } catch (error) {
            if (!signal.aborted) {
                const message = errorText(error);
                outcomes.forEach((outcome, index) => (outcomes[index] = outcome ?? { passed: false, error: message }));
            }
        } finally {
            if (!connection.aborted) {
                const stopped = control.signal.aborted;
                this.testRun = stopped
                    ? { key, outcomes: tests.map(() => undefined), running: false, solution, stopped }
                    : { key, outcomes, running: false, solution };
                this.stopped = stopped;
                this.running = false;
            }
        }
    }

    private async runFunctionTest(
        code: string,
        test: FunctionTest,
        mode: CompareMode,
        tolerance: number,
        signal: AbortSignal,
    ): Promise<TestOutcome> {
        if (!this.callFunction) {
            return { passed: false, error: this.msg(str`${this.languageModule.name} has no function tests.`) };
        }
        try {
            const { value, error } = await this.callFunction(code, test.call, test.args ?? [], signal);
            if (error !== undefined) return { passed: false, error };
            return {
                passed: compareValues(value, test.returns, mode, tolerance),
                actual: value === undefined ? "undefined" : JSON.stringify(value),
            };
        } catch (error) {
            signal.throwIfAborted();
            return { passed: false, error: error instanceof Error ? error.message : String(error) };
        }
    }

    /**
     * @internal Task Results: the exercise is answered when its tests ran on the current program, or when learners
     * changed the program; then submitting runs the tests.
     */
    checkValidity() {
        return !this.gradesAutomatically || this.hasCurrentTestRun || this.programChanged;
    }

    /**
     * @internal Task Results and Check: the share of the points, 0 to 1. Undefined when ungraded. When the tests
     * did not run on the current program, it starts them in the background and returns NaN (no score yet); the
     * score follows with `showScore` and the Task Results widget's `updateTaskScore`.
     */
    get checkAnswer(): ((detailedFeedback: boolean) => number) | undefined {
        const method = this.effectiveGrading;
        if (method === "ungraded") return undefined;
        if (method === "self-assess") {
            return (detailedFeedback: boolean) => {
                this.revealSolution = detailedFeedback;
                return this.rubricShare ?? Number.NaN;
            };
        }
        return (detailedFeedback: boolean) => {
            this.revealSolution = detailedFeedback;
            if (!this.hasCurrentTestRun) {
                void this.gradeInBackground(detailedFeedback);
                return Number.NaN;
            }
            return this.testShare(method);
        };
    }

    /** The share of the points that the last test run reached. */
    private testShare(method: GradingMethod) {
        const outcomes = this.hasCurrentTestRun ? (this.testRun?.outcomes ?? []) : [];
        return gradeOutcomes(outcomes.map((outcome) => outcome ?? { passed: false }), method) ?? 0;
    }

    /**
     * Submitted without a current test run: runs the tests (or waits for the run that checks the current program)
     * without blocking the page, then shows the score and reports it to the Task Results widget. Try again, Reset,
     * Stop and leaving the document cancel it.
     */
    private async gradeInBackground(detailedFeedback: boolean) {
        this.gradeDetailed = detailedFeedback;
        if (this.grading) return;
        this.grading = true;
        const key = this.testKey(this.code);
        try {
            const pending = this.pendingTests;
            if (pending && pending.key === key && !pending.solution) {
                await pending.done;
            } else {
                if (this.running) {
                    this.stop();
                    await this.activeRun;
                }
                if (!this.grading) return;
                await this.runTests();
            }
        } finally {
            if (this.grading) {
                this.grading = false;
                const method = this.effectiveGrading;
                if (this.submitted && this.hasCurrentTestRun && this.testRun?.key === key && (method === "partial" || method === "pass-fail")) {
                    const share = this.testShare(method);
                    this.revealSolution = this.gradeDetailed;
                    this.showScore(share * this.maximumPoints, true);
                    resultsOf(this)?.updateTaskScore?.(this, share);
                }
            }
        }
    }

    /** Cancels background grading and its test run. */
    private cancelGrading() {
        if (!this.grading) return;
        this.grading = false;
        this.stop();
    }

    /** @internal */
    get maximumPoints() {
        return Number.isFinite(this.points) && this.points > 0 ? this.points : 1;
    }

    /** @internal */
    showRequiredWarning(show: boolean) {
        this.requiredWarning = show;
    }

    /** @internal Shows the result of submitting; the program stays locked until reset. */
    showScore(score: number | undefined, submitted = score !== undefined) {
        if (!submitted) this.cancelGrading();
        this.taskScore = score;
        this.submitted = submitted;
        if (!submitted) this.revealSolution = false;
        this.#complete.set(submitted);
        this.#score.set(score !== undefined ? Math.max(0, Math.min(1, score / this.maximumPoints)) : 0);
    }

    /** @internal */
    resetFeedback() {
        this.requiredWarning = false;
        if (this.checkedRubric.size) this.checkedRubric = new Set();
        this.showScore(undefined);
    }

    /** @internal Task Results: starts over with the program as the page provided it. */
    reset() {
        if (this.#permissions.editing) return;
        this.cancelGrading();
        const starter = this.starter;
        if (starter) {
            this.code = starter.code;
            this.lockedLines = starter.lockedLines;
            if (starter.stdin !== undefined || this.#program.get().stdin !== undefined) this.input = starter.stdin ?? "";
        }
        this.testRun = undefined;
        this.results = [];
        this.diagnostics = [];
        this.runtimeError = "";
    }

    /** @internal Shows the exercise to a learner who has to answer it. */
    revealTask() {
        this.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        this.renderRoot.querySelector<HTMLElement>(".test-button")?.focus({ preventScroll: true });
    }

    private get rubricCriteria() {
        return (this.rubric ?? "")
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
    }

    private get rubricShare() {
        const count = this.rubricCriteria.length;
        return count ? this.checkedRubric.size / count : undefined;
    }

    /**
     * Check of an exercise without Task Results: submits it and shows the result, which follows once the tests ran
     * when they did not run on the current program.
     */
    private check() {
        if (this.#permissions.editing || this.submitted || this.grading) return;
        this.requiredWarning = false;
        const share = this.checkAnswer?.(true);
        if (share === undefined || !Number.isFinite(share)) this.showScore(undefined, true);
        else this.showScore(Math.max(0, Math.min(1, share)) * this.maximumPoints);
    }

    /** Try again keeps the program, unlike a reset in Task Results. */
    private tryAgain() {
        this.resetFeedback();
    }

    private toggleRubric(index: number, checked: boolean) {
        if (this.#permissions.editing || !this.submitted || this.effectiveGrading !== "self-assess") return;
        const next = new Set(this.checkedRubric);
        if (checked) next.add(index);
        else next.delete(index);
        this.checkedRubric = next;
        const share = this.rubricShare;
        this.showScore(share === undefined ? undefined : share * this.maximumPoints, true);
        resultsOf(this)?.updateTaskScore?.(this, share);
    }

    private child(slot: string, localName?: string) {
        return Array.from(this.children).find(
            (child) => child.slot === slot && (!localName || child.localName === localName),
        ) as HTMLElement | undefined;
    }

    /**
     * Authors: obfuscates tests and model solution that were written as plain text, and makes a first
     * unslotted paragraph the prompt.
     */
    private editExercise() {
        for (const name of ["tests", "solution"] as const) {
            const text = this.getAttribute(name);
            if (!text || isObfuscated(text)) continue;
            const value = name === "tests" ? parseTests(reveal(text)) : revealSolution(text);
            this.setAttribute(name, obfuscate(value));
        }
        const first = Array.from(this.children).find((child) => child.slot !== "hint" && child.slot !== "data");
        if (first?.localName === "p" && !first.slot && !this.child("prompt")) first.slot = "prompt";
    }

    /** Authors: changes the tests in one undo step. */
    private writeTests(tests: CodeTest[]) {
        transaction(this, () => {
            if (tests.length) this.setAttribute("tests", obfuscate(tests));
            else this.removeAttribute("tests");
        });
    }

    private writeSolution(code: string) {
        transaction(this, () => {
            if (code) this.setAttribute("solution", obfuscate(code));
            else this.removeAttribute("solution");
        });
    }

    /** Authors: adds a prompt, hint or feedback element of the task frame. */
    private addFrame(slot: "prompt" | "hint" | "feedback") {
        if (!this.#permissions.editing || this.child(slot)) return;
        const paragraph = this.ownerDocument.createElement("p");
        let element: HTMLElement = paragraph;
        if (slot !== "prompt") {
            element = this.ownerDocument.createElement(slot === "hint" ? "webwriter-quiz-hint" : "webwriter-quiz-feedback");
            element.append(paragraph);
        }
        element.slot = slot;
        // The frame's order: hint, prompt, then the program (in the data block), then feedback.
        transaction(this, () => {
            const hint = this.child("hint");
            if (slot === "feedback") this.append(element);
            else if (slot === "prompt" && hint) hint.after(element);
            else this.prepend(element);
        });
    }

    private removeFrame(slot: "prompt" | "hint" | "feedback") {
        const element = this.child(slot);
        if (this.#permissions.editing && element) transaction(this, () => element.remove());
    }

    //#endregion

    private editorSource() {
        return this.code.replace(/\r\n?/g, "\n");
    }

    private syncProgram(view: EditorView) {
        const code = this.editorSource();
        const old = view.state.doc.toString();
        if (old !== code) {
            let from = 0;
            while (from < old.length && from < code.length && old[from] === code[from]) from++;
            let to = old.length;
            let end = code.length;
            while (to > from && end > from && old[to - 1] === code[end - 1]) {
                to--;
                end--;
            }
            view.dispatch({
                changes: { from, to, insert: code.slice(from, end) },
                annotations: [hostUpdate.of(true), Transaction.addToHistory.of(false)],
                filter: false,
            });
        }

        const { doc } = view.state;
        const wanted = new Set(this.lockedLines.filter((line) => line > 0 && line <= doc.lines));
        const effects: StateEffect<{ pos: number; on: boolean }>[] = [];
        view.state.field(lineLockField).markers.between(0, doc.length, (from) => {
            const line = doc.lineAt(from);
            if (line.from !== from || !wanted.delete(line.number))
                effects.push(lineLockEffect.of({ pos: from, on: false }));
        });
        for (const line of wanted) effects.push(lineLockEffect.of({ pos: doc.line(line).from, on: true }));
        if (effects.length) view.dispatch({ effects, annotations: hostUpdate.of(true) });
    }

    protected render() {
        // WebWriter resizes widgets in document flow by setting max-height.
        // Give the layout that target size so it can also grow past its natural height.
        const { height, maxHeight } = this.style;
        const frame = this.Frame();
        return html`<div
            class="layout"
            ?data-frame=${frame !== nothing}
            ?hidden=${this.hideCode && !this.#permissions.editing}
            style=${styleMap({
                "--resize-height":
                    (!height || height === "auto") && maxHeight.endsWith("px")
                        ? `calc(${maxHeight} - 2 * var(--code-border-width))`
                        : undefined,
                opacity: this.hideCode ? "0.5" : undefined,
            })}
        >
            ${frame}
            <div class="editor" part="editor"></div>
            <pre class="print-code">${this.editorSource()}</pre>
            ${this.Controls()} ${this.Output()} ${this.Tests()} ${this.TaskActions()} ${this.RubricChecklist()}
            ${this.TaskResult()} ${this.Solution()} ${this.Feedback()} ${this.ExerciseEditor()}
        </div>`;
    }

    protected renderRunInput() {
        return html``;
    }

    /** The Input field: standard input of Run. */
    private InputField() {
        if (!this.showInput || !this.inputSupported) return nothing;
        return html`<label class="stdin-field">
            <span>${this.msg("Input")}</span>
            <textarea
                rows="2"
                spellcheck="false"
                autocapitalize="off"
                autocomplete="off"
                ?readonly=${this.submitted}
                .value=${live(this.stdin ?? "")}
                @input=${(event: Event) => (this.input = (event.currentTarget as HTMLTextAreaElement).value)}
            ></textarea>
        </label>`;
    }

    private Controls() {
        const download = this.runtimeDownload;
        const fraction = download?.total ? Math.min(1, download.received / download.total) : undefined;
        const percent = fraction === undefined ? undefined : Math.floor(fraction * 100);
        const downloadLabel = this.msg("Downloading runtime");
        const runningLabel = this.msg("Running…");
        const label = download
            ? downloadLabel + (percent === undefined ? "…" : ` ${percent}%`)
            : this.running
              ? runningLabel
              : this.msg("Run") + (this.showExecutionCount ? ` (${this.executionCount})` : "");
        const stoppedLabel = this.msg("Stopped");
        const status = download ? downloadLabel : this.running ? runningLabel : this.stopped ? stoppedLabel : "";
        return html`<div class="controls">
            ${this.renderRunInput()} ${this.InputField()}
            <span class="run-control" ?hidden=${this.disableExecution}>
                <sl-button
                    class="run-button"
                    variant="primary"
                    size="small"
                    aria-busy=${this.running}
                    ?data-progress=${fraction !== undefined}
                    style=${styleMap({
                        "--runtime-progress": fraction === undefined ? undefined : `${fraction * 100}%`,
                    })}
                    @click=${this.runCode}
                >
                    ${download && fraction === undefined
                        ? html`<span class="runtime-spinner" slot="prefix" aria-hidden="true"></span>`
                        : html`<sl-icon
                              aria-hidden="true"
                              src=${this.autoRun ? PlayAutoIcon : PlayIcon}
                              slot="prefix"
                          ></sl-icon>`}
                    ${label}
                </sl-button>
                ${download
                    ? html`<progress
                          class="visually-hidden"
                          aria-label=${downloadLabel}
                          value=${ifDefined(fraction)}
                      ></progress>`
                    : ""}
                <span class="visually-hidden" role="status">${status}</span>
            </span>
            ${this.running && !this.disableExecution
                ? html`<sl-button class="stop-button" size="small" @click=${() => this.stop()}>
                      <sl-icon slot="prefix" src=${StopIcon} aria-hidden="true"></sl-icon>
                      ${this.msg("Stop")}
                  </sl-button>`
                : nothing}
            ${this.stopped && !this.running ? html`<span class="run-note" aria-hidden="true">${stoppedLabel}</span>` : nothing}
            ${this.showExecutionTime ? html`<div class="executionTime">${this.executionTime.toFixed(1)}ms</div>` : ""}
            <div class="language-label">${this.languageModule.name}</div>
            <sl-button
                size="small"
                @click=${() => {
                    this.results = [];
                    this.diagnostics = [];
                    this.runtimeError = "";
                    this.executionTime = 0;
                }}
                style=${!this.disableExecution ? "" : "display: none"}
            >
                ${this.msg("Clear Output")}
            </sl-button>
        </div>`;
    }


    //#region Exercise views

    /** Points as learners read them: rounded to one decimal, in the widget's language. */
    private formatPoints(points: number) {
        return new Intl.NumberFormat(this.localize.getLocale(), { maximumFractionDigits: 1 }).format(points);
    }

    private pointsLabel(points: number) {
        return points === 1 ? this.msg("point") : this.msg("points");
    }

    /** Above the editor: the title and points of an exercise, its prompt and its hint. */
    private Frame() {
        const editing = this.#permissions.editing;
        const prompt = this.child("prompt");
        const hint = this.child("hint");
        const task = this.isTask;
        if (!task && !prompt && !hint) return nothing;
        const results = resultsOf(this);
        const graded = Boolean(this.checkAnswer);
        const showLabel = task && !results?.hideTaskTitle;
        const showPoints = task && !this.hideScoring && (!graded || !results?.hidePoints);
        const label = this.label?.trim() || `#${Math.max(0, taskGroupOf(this).indexOf(this)) + 1}`;
        return html`<div class="frame" part="frame">
            ${showLabel || showPoints
                ? html`<div class="task-header">
                      ${showLabel ? html`<span class="title" part="title">${label}</span>` : nothing}
                      ${showLabel && showPoints && graded ? html`<span aria-hidden="true">·</span>` : nothing}
                      ${showPoints
                          ? graded
                              ? html`<span class="max-points">${this.formatPoints(this.maximumPoints)} ${this.pointsLabel(this.maximumPoints)}</span>`
                              : html`<span class="badge">${this.msg("Not graded")}</span>`
                          : nothing}
                      ${results && this.requiredWarning && !editing
                          ? html`<span class="badge warning"><sl-icon src=${WarningIcon} aria-hidden="true"></sl-icon>${this.msg("Unanswered")}</span>`
                          : nothing}
                  </div>`
                : nothing}
            <div class="prompt" part="prompt" ?hidden=${!prompt}><slot name="prompt"></slot></div>
            ${hint
                ? editing
                    ? html`<div class="hint authoring" part="hint"><span class="authoring-label">${this.msg("Hint")}</span><slot name="hint"></slot></div>`
                    : html`<details class="hint" part="hint"><summary>${this.msg("Hint")}</summary><slot name="hint"></slot></details>`
                : html`<slot name="hint" hidden></slot>`}
        </div>`;
    }

    /** One line or block of test text; `mark` is the index of the line to highlight. */
    private TestText(label: string, text: string, mark = -1) {
        const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
        return html`<div class="test-text">
            <span class="test-text-label">${label}</span>
            <pre>${lines.map(
                (line, index) =>
                    html`${index ? "\n" : ""}${index === mark ? html`<mark>${line || " "}</mark>` : line}`,
            )}</pre>
        </div>`;
    }

    /** What a test checks, and what the program did when it failed. */
    private TestDetails(test: CodeTest, outcome: TestOutcome | undefined) {
        const mode = this.compare as CompareMode;
        const failed = outcome && !outcome.passed;
        if (isFunctionTest(test)) {
            return html`${this.TestText(this.msg("Call"), callText(test))}
            ${this.TestText(this.msg("Expected return value"), JSON.stringify(test.returns))}
            ${failed && outcome.actual !== undefined ? this.TestText(this.msg("Returned"), outcome.actual, 0) : nothing}
            ${failed && outcome.error ? this.TestText(this.msg("Error"), outcome.error) : nothing}`;
        }
        const expected = test.expected;
        const mark =
            failed && expected !== undefined && outcome.actual !== undefined && !outcome.error
                ? firstDifferentLine(outcome.actual, expected, mode)
                : -1;
        // Without expected output, a code test checks only for errors: its output shows when there is some.
        const showOutput =
            failed && outcome.actual !== undefined && (expected === undefined ? Boolean(outcome.actual) : outcome.actual || !outcome.error);
        return html`${this.inputSupported && test.stdin ? this.TestText(this.msg("Input"), test.stdin) : nothing}
        ${!isScriptTest(test) && test.goal ? this.TestText(this.msg("Query"), test.goal) : nothing}
        ${isScriptTest(test) ? this.TestText(this.msg("Test code"), test.code) : nothing}
        ${expected !== undefined
            ? this.TestText(this.msg("Expected output"), expected, mark)
            : this.TestText(this.msg("Passes when"), this.msg("the program and the test code run without an error"))}
        ${showOutput ? this.TestText(this.msg("Output"), outcome.actual!, mark) : nothing}
        ${failed && outcome.error ? this.TestText(this.msg("Error"), outcome.error) : nothing}`;
    }

    /** Authors: the code of a code test, which runs after the program. */
    private CodeTestField(test: ScriptTest, index: number, update: (index: number, change: Partial<Record<string, unknown>>) => void) {
        return html`<label class="field">
            <span>${this.msg("Test code (runs after the program)")}</span>
            <textarea class="code test-code" rows="3" spellcheck="false" .value=${live(test.code)}
                @change=${(event: Event) => update(index, { code: (event.currentTarget as HTMLTextAreaElement).value })}></textarea>
        </label>
        ${this.codeTestsSupported
            ? nothing
            : html`<p class="note">${this.msg(str`${this.languageModule.name} has no code tests.`)}</p>`}`;
    }

    /** The tests: Run tests, which tests passed and the details of the first failure. */
    private Tests() {
        const tests = this.tests;
        if (!tests.length || !this.testsSupported || this.disableExecution) return nothing;
        const editing = this.#permissions.editing;
        const run = this.testRun;
        const current = run && (run.running || run.solution || run.key === this.testKey(this.code)) ? run : undefined;
        const stale = Boolean(run && !current);
        const outcomes = current?.outcomes ?? [];
        // Authors see every test; learners see the details of visible tests only.
        const shown = tests.map((test, index) => ({ test, index })).filter(({ test }) => editing || !test.hidden);
        const hidden = editing ? [] : tests.map((test, index) => ({ test, index })).filter(({ test }) => test.hidden);
        const done = current && !current.running && !current.stopped;
        const passedShown = shown.filter(({ index }) => outcomes[index]?.passed).length;
        const firstFailure = done ? shown.find(({ index }) => outcomes[index] && !outcomes[index]!.passed)?.index : undefined;
        const hiddenPassed = hidden.filter(({ index }) => outcomes[index]?.passed).length;
        const status = current?.running
            ? this.msg("Running tests…")
            : current?.stopped
              ? this.msg("The tests were stopped. Run them again.")
              : done
                ? (current.solution ? this.msg("Model solution:") + " " : "") +
                  this.msg(str`${passedShown} of ${shown.length} tests passed`)
                : stale
                  ? this.msg("The program changed. Run the tests again.")
                  : "";
        return html`<section class="tests" part="tests" aria-label=${this.msg("Tests")}>
            <div class="tests-head">
                <sl-button
                    class="test-button"
                    size="small"
                    ?disabled=${this.running || this.submitted}
                    @click=${() => void this.runTests()}
                >
                    <sl-icon slot="prefix" src=${TestIcon} aria-hidden="true"></sl-icon>
                    ${this.msg("Run tests")}
                </sl-button>
                ${current?.running
                    ? html`<sl-button class="stop-tests" size="small" @click=${() => this.stop()}>
                          <sl-icon slot="prefix" src=${StopIcon} aria-hidden="true"></sl-icon>
                          ${this.msg("Stop")}
                      </sl-button>`
                    : nothing}
                <span class="tests-status" role="status">${status}</span>
            </div>
            <ol class="test-list">
                ${shown.map(({ test, index }) => {
                    const outcome = current?.running && !outcomes[index] ? undefined : outcomes[index];
                    const state = outcome ? (outcome.passed ? "passed" : "failed") : "pending";
                    const name = test.name ?? this.msg(str`Test ${index + 1}`);
                    return html`<li class="test" data-state=${state}>
                        <details ?open=${index === firstFailure}>
                            <summary>
                                <sl-icon
                                    class="test-icon"
                                    src=${state === "passed" ? CircleCheckIcon : state === "failed" ? CircleXIcon : TestIcon}
                                    aria-hidden="true"
                                ></sl-icon>
                                <span class="test-name">${name}</span>
                                ${editing && test.hidden ? html`<span class="badge">${this.msg("Hidden")}</span>` : nothing}
                                <span class="visually-hidden">
                                    ${state === "passed" ? this.msg("passed") : state === "failed" ? this.msg("failed") : ""}
                                </span>
                            </summary>
                            <div class="test-details">${this.TestDetails(test, outcome)}</div>
                        </details>
                    </li>`;
                })}
                ${hidden.length
                    ? html`<li class="test hidden-tests" data-state=${this.submitted && done ? (hiddenPassed === hidden.length ? "passed" : "failed") : "pending"}>
                          <sl-icon class="test-icon" src=${TestIcon} aria-hidden="true"></sl-icon>
                          ${this.submitted && done
                              ? this.msg(str`Hidden tests: ${hiddenPassed} of ${hidden.length} passed`)
                              : this.msg(str`Hidden tests: ${hidden.length}, checked when you submit`)}
                      </li>`
                    : nothing}
            </ol>
        </section>`;
    }

    /** Check or Submit for an exercise without Task Results, then Try again; and the warning to run the tests first. */
    private TaskActions() {
        if (!this.isTask) return nothing;
        const editing = this.#permissions.editing;
        const results = resultsOf(this);
        const warning = !editing && this.requiredWarning
            ? html`<span class="unanswered" role="status"><sl-icon src=${WarningIcon} aria-hidden="true"></sl-icon>${this.msg("Write your program or run the tests first.")}</span>`
            : nothing;
        if (results) return warning === nothing ? nothing : html`<div class="task-actions">${warning}</div>`;
        return html`<div class="task-actions">
            ${this.submitted && !editing
                ? html`<sl-button size="small" class="retry" @click=${this.tryAgain}>${this.msg("Try again")}</sl-button>`
                : html`<sl-button
                      variant="primary"
                      size="small"
                      class="check"
                      ?disabled=${editing || this.grading}
                      @click=${() => void this.check()}
                  >
                      ${this.checkAnswer ? this.msg("Check") : this.msg("Submit")}
                  </sl-button>`}
            ${warning}
        </div>`;
    }

    private RubricChecklist() {
        const criteria = this.rubricCriteria;
        if (this.#permissions.editing || !this.submitted || this.effectiveGrading !== "self-assess" || !criteria.length) {
            return nothing;
        }
        return html`<fieldset class="rubric-checklist">
            <legend>${this.msg("Self-check")}</legend>
            ${criteria.map(
                (criterion, index) => html`<label>
                    <input
                        type="checkbox"
                        .checked=${this.checkedRubric.has(index)}
                        @change=${(event: Event) => this.toggleRubric(index, (event.currentTarget as HTMLInputElement).checked)}
                    />
                    <span>${criterion}</span>
                </label>`,
            )}
        </fieldset>`;
    }

    private TaskResult() {
        const score = this.taskScore;
        if (this.#permissions.editing || !this.submitted) return nothing;
        if (this.grading) {
            return html`<div class="result" part="result" data-state="grading" role="status">
                <span class="runtime-spinner" aria-hidden="true"></span><span>${this.msg("Grading: running the tests…")}</span>
            </div>`;
        }
        if (score === undefined) {
            if (!this.gradesAutomatically || !this.testRun?.stopped) return nothing;
            return html`<div class="result" part="result" data-state="ungraded" role="status">
                <sl-icon src=${WarningIcon} aria-hidden="true"></sl-icon><span>${this.msg("Not graded: the tests were stopped.")}</span>
            </div>`;
        }
        const [state, label, icon] =
            this.effectiveGrading === "self-assess"
                ? ["self-assessment", this.msg("Self-assessment"), ListCheckIcon]
                : score >= this.maximumPoints
                  ? ["correct", this.msg("Correct"), CircleCheckIcon]
                  : score > 0
                    ? ["partial", this.msg("Partially correct"), CircleHalfIcon]
                    : ["incorrect", this.msg("Incorrect"), CircleXIcon];
        const points =
            !this.hideScoring && !resultsOf(this)?.hidePoints
                ? html`<span class="points"
                      >${this.msg(str`${this.formatPoints(score)} of ${this.formatPoints(this.maximumPoints)}`)}
                      ${this.pointsLabel(this.maximumPoints)}</span
                  >`
                : nothing;
        return html`<div class="result" part="result" data-state=${state} role="status">
            <sl-icon src=${icon} aria-hidden="true"></sl-icon><span>${label}</span>${points}
        </div>`;
    }

    /** The model solution, after submitting with detailed feedback. */
    private Solution() {
        if (this.#permissions.editing || !this.submitted || !this.revealSolution || !this.solution) return nothing;
        return html`<details class="solution" part="solution" open>
            <summary>${this.msg("Model solution")}</summary>
            <pre><code>${this.solution}</code></pre>
        </details>`;
    }

    /** The feedback element: for authors to edit, for learners after submitting. */
    private Feedback() {
        const feedback = this.child("feedback");
        const editing = this.#permissions.editing;
        if (!feedback) return html`<slot name="feedback" hidden></slot>`;
        return html`<div class="feedback ${editing ? "authoring" : ""}" part="feedback" ?hidden=${!editing && !this.submitted}>
            ${editing ? html`<span class="authoring-label">${this.msg("Feedback")}</span>` : nothing}
            <slot name="feedback"></slot>
        </div>`;
    }

    /** Authors: the tests, the model solution and the parts of the task frame. */
    private ExerciseEditor() {
        if (!this.#permissions.editing || !this.testsSupported) return nothing;
        const tests = this.tests;
        const update = (index: number, change: Partial<Record<string, unknown>>) => {
            const next = tests.map((test, at) => {
                if (at !== index) return test;
                const merged: Record<string, unknown> = { ...test, ...change };
                // A code test's expected output is optional: without it, the test checks only for errors.
                const optional = isScriptTest(test) ? ["name", "hidden", "stdin", "expected"] : ["name", "hidden", "stdin", "goal"];
                for (const key of optional) {
                    if (merged[key] === undefined || merged[key] === false || merged[key] === "") delete merged[key];
                }
                if (!isFunctionTest(test) && !isScriptTest(test)) merged.expected ??= "";
                return merged as CodeTest;
            });
            this.writeTests(next);
        };
        const json = (event: Event, apply: (value: unknown) => void) => {
            const field = event.currentTarget as HTMLInputElement;
            try {
                const value = JSON.parse(field.value);
                field.setCustomValidity("");
                apply(value);
            } catch {
                field.setCustomValidity(this.msg("Enter a JSON value, such as 5, \"text\" or [1, 2]."));
                field.reportValidity();
            }
        };
        const frameButton = (slot: "prompt" | "hint" | "feedback", add: string, remove: string) =>
            this.child(slot)
                ? html`<sl-button size="small" @click=${() => this.removeFrame(slot)}>${remove}</sl-button>`
                : html`<sl-button size="small" @click=${() => this.addFrame(slot)}>${add}</sl-button>`;
        const ignoredInput = !this.inputSupported && tests.some((test) => !isFunctionTest(test) && test.stdin);
        return html`<details class="exercise-editor" part="exercise-editor" data-ww-capture-selection="false" ?open=${this.isTask}>
            <summary>${this.msg("Exercise")}</summary>
            <div class="exercise-editor-body">
                <div class="editor-row">
                    ${frameButton("prompt", this.msg("Add task text"), this.msg("Remove task text"))}
                    ${frameButton("hint", this.msg("Add hint"), this.msg("Remove hint"))}
                    ${frameButton("feedback", this.msg("Add feedback"), this.msg("Remove feedback"))}
                </div>
                <ol class="test-editors">
                    ${tests.map((test, index) => {
                        const name = this.msg(str`Test ${index + 1}`);
                        return html`<li class="test-editor">
                            <fieldset>
                                <legend>${name}</legend>
                                <label class="field">
                                    <span>${this.msg("Name")}</span>
                                    <input .value=${live(test.name ?? "")} placeholder=${name}
                                        @change=${(event: Event) => update(index, { name: (event.currentTarget as HTMLInputElement).value.trim() })} />
                                </label>
                                ${isFunctionTest(test)
                                    ? html`<label class="field">
                                              <span>${this.msg("Function")}</span>
                                              <input class="code" .value=${live(test.call)} pattern="[A-Za-z_$][\\w$]*" required
                                                  @change=${(event: Event) => {
                                                      const field = event.currentTarget as HTMLInputElement;
                                                      if (field.checkValidity()) update(index, { call: field.value });
                                                      else field.reportValidity();
                                                  }} />
                                          </label>
                                          <label class="field">
                                              <span>${this.msg("Arguments (JSON list)")}</span>
                                              <input class="code" .value=${live(JSON.stringify(test.args ?? []))}
                                                  @change=${(event: Event) => json(event, (value) => {
                                                      if (Array.isArray(value)) update(index, { args: value });
                                                  })} />
                                          </label>
                                          <label class="field">
                                              <span>${this.msg("Return value (JSON)")}</span>
                                              <input class="code" .value=${live(JSON.stringify(test.returns))}
                                                  @change=${(event: Event) => json(event, (value) => update(index, { returns: value }))} />
                                          </label>`
                                    : html`${isScriptTest(test) ? this.CodeTestField(test, index, update) : nothing}
                                          ${this.inputSupported || test.stdin
                                              ? html`<label class="field">
                                                    <span>${this.msg("Input")}</span>
                                                    <textarea class="code" rows="2" .value=${live(test.stdin ?? "")}
                                                        @change=${(event: Event) => update(index, { stdin: (event.currentTarget as HTMLTextAreaElement).value })}></textarea>
                                                </label>`
                                              : nothing}
                                          ${this.localName === "webwriter-code-prolog" && !isScriptTest(test)
                                              ? html`<label class="field">
                                                    <span>${this.msg("Query")}</span>
                                                    <input class="code" .value=${live(test.goal ?? "")} placeholder=${this.goalOf() ?? ""}
                                                        @change=${(event: Event) => update(index, { goal: (event.currentTarget as HTMLInputElement).value.trim() })} />
                                                </label>`
                                              : nothing}
                                          <label class="field">
                                              <span>${isScriptTest(test) ? this.msg("Expected output (optional)") : this.msg("Expected output")}</span>
                                              <textarea class="code expected-field" rows="2" .value=${live(test.expected ?? "")}
                                                  placeholder=${ifDefined(isScriptTest(test) ? this.msg("Empty: the test passes when it runs without an error.") : undefined)}
                                                  @change=${(event: Event) => update(index, { expected: (event.currentTarget as HTMLTextAreaElement).value })}></textarea>
                                          </label>`}
                                <div class="editor-row">
                                    <label class="check-field">
                                        <input type="checkbox" .checked=${live(Boolean(test.hidden))}
                                            @change=${(event: Event) => update(index, { hidden: (event.currentTarget as HTMLInputElement).checked })} />
                                        ${this.msg("Hidden from learners")}
                                    </label>
                                    <sl-button size="small" variant="text" class="remove-test"
                                        @click=${() => this.writeTests(tests.filter((_, at) => at !== index))}>
                                        ${this.msg("Remove test")}
                                    </sl-button>
                                </div>
                            </fieldset>
                        </li>`;
                    })}
                </ol>
                ${ignoredInput
                    ? html`<p class="note">${this.msg(str`${this.languageModule.name} programs cannot read standard input here, so test input is not used.`)}</p>`
                    : nothing}
                <div class="editor-row">
                    <sl-button size="small" class="add-test" @click=${() => this.writeTests([...tests, { expected: "" }])}>
                        ${this.msg("Add output test")}
                    </sl-button>
                    ${this.functionsSupported
                        ? html`<sl-button size="small" class="add-function-test"
                              @click=${() => this.writeTests([...tests, { call: "f", args: [], returns: null }])}>
                              ${this.msg("Add function test")}
                          </sl-button>`
                        : nothing}
                    ${this.codeTestsSupported
                        ? html`<sl-button size="small" class="add-code-test" @click=${() => this.writeTests([...tests, { code: "" }])}>
                              ${this.msg("Add code test")}
                          </sl-button>`
                        : nothing}
                </div>
                <label class="field">
                    <span>${this.msg("Model solution (shown after submitting)")}</span>
                    <textarea class="code solution-field" rows="6" spellcheck="false" .value=${live(this.solution)}
                        @change=${(event: Event) => this.writeSolution((event.currentTarget as HTMLTextAreaElement).value)}></textarea>
                </label>
                <div class="editor-row">
                    <sl-button size="small" class="check-solution" ?disabled=${!this.solution || !tests.length || this.running || this.disableExecution}
                        @click=${() => void this.runTests(true)}>
                        ${this.msg("Run tests on model solution")}
                    </sl-button>
                </div>
            </div>
        </details>`;
    }

    //#endregion

    private Output() {
        const empty = !this.runtimeError && !this.diagnostics.length && !this.results.length;
        return html`<output part="output" aria-live="polite" ?data-empty=${empty}>
            ${this.runtimeError
                ? html`<div class="diagnostics-container">
                      <pre class="diagnostic-message">${this.runtimeError}</pre>
                  </div>`
                : this.diagnostics.length
                  ? this.Diagnostics()
                  : this.Result()}
        </output>`;
    }

    protected Result() {
        if (this.languageModule.name === "HTML") {
            // A new result array marks a Run, including reruns of identical source.
            return keyed(this.results, html` <iframe
                id="iframePreview"
                class="htmlPreview"
                part="preview"
                title=${this.languageModule.name}
                srcdoc=${sandboxDocument(String(this.results[0] ?? ""))}
                sandbox="allow-scripts"
            ></iframe>`);
        }
        const outputs = (this.results as TextResult[])
            .filter((r) => r !== undefined)
            .map((r) => html`<pre style="color:${r?.color}">${r?.text}</pre>`);
        return html` <div class="outputs">${outputs}</div>`;
    }

    private Diagnostics() {
        return html`
            <div class="diagnostics-container">
                ${this.languageModule.name} compilation failed with ${this.diagnostics.length}
                error${this.diagnostics.length > 1 ? "s" : ""}:
                <div class="diagnostics-list">
                    ${this.diagnostics.map(
                        (d) => html`
                            <sl-icon
                                aria-hidden="true"
                                src=${WarningIcon}
                                class="diagnostic-icon"
                            ></sl-icon>
                            ${d.start !== undefined && this.runProgram === this.code
                                ? html`<a
                                      class="diagnostic-line-number"
                                      href="#"
                                      @click=${(event: Event) => {
                                          event.preventDefault();
                                          const view = this.codeMirror;
                                          if (!view || this.runProgram !== this.code || d.start === undefined) return;
                                          this.syncProgram(view);
                                          view.focus();
                                          view.dispatch({
                                              selection: EditorSelection.cursor(
                                                  Math.max(0, Math.min(d.start, view.state.doc.length)),
                                              ),
                                              scrollIntoView: true,
                                          });
                                      }}
                                      >${d.line}:${d.character}</a
                                  >`
                                : html`<a class="diagnostic-line-number"></a>`}
                            <pre class="diagnostic-message">${d.message}</pre>
                        `,
                    )}
                </div>
            </div>
        `;
    }
}
