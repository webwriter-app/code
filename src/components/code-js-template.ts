import { javascriptWorker, typescriptWorker } from "../model/javascript/javascript-assets";
import { runInWorker } from "../model/run-worker";
import type { LanguageSupport } from "@codemirror/language";
import { html, TemplateResult, type CSSResultGroup } from "lit";
import { jsTemplateStyle } from "./code-js.styles";
import CaretDownIcon from "@tabler/icons/filled/caret-down.svg";
import CaretRightIcon from "@tabler/icons/filled/caret-right.svg";
import ErrorIcon from "@tabler/icons/filled/alert-circle.svg";
import WarningIcon from "@tabler/icons/filled/alert-triangle.svg";
import { createCodeWorker } from "../model/code-worker";
import { valueText } from "../model/output-text";
import { appendTestCode } from "../model/exercise";
import { Code, type CallResult, type Diagnostic, type LogResult, type RunCapture, type RunInput } from "./code-template";
import type {
    ExecuteCodeMessage,
    FromWorkerMessage,
    RealizeObjectMessage,
    SerializedArray,
    SerializedObject,
    SerializedValue,
} from "../model/javascript/javascript.worker";

/** How long one test may run before it fails. */
const TEST_TIMEOUT = 10_000;

type IsolatedRun = { output: string; value?: string; error?: string };

export abstract class CodeJsTemplate extends Code {
    static styles: CSSResultGroup = [Code.styles, jsTemplateStyle];

    private worker: Worker | null = null;

    private readonly transpile: boolean;

    /** The last TypeScript program that tests compiled, so that each test does not compile it again. */
    private compiled?: { source: string; result: Promise<{ code: string; diagnostics: Diagnostic[] }> };

    private workerAlive = false;

    private objectRealizationRequests = new Map<number, SerializedObject | SerializedArray>();

    // A loop that logs thousands of lines sends one message per line; render them once per frame.
    private pendingLogs: LogResult[] = [];
    private logFrame = 0;

    constructor(name: string, languageExtension: LanguageSupport, transpile = false) {
        super({
            name,
            execute: async (code, context, signal) => {
                this.stopWorker();
                this.discardPendingLogs();
                const assets = transpile ? [javascriptWorker, typescriptWorker] : [javascriptWorker];
                await context.withRuntimeAssets(assets, signal, async (runtime) => {
                    const [source, compiled] = await Promise.all([
                        runtime.asset(javascriptWorker).text(),
                        transpile
                            ? runInWorker<{ code: string; diagnostics: Diagnostic[] }>(
                                  await runtime.asset(typescriptWorker).text(),
                                  { code },
                                  signal,
                                  60_000,
                              )
                            : { code, diagnostics: [] },
                    ]);
                    this.diagnostics = compiled.diagnostics;
                    if (this.diagnostics.length) return;
                    signal.throwIfAborted();

                    const worker = (this.worker = createCodeWorker(source));
                    this.workerAlive = true;
                    const listeners = new AbortController();
                    return new Promise<void>((resolve, reject) => {
                        // Stop ends the program: its worker goes, with what it logged so far kept.
                        const abort = () => {
                            this.flushLogs();
                            this.stopWorker();
                            reject(signal.reason);
                        };
                        const fail = (event: Event) => {
                            event.preventDefault();
                            this.flushLogs();
                            this.stopWorker();
                            reject(
                                new Error((event as ErrorEvent).message || "Could not start the JavaScript runtime"),
                            );
                        };
                        signal.addEventListener("abort", abort, { signal: listeners.signal });
                        worker.onmessage = (event: MessageEvent<FromWorkerMessage>) => {
                            if (event.data.type === "executionStatus" && event.data.status === "terminated") {
                                this.flushLogs();
                                resolve();
                            } else {
                                this.handleMessage(event);
                            }
                        };
                        worker.onerror = worker.onmessageerror = fail;
                        worker.postMessage({
                            type: "execute",
                            executionId: "main",
                            code: compiled.code,
                            stdin: context.stdin,
                        } satisfies ExecuteCodeMessage);
                    }).finally(() => {
                        listeners.abort();
                        if (this.worker === worker) {
                            worker.onerror = worker.onmessageerror = null;
                        }
                    });
                });
            },
            languageExtension,
            appendTest: appendTestCode,
        });
        this.transpile = transpile;
    }

    private assetsToLoad() {
        return this.transpile ? [javascriptWorker, typescriptWorker] : [javascriptWorker];
    }

