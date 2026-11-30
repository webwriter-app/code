import { execute } from "../model/prolog/prolog-runtime";
import { prologWorker } from "../model/prolog/prolog-assets";
import { offlineRuntimeAssets } from "../model/runtime-assets";
import { prolog } from "codemirror-lang-prolog";
import { css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { Code } from "../components/code-template";
import { sourceConversions } from "../model/source-files";

/**
 * Prolog cell (Tau Prolog): the program holds facts and rules, and Run answers the query in `goal`. Each solution is listed with its variable bindings (up to 100), or `false.` when there is none. The `lists` library is loaded. Text that the program writes, such as with `write/1`, appears before the answers.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 */
@customElement("webwriter-code-prolog")
export class WebwriterCodeProlog extends Code {
    static convertFrom = sourceConversions("prolog").convertFrom;
    static convertTo = sourceConversions("prolog").convertTo;

    static styles = [
        Code.styles,
        css`
            label {
                flex: 1 0 100%;
                display: flex;
                align-items: center;
                gap: var(--sl-spacing-x-small);
            }

            input {
                flex: 1;
                min-inline-size: 0;
                padding: var(--sl-spacing-2x-small);
                font: inherit;
                font-family: var(--sl-font-mono);
            }
        `,
    ];

    static offlineAssets(element: Element) {
        return offlineRuntimeAssets(element, [prologWorker]);
    }

    /** Required. The query that Run answers, as Prolog text such as `grandparent(ada, Who).`; a leading `?-` and the final period are optional. Readers can change it in the Query field. */
    @property({ type: String, reflect: true })
    accessor goal = "";

    constructor() {
        super({
            name: "Prolog",
            languageExtension: prolog(),
            execute,
        });
    }

    protected renderRunInput() {
        return html`
            <label>
                ${this.msg("Query")}
                <input
                    type="text"
                    spellcheck="false"
                    autocapitalize="off"
                    autocomplete="off"
                    .value=${live(this.goal ?? "")}
                    @input=${(event: Event) => {
                        this.goal = (event.currentTarget as HTMLInputElement).value;
                    }}
                    @keydown=${(event: KeyboardEvent) => {
                        if (event.key !== "Enter" || event.isComposing) return;
                        event.preventDefault();
                        void this.runCode();
                    }}
                />
            </label>
        `;
    }
}
