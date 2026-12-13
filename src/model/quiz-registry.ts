/**
 * The task registry of @webwriter/tasks (version 3), which Task Results widgets read to find their tasks.
 * The tasks package and this package may be loaded from separate bundles, so both use the shared
 * `window.__wwQuizTaskRegistry__` object. Only the parts a task needs are here; keep them compatible
 * with `src/model/quiz-api.ts` of @webwriter/tasks.
 */

/** What a Task Results widget calls on a task. */
export interface QuizTaskElement extends HTMLElement {
    readonly maximumPoints: number;
    checkValidity(): boolean;
    reset(): void;
    checkAnswer?(detailedFeedback: boolean): number;
    showRequiredWarning(show: boolean): void;
    showScore(score: number | undefined, submitted?: boolean): void;
    resetFeedback(): void;
    requestUpdate(): void;
}

/** What a task reads from its Task Results widget. */
export interface QuizResultsElement extends HTMLElement {
    readonly hideTaskTitle: boolean;
    readonly hidePoints: boolean;
    requestUpdate(): void;
    updateTaskScore?(task: QuizTaskElement, share: number | undefined): void;
}

type Registry = {
    version: number;
    quizTypes: unknown[];
    listeners: unknown[];
    pendingSubtypes?: Map<string, unknown[]>;
    tasks?: Set<QuizTaskElement>;
    results?: Set<QuizResultsElement>;
    memberListeners?: Set<() => void>;
    notifyScheduled?: boolean;
};

function registry() {
    const global = window as unknown as { __wwQuizTaskRegistry__?: Registry };
    const shared = (global.__wwQuizTaskRegistry__ ??= { version: 3, quizTypes: [], listeners: [] });
    shared.pendingSubtypes ??= new Map();
    shared.tasks ??= new Set();
    shared.results ??= new Set();
    shared.memberListeners ??= new Set();
    return shared as Registry & Required<Pick<Registry, "tasks" | "results" | "memberListeners">>;
}

function notifyMembers() {
    const shared = registry();
    if (shared.notifyScheduled) return;
    shared.notifyScheduled = true;
    queueMicrotask(() => {
        shared.notifyScheduled = false;
        shared.memberListeners.forEach((listener) => listener());
    });
}

/** Adds a task to the registry or removes it. */
export function setQuizTaskConnected(task: QuizTaskElement, connected: boolean) {
    const { tasks } = registry();
    if (connected === tasks.has(task)) return;
    if (connected) tasks.add(task);
    else tasks.delete(task);
    notifyMembers();
}

/** Calls `listener` whenever tasks or Task Results widgets come or go. Returns the function that stops it. */
export function onQuizMembersChanged(listener: () => void) {
    const { memberListeners } = registry();
    memberListeners.add(listener);
    return () => void memberListeners.delete(listener);
}

const byDocumentOrder = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

/** The Task Results widget that grades a task: the first that follows it, else the last one; null for a task that stands alone. */
export function resultsOf(task: Element): QuizResultsElement | null {
    if (!task.isConnected) return null;
    const root = task.getRootNode();
    const results = [...registry().results]
        .filter((element) => element.isConnected && element.getRootNode() === root)
        .sort(byDocumentOrder);
    return (
        results.find((element) => task.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) ??
        results.at(-1) ??
        null
    );
}

/** The tasks that are numbered together with a task, in document order. */
export function taskGroupOf(task: QuizTaskElement) {
    const results = resultsOf(task);
    const root = task.getRootNode();
    return [...registry().tasks]
        .filter((other) => other.isConnected && other.getRootNode() === root && resultsOf(other) === results)
        .sort(byDocumentOrder);
}