    /** Runs code in a new worker, apart from Run, and collects its console lines as text (tests). */
    private runIsolated(
        code: string,
        message: Pick<ExecuteCodeMessage, "stdin" | "call">,
        signal: AbortSignal,
    ): Promise<IsolatedRun> {
        return this.withRuntimeAssets(this.assetsToLoad(), signal, async (runtime) => {
            const source = await runtime.asset(javascriptWorker).text();
            let program = code;
            if (this.transpile) {
                if (this.compiled?.source !== code) {
                    const result = runtime
                        .asset(typescriptWorker)
                        .text()
                        .then((compiler) =>
                            runInWorker<{ code: string; diagnostics: Diagnostic[] }>(compiler, { code }, signal, 60_000),
                        );
                    this.compiled = { source: code, result };
                    result.catch(() => {
                        if (this.compiled?.result === result) this.compiled = undefined;
                    });
                }
                const { code: javascript, diagnostics } = await this.compiled.result;
                if (diagnostics.length) return { output: "", error: diagnostics.map((item) => item.message).join("\n") };
                program = javascript;
            }
            signal.throwIfAborted();
            const worker = createCodeWorker(source);
            const timeout = AbortSignal.any([signal, AbortSignal.timeout(TEST_TIMEOUT)]);
            const listeners = new AbortController();
            try {
                return await new Promise<IsolatedRun>((resolve, reject) => {
                    const lines: string[] = [];
                    timeout.addEventListener(
                        "abort",
                        () =>
                            signal.aborted
                                ? reject(signal.reason)
                                : resolve({ output: lines.join(""), error: this.msg("The test took too long.") }),
                        { signal: listeners.signal },
                    );
                    worker.onmessage = ({ data }: MessageEvent<FromWorkerMessage>) => {
                        if (data.type === "log") lines.push(data.logs.map((value) => valueText(value)).join(" ") + "\n");
                        else if (data.type === "consoleClear") lines.length = 0;
                        else if (data.type === "executionStatus" && data.status === "terminated") {
                            resolve({ output: lines.join(""), value: data.value, error: data.error });
                        }
                    };
                    worker.onerror = worker.onmessageerror = (event: Event) => {
                        event.preventDefault();
                        reject(new Error((event as ErrorEvent).message || "Could not start the JavaScript runtime"));
                    };
                    worker.postMessage({ type: "execute", executionId: "test", code: program, ...message } satisfies ExecuteCodeMessage);
                });
            } finally {
                listeners.abort();
                worker.terminate();
            }
        });
    }

    /** Each input runs in a new worker, so that runs do not share globals. */
    protected async runInputs(code: string, inputs: RunInput[], signal: AbortSignal): Promise<RunCapture[]> {
        const captures: RunCapture[] = [];
        for (const { stdin } of inputs) {
            const { output, error } = await this.runIsolated(code, { stdin }, signal);
            captures.push({ output, error });
        }
        return captures;
    }

    protected async callFunction(code: string, name: string, args: unknown[], signal: AbortSignal): Promise<CallResult> {
        const { output, value, error } = await this.runIsolated(code, { call: { name, args } }, signal);
        if (error !== undefined) return { output, error };
        return { output, value: value === undefined ? undefined : JSON.parse(value) };
    }

    disconnectedCallback() {
        this.stopWorker();
        this.discardPendingLogs();
        super.disconnectedCallback();
    }

    private stopWorker() {
        this.worker?.terminate();
        this.worker = null;
        this.workerAlive = false;
        this.objectRealizationRequests.clear();
    }

    private flushLogs() {
        cancelAnimationFrame(this.logFrame);
        this.logFrame = 0;
        if (!this.pendingLogs.length) return;
        this.results = [...this.results, ...this.pendingLogs];
        this.pendingLogs = [];
    }

    private discardPendingLogs() {
        cancelAnimationFrame(this.logFrame);
        this.logFrame = 0;
        this.pendingLogs = [];
    }

    private requestObjectRealization(ref: SerializedObject | SerializedArray) {
        if (ref.value.realized || this.objectRealizationRequests.has(ref.value.objectId)) return;

        this.objectRealizationRequests.set(ref.value.objectId, ref);
        this.worker?.postMessage({
            type: "realizeObject",
            objectId: ref.value.objectId,
        } as RealizeObjectMessage);
    }

    private handleMessage(event: MessageEvent) {
        const message = event.data as FromWorkerMessage;

        if (message.type == "log") {
            this.pendingLogs.push({ label: message.label, logs: message.logs });
            this.logFrame ||= requestAnimationFrame(() => this.flushLogs());
        } else if (message.type === "consoleClear") {
            this.discardPendingLogs();
            this.results = [];
        } else if (message.type == "realizedObject") {
            if (!this.objectRealizationRequests.has(message.objectId)) {
                console.warn("Received invalid object id", message.objectId);
                return;
            }

            this.objectRealizationRequests.get(message.objectId)!.value = message.value.value;
            this.results = [...this.results];
            this.requestUpdate();
        }
    }

    Result(): TemplateResult<1> {
        const lines = (this.results as LogResult[]).map((result) => {
            return html`<div class="log-line log-level-${result.label}">
                ${this.LogIcon(result.label)}
                <div class="log-values">
                    ${result.logs.map((log: SerializedValue) => html`${this.LogValue(log, true)} `)}
                </div>
            </div>`;
        });
        return html`${lines}`;
    }

