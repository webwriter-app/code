import { css } from "lit";

/** The parts of a code exercise: task frame, Input field, tests, result and the authoring panel. */
export const exerciseStyle = css`
    .layout[data-frame] {
        grid-template-rows: max-content minmax(4rem, 1fr) max-content max-content;
    }

    [hidden] {
        display: none !important;
    }

    .frame {
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-x-small);
        padding: var(--sl-spacing-small);
        border-bottom: solid 1px var(--sl-color-neutral-300);
    }

    .task-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sl-spacing-2x-small);
        font-size: var(--sl-font-size-small);
        color: var(--sl-color-neutral-700);
    }

    .task-header .title {
        font-weight: 600;
        color: var(--sl-color-neutral-900);
    }

    .badge {
        display: inline-flex;
        align-items: center;
        gap: var(--sl-spacing-3x-small);
        padding: 0 var(--sl-spacing-x-small);
        border-radius: var(--sl-border-radius-pill);
        background: var(--sl-color-neutral-100);
        font-size: var(--sl-font-size-x-small);
    }

    .badge.warning,
    .unanswered {
        color: var(--sl-color-warning-800);
    }

    .prompt ::slotted(p) {
        margin: 0;
    }

    .hint summary {
        cursor: pointer;
        color: var(--ww-link-color, var(--sl-color-primary-700));
        font-size: var(--sl-font-size-small);
    }

    .authoring {
        position: relative;
        padding: var(--sl-spacing-x-small);
        border: dashed 1px var(--sl-color-neutral-400);
        border-radius: var(--sl-border-radius-medium);
    }

    .authoring-label {
        display: block;
        font-size: var(--sl-font-size-x-small);
        font-weight: 600;
        color: var(--sl-color-neutral-600);
    }

    .stdin-field {
        flex: 1 0 100%;
        display: flex;
        align-items: flex-start;
        gap: var(--sl-spacing-x-small);
    }

    .stdin-field textarea,
    .exercise-editor textarea,
    .exercise-editor input:not([type="checkbox"]) {
        flex: 1;
        min-inline-size: 0;
        box-sizing: border-box;
        padding: var(--sl-spacing-2x-small);
        font: inherit;
    }

    .stdin-field textarea,
    .exercise-editor .code {
        font-family: var(--sl-font-mono);
        font-size: var(--sl-font-size-small);
    }

    .tests,
    .task-actions,
    .rubric-checklist,
    .result,
    .solution,
    .feedback,
    .exercise-editor {
        border-top: solid 1px var(--sl-color-neutral-300);
        padding: var(--sl-spacing-x-small);
    }

    .tests-head,
    .task-actions,
    .editor-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sl-spacing-x-small);
    }

    .tests-status {
        font-size: var(--sl-font-size-small);
    }

    .test-list,
    .test-editors {
        list-style: none;
        margin: var(--sl-spacing-x-small) 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-3x-small);
    }

    .test summary,
    .hidden-tests {
        display: flex;
        align-items: center;
        gap: var(--sl-spacing-2x-small);
        min-block-size: 1.75rem;
        cursor: pointer;
        font-size: var(--sl-font-size-small);
    }

    .hidden-tests {
        cursor: default;
    }

    .test-icon {
        flex: none;
        color: var(--sl-color-neutral-500);
    }

    .test[data-state="passed"] .test-icon {
        color: var(--sl-color-success-600);
    }

    .test[data-state="failed"] .test-icon {
        color: var(--sl-color-danger-600);
    }

    .test-details {
        display: grid;
        gap: var(--sl-spacing-2x-small);
        padding: var(--sl-spacing-2x-small) 0 var(--sl-spacing-x-small) 1.5rem;
    }

    .test-text-label {
        display: block;
        font-size: var(--sl-font-size-x-small);
        color: var(--sl-color-neutral-600);
    }

    .test-text pre,
    .solution pre {
        margin: 0;
        padding: var(--sl-spacing-2x-small);
        background: var(--sl-color-neutral-50);
        border-radius: var(--sl-border-radius-small);
        font-family: var(--sl-font-mono);
        font-size: var(--sl-font-size-small);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .test-text mark {
        background: var(--sl-color-warning-200);
        color: inherit;
        outline: solid 1px var(--sl-color-warning-600);
    }

    .result {
        display: flex;
        align-items: center;
        gap: var(--sl-spacing-x-small);
        font-weight: 600;
    }

    .result[data-state="correct"] {
        color: var(--sl-color-success-700);
    }

    .result[data-state="partial"] {
        color: var(--sl-color-warning-700);
    }

    .result[data-state="incorrect"] {
        color: var(--sl-color-danger-700);
    }

    .result[data-state="grading"],
    .result[data-state="ungraded"] {
        font-weight: normal;
        color: var(--sl-color-neutral-700);
    }

    .result .points {
        font-weight: normal;
        color: var(--sl-color-neutral-700);
    }

    .rubric-checklist {
        margin: 0;
        border-inline: none;
        border-bottom: none;
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-2x-small);
    }

    .solution summary,
    .exercise-editor > summary {
        cursor: pointer;
        font-size: var(--sl-font-size-small);
        font-weight: 600;
    }

    .exercise-editor-body {
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-x-small);
        padding-block-start: var(--sl-spacing-x-small);
    }

    .test-editor fieldset {
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-2x-small);
        margin: 0;
        border: solid 1px var(--sl-color-neutral-300);
        border-radius: var(--sl-border-radius-medium);
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: var(--sl-spacing-3x-small);
        font-size: var(--sl-font-size-small);
    }

    .check-field {
        display: flex;
        align-items: center;
        gap: var(--sl-spacing-2x-small);
        font-size: var(--sl-font-size-small);
    }

    .note {
        margin: 0;
        font-size: var(--sl-font-size-small);
        color: var(--sl-color-warning-800);
    }

    @media (pointer: coarse) {
        .test summary,
        .tests sl-button::part(base),
        .task-actions sl-button::part(base) {
            min-block-size: 2.75rem;
        }
    }

    @media print {
        .tests-head sl-button,
        .task-actions,
        .exercise-editor,
        .stdin-field textarea {
            display: none;
        }

        .test details {
            display: contents;
        }
    }
`;
