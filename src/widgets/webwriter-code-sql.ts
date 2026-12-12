import { execute } from "../model/sql/sql-runtime";
import { sqlWorker, sqlWasm } from "../model/sql/sql-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { SQLite, sql } from "@codemirror/lang-sql";
import { computed, signal } from "@webwriter/lit";
import { css, html } from "lit";
import type { PropertyValues } from "lit";
import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import type { SqlTable } from "../model/sql/sql-runtime";
import { sourceConversions } from "../model/source-files";

/**
 * SQLite cell (sql.js) for practising SQL: every Run starts with an empty in-memory database, so the program must create and fill its tables before it queries them. Each statement that returns rows, such as `SELECT`, gets its own result table with up to 500 rows. `NULL` values are shown as `NULL` and blobs as hexadecimal `X'…'` literals.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-sql")
export class WebwriterCodeSql extends Code {
    static convertFrom = sourceConversions("sql").convertFrom;
    static convertTo = sourceConversions("sql").convertTo;

    static styles = [
        Code.styles,
        css`
            .table-results {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: var(--sl-spacing-x-small);
                padding: var(--sl-spacing-x-small);
            }

            .table-wrapper {
                overflow: auto;
                max-block-size: 16rem;
                border: 1px solid var(--sl-color-neutral-300);
            }

            .table-wrapper:focus-visible {
                outline: 2px solid var(--ww-theme-accent-1, var(--sl-color-primary-600));
                outline-offset: -2px;
            }

            @media print {
                .table-wrapper {
                    overflow: visible;
                    max-block-size: none;
                    break-inside: avoid;
                }

                tr {
                    break-inside: avoid;
                }
            }

            table {
                min-inline-size: 100%;
                border-collapse: separate;
                border-spacing: 0;
                font-family: var(--sl-font-mono);
                font-size: var(--sl-font-size-small);
            }

            caption,
            th,
            td {
                padding: var(--sl-spacing-2x-small) var(--sl-spacing-x-small);
                text-align: start;
            }

            caption,
            th {
                font-weight: 600;
            }

            th,
            td {
                border-block-end: 1px solid var(--sl-color-neutral-300);
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            th {
                background: var(--sl-color-neutral-100);
            }

            .row-note {
                margin: 0;
            }
        `,
    ];

    static signals = {
        ...Code.signals,
        /** The first result table of the last run as `{columns, rows}` with string cells (`NULL` as "NULL"), or null when no statement is a query. */
        table: { shape: "table", label: "Result table" },
    };

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [sqlWorker, sqlWasm]);
    }

    #table = signal<{ columns: string[]; rows: string[][] } | null>(null);

    constructor() {
        super({
            name: "SQL",
            languageExtension: sql({ dialect: SQLite }),
            execute,
            input: false,
        });
        this.signals = { ...this.signals, table: computed(() => this.#table.get()) };
    }

    protected willUpdate(changed: PropertyValues) {
        super.willUpdate(changed);
        if (changed.has("results")) {
            const first = (this.results as SqlTable[])[0];
            this.#table.set(first ? { columns: first.columns, rows: first.rows } : null);
        }
    }

    protected Result() {
        const tables = this.results as SqlTable[];
        return html`
            <div class="table-results">
                ${tables.map(
                    ({ columns, rows, hasMore }, index) => html`
                        <div class="table-wrapper" role="region" tabindex="0" aria-labelledby="result-${index}">
                            <table>
                                <caption id="result-${index}">
                                    ${this.msg("Query result")} ${index + 1}
                                </caption>
                                <thead>
                                    <tr>
                                        ${columns.map((column) => html`<th scope="col">${column}</th>`)}
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rows.map(
                                        (row) =>
                                            html`<tr>
                                                ${row.map((value) => html`<td>${value}</td>`)}
                                            </tr>`,
                                    )}
                                    ${rows.length
                                        ? ""
                                        : html`<tr>
                                              <td colspan=${columns.length}>${this.msg("No rows")}</td>
                                          </tr>`}
                                </tbody>
                            </table>
                        </div>
                        ${hasMore
                            ? html`<p class="row-note">${this.msg("Only the first 500 rows are shown.")}</p>`
                            : ""}
                    `,
                )}
            </div>
        `;
    }
}
