import { customElement } from "lit/decorators.js";
import { Code } from "../components/code-template";
import { htmlModule } from "../model/html/html-module";
import { sourceConversions } from "../model/source-files";

/**
 * Live HTML editor: readers edit an HTML page or fragment, which may include `<style>` and `<script>`, and press Run to render it below the code; add `autorun` to show it at once. Each Run renders in a fresh sandboxed frame that allows scripts and nothing else, so `alert`, pop-ups and form submission do not work. Attach event handlers with `addEventListener` in a `<script>`; inline `on…` attributes and `document.write` are not supported. Images and other files the page loads need network access unless they are data URLs. The `output` and `failed` signals stay empty and false.
 *
 * @part editor - The code editor.
 * @part output - The area for results, console lines and tables.
 * @part preview - The frame that shows the rendered page.
 */
@customElement("webwriter-code-html")
export class WebwriterCodeHtml extends Code {
    static convertFrom = sourceConversions("html").convertFrom;
    static convertTo = sourceConversions("html").convertTo;

    constructor() {
        super(htmlModule);
    }
}