    private LogValue(value: SerializedValue, topLevel: boolean = false, inline: boolean = false) {
        switch (value.type) {
            case "null":
                return html`<span class="log-value log-null">null</span>`;
            case "undefined":
                return html`<span class="log-value log-undefined">undefined</span>`;
            case "string":
                if (topLevel) {
                    return html`<span class="log-value">${value.value}</span>`;
                } else {
                    return html`<span class="log-value log-string">"${value.value}"</span>`;
                }
            case "number":
                return html`<span class="log-value log-number">${value.value}</span>`;
            case "boolean":
                return html`<span class="log-value log-boolean">${value.value}</span>`;
            case "bigint":
                return html`<span class="log-value log-bigint">${value.value}n</span>`;
            case "symbol":
                return html`<span class="log-value log-symbol">Symbol(${value.description})</span>`;
            case "function":
                const lines = value.value.trim().split("\n");
                let name = lines[0] + (lines.length > 1 ? " … }" : "");
                return html`<span class="log-value log-function">${name}</span>`;
            case "array":
                if (value.value.realized) {
                    return this.ArrayValue(
                        {
                            ...value,
                            value: value.value as { realized: true; values: SerializedValue[]; expanded: boolean },
                        },
                        topLevel,
                        inline,
                    );
                } else {
                    return this.ArrayValue(value, topLevel, inline);
                }
            case "object":
                return this.ObjectValue(value, topLevel, inline);
            default:
                return html``;
        }
    }

    private ObjectValue(object: SerializedObject, _topLevel: boolean, inline: boolean): TemplateResult<1> {
        if (inline) return html`{…}`;
        if (!object.value.realized) return html`<span class="log-unrealizable">{…}</span>`;
        if (object.value.properties.length === 0) return html`{}`;

        return html`<div class="log-value log-object">
            <button
                type="button"
                aria-expanded=${object.value.expanded}
                class="log-clickable"
                @click=${() => {
                    if (object.value.realized) {
                        object.value.expanded = !object.value.expanded;
                        if (this.workerAlive) {
                            for (const { value } of object.value.properties) {
                                if (value.type === "array" || value.type == "object") {
                                    this.requestObjectRealization(value);
                                }
                            }
                        }
                    }
                    this.requestUpdate();
                }}
            >
                <sl-icon
                    aria-hidden="true"
                    src=${object.value.expanded ? CaretDownIcon : CaretRightIcon}
                    class="log-expand-icon"
                ></sl-icon
                >{${object.value.properties.slice(0, 3).map(({ key, value }, index) => {
                    if (index == 2) return ", …";
                    return html`${index === 1 ? ", " : ""}${key}: ${this.LogValue(value, false, true)}`;
                })}}
            </button>
            ${!object.value.expanded
                ? undefined
                : html`<div class="log-properties">
                      ${object.value.properties.map(({ key, value }) => {
                          return html`<div class="log-field">${key}: ${this.LogValue(value, false, false)}</div>`;
                      })}
                  </div>`}
        </div>`;
    }

    private ArrayValue(array: SerializedArray, _topLevel: boolean, inline: boolean): TemplateResult<1> {
        if (inline) return html`[…]`;
        if (!array.value.realized) return html`<span class="log-unrealizable">[…]</span>`;
        if (array.value.values.length === 0) return html`[]`;

        return html`<div class="log-value log-array">
            <button
                type="button"
                aria-expanded=${array.value.expanded}
                class="log-clickable"
                @click=${() => {
                    if (array.value.realized) {
                        array.value.expanded = !array.value.expanded;
                        if (this.workerAlive) {
                            for (const value of array.value.values) {
                                if (value.type === "array" || value.type == "object") {
                                    this.requestObjectRealization(value);
                                }
                            }
                        }
                    }
                    this.requestUpdate();
                }}
            >
                <sl-icon
                    aria-hidden="true"
                    src=${array.value.expanded ? CaretDownIcon : CaretRightIcon}
                    class="log-expand-icon"
                ></sl-icon
                >[
                ${array.value.values.slice(0, 5).map((value, index) => {
                    if (index == 4) return ", …";
                    return html`${index > 0 ? ", " : ""}${this.LogValue(value, false, true)}`;
                })}
                ]
            </button>
            ${!array.value.expanded
                ? undefined
                : html`<div class="log-properties">
                      ${array.value.values.map((value, idx) => {
                          return html`<div class="log-field">${idx}: ${this.LogValue(value, false, false)}</div>`;
                      })}
                  </div>`}
        </div>`;
    }

    private LogIcon(label: string) {
        switch (label) {
            case "warning":
                return html`<sl-icon
                    aria-hidden="true"
                    class="log-icon"
                    src=${WarningIcon}
                ></sl-icon>`;
            case "error":
                return html`<sl-icon
                    aria-hidden="true"
                    class="log-icon"
                    src=${ErrorIcon}
                ></sl-icon>`;
            default:
                return html`<div class="log-icon-placeholder"></div>`;
        }
    }
}
