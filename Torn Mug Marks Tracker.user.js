// ==UserScript==
// @name         Torn Mug Marks Tracker
// @namespace    https://github.com/ShavedW00kie/
// @version      1.0.10
// @description  Torn mug result capture, manual history, resilient Google Sheets synchronization
// @author       ShavedW00kie (Torn: ThaWookie [2954173] )
// @license      BSD-3-Clause
// @match        https://www.torn.com/*
// @grant        GM_info
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @connect      api.torn.com
// @grant        GM.xmlHttpRequest
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @run-at       document-end
// @noframes
// ==/UserScript==

(async function (GM_info) {
'use strict';
if (window.top!==window.self || !/^https:\/\/(www\.)?torn\.com$/.test(location.origin) || !(location.hostname==='www.torn.com')) return;

/**
 * File: userscript-debugger-module.js
 * Version: 1.0.5
 * Module ID: userscript-debugger-module
 * 2026-12-12: preserve named counters, filter private fields before clipping,
 * stop on focus loss or detach, batch watch paints and isolate debugger UI.
 * In-memory only. No network, storage, interception or independent matches.
 * Send reviewed event names, numeric counts/statuses and route templates only.
 * Never supply page text, raw responses, secrets, proxies or personal data.
 * Filters cannot identify arbitrary prose or private application identifiers.
 * Structural selectors are best effort. Review reports before sharing.
 * Limits below count UTF-16 units. Copy includes all retained entries.
 * Sample up to 8 changes per delivery, retain 40. Re-pick after replacement.
 * Host owns settings, donations and teardown. If GM_info.script.name is
 * unavailable use the literal host name. Bind once per mounted settings row.
 * Keep the toggle and Copy Logs to Clipboard beside the support controls.
 * Frozen API. log(message, level="INFO"), info/warn/error(message), clear(),
 * stopInspection() and destroy() return undefined. toggleView() returns
 * visibility. inspect(), inspectElement(node) and watchElement(node=selection)
 * return success booleans. getInspectionReport() returns plain text.
 * copy(button=null) and copyInspection(button=null) resolve to booleans.
 * Only use inspection on the page the user opened and is actively viewing.
 * Blur ends selection. Stop watch retains only selection lifecycle tracking.
 * Clipboard fallback briefly creates a read-only textarea in the page.
 * Reserved count labels are literal only as keys. Other ambiguous credential-
 * shaped names get distinct masked labels. No raw headers or stack traces.
 * Advanced Modular Userscript Debugger with optional DOM Inspector
 * Author: ShavedW00kie (Torn: ThaWookie [2954173] )
 * Namespace: https://github.com/ShavedW00kie/
 * Target: Embedded inside a Torn.com userscript IIFE (desktop and TornPDA).
 * License: BSD-3-Clause
 *
 * Copyright (c) 2026 ShavedW00kie
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software
 *    without specific prior written permission.
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 *
 * Integration inside the host userscript's IIFE, AFTER this function definition:
 *   const MyDebug = initializeModularDebugger(GM_info.script.name);
 *   MyDebug.log("Ready");
 *   bugButton.addEventListener("click", () => MyDebug.toggleView());
 *   copyButton.addEventListener("click", function () { void MyDebug.copy(this); });
 *   // Optional: MyDebug.inspect(), MyDebug.inspectElement(element),
 *   // MyDebug.watchElement(element), MyDebug.stopInspection(), MyDebug.destroy().
 *
 * This file is a source module, not an independently installable userscript.
 * The host userscript supplies its own ==UserScript== metadata and IIFE.
 */
function initializeModularDebugger(scriptNamespace) {
    "use strict";
    if (scriptNamespace === undefined) scriptNamespace = "App";


    const randomId = (() => {
        try {
            if (typeof crypto !== "undefined" && crypto.randomUUID) {
                return crypto.randomUUID().replace(/-/g, "");
            }
        } catch (_) { /* WebView fallback. */ }
        return Math.random().toString(36).slice(2) + Date.now().toString(36);
    })();
    const id = `tw-debug-${randomId}`;
    const LIMITS = Object.freeze({
        buffer: (10 * 1024 * 1024) - (900 * 1024),
        entry: 64 * 1024,
        renderEntries: 180,
        renderChars: 128 * 1024,
        report: 15000,
        html: 6000,
        parents: 6,
        children: 12,
        nodes: 65,
        mutations: 40
    });
    const state = {
        logs: [], head: 0, length: 0, destroyed: false, 
        controls: new Map(), frames: new Set(), statuses: new Map(), resizeObserver: null,
        root: null, logArea: null, inspector: null, inspectorText: null,
        style: null, statusBar: null, highlight: null,
        panelMode: "logs", selected: null, picking: false,
        watching: false, changeLog: [],
        observer: null, parentObserver: null, uiObserver: null,
        observedBody: null, renderPending: false,
        pendingMutations: 0, mutationLogPending: false,
        viewportListeners: false, highlightPending: false
    };
    const SENSITIVE = /(?:key$|headers?|payload|postdata|requestbody|response(?!Status|Time|Code|Count)|body$|private|^form|formData|value$|^text$|pageText|innerText|textContent|html|stack|url|href|query|^data$|api[_-]?key|apikey|token|auth|authorization|cookie|secret|passwd|password|csrf|session|bearer|credential|client[_-]?secret|refresh[_-]?token|access[_-]?token)/i;
    const SAFE_ATTRIBUTES = new Set([
        "id", "class", "role", "type", "aria-expanded",
        "aria-hidden", "data-testid", "data-test", "data-role", "data-state"
    ]);

    /* ---------- Redacted, bounded logging ---------- */
    const counters = new Set(["outsideContainer", "comparisonErrors"]);
    const namespace = typeof scriptNamespace === "string" ? redact(scriptNamespace) : "App";
    function redact(value) {
        const text = String(value);
        // Drop whole credential-bearing lines, including multi-cookie tails.
        // Match each assignment name once even on long repeated input.
        const clean = /[:=]|\b(?:bearer|basic|apikey)\s/i.test(text) ?
            text.split(/\r?\n/).map(line => {
                if (/\b(?:bearer|basic|apikey)\s/i.test(line)) return "[REDACTED]";
                const assignment = /(?:^|[^\w-])([\w-]+)["']?\s*[:=]/g;
                let match;
                while ((match = assignment.exec(line))) {
                    if (SENSITIVE.test(match[1])) return "[REDACTED]";
                    assignment.lastIndex--; // Reuse the delimiter for chained assignments.
                }
                return line;
            }).join("\n") : text;
        return clean
            .replace(/(?:[a-z][\w+.-]{0,20}:\/\/|\/\/|(?:^|\s)\/[^\s?]*[?#]|\?\w+=|\b(?:data|javascript|mailto):)[^\s]*/gi, "[URL OMITTED]")
            .replace(/(^|[^A-Za-z0-9])[A-Za-z0-9]{16}(?![A-Za-z0-9])/g, "$1[POSSIBLE KEY REDACTED]");
    }
    function fieldName(result, key) {
        const base = counters.has(key) ? key : trim(redact(key), 160);
        let name = base;
        for (let i = 2; Object.prototype.hasOwnProperty.call(result, name); i++) name = base + "#" + i;
        return name;
    }

    // Does not call getters or toJSON. Proxies can still execute traps; never
    // deliberately pass hostile proxies to an in-process diagnostic function.
    function safeSerialize(value) {
        let remaining = 240;
        const path = new WeakSet();
        function visit(item, depth) {
            if (--remaining < 0) return "[Traversal limit]";
            if (typeof item === "string") return trim(redact(item), 8192);
            if (typeof item === "number" && /^\d{16}$/.test(String(item))) return "[POSSIBLE KEY REDACTED]";
            if (item === null || typeof item === "boolean" || typeof item === "number") return item;
            if (typeof item === "undefined") return "[undefined]";
            if (typeof item === "bigint" || typeof item === "symbol") return redact(item);
            if (typeof item === "function") return "[Function]";
            if (path.has(item)) return "[Circular]";
            if (depth >= 5) return "[Depth limit]";
            path.add(item);
            try {
                const result = Object.create(null);
                let count = 0;
                // Lazy stack formatting can invoke custom message/name getters.
                if (item instanceof Error) {
                    for (const key of ["name", "message"]) {
                        const d = Object.getOwnPropertyDescriptor(item, key);
                        result[key] = d && "value" in d ? visit(d.value, depth + 1) : "[Unavailable/accessor]";
                    }
                    result.stack = "[REDACTED]";
                }
                if (typeof Node === "function" && item instanceof Node) return "[DOM omitted]";
                // for-in permits early exit without allocating Object.keys for
                // every property. Reflection itself is not a hard time limit.
                for (const key in item) {
                    if (!Object.prototype.hasOwnProperty.call(item, key)) continue;
                    if (++count > 40 || remaining <= 0) { result["[Truncated]"] = true; break; }
                    const descriptor = Object.getOwnPropertyDescriptor(item, key);
                    if (item instanceof Error && ["name", "message", "stack"].includes(key)) continue;
                    result[fieldName(result, key)] = SENSITIVE.test(key) ? "[REDACTED]"
                        : descriptor && "value" in descriptor ? visit(descriptor.value, depth + 1) : "[Accessor omitted]";
                }
                return result;
            } catch (_) { return "[Unserializable]"; }
            finally { path.delete(item); }
        }
        try {
            if (typeof value === "string") return trim(redact(value), LIMITS.entry);
            return JSON.stringify(visit(value, 0));
        } catch (_) { return "[Unserializable]"; }
    }
    function scheduleFrame(callback) {
        if (state.destroyed) return;
        if (typeof requestAnimationFrame !== "function") { callback(); return; }
        const handle = requestAnimationFrame(() => {
            state.frames.delete(handle);
            if (!state.destroyed) callback();
        });
        state.frames.add(handle);
    }
    function trim(text, max) {
        text = String(text);
        return text.length > max ? `${text.slice(0, Math.max(0, max - 17))}[TRUNCATED]` : text;
    }
    function log(message, level = "INFO") {
        if (state.destroyed) return;
        const label = typeof level === "string" && /^(INFO|WARN|ERROR|DEBUG)$/i.test(level) ? level.toUpperCase() : "INFO";
        const timestamp = new Date().toISOString();
        const entry = trim(`[${timestamp}] [${label}] ${safeSerialize(message)}`, LIMITS.entry);
        const size = entry.length + 1;
        while (state.head < state.logs.length && state.length + size > LIMITS.buffer) {
            state.length -= state.logs[state.head].length + 1;
            state.logs[state.head++] = null; // Release pruned strings immediately.
        }
        if (state.head > 2048) { state.logs = state.logs.slice(state.head); state.head = 0; }
        state.logs.push(entry);
        state.length += size;
        queueRender();
    }
    const info = message => log(message, "INFO");
    const warn = message => log(message, "WARN");
    const error = message => log(message, "ERROR");
    function clear() {
        state.logs.length = 0;
        state.head = 0;
        state.length = 0;
        renderLogs();
    }
    function queueRender() {
        if (!state.logArea || !state.root || state.root.hidden || state.panelMode !== "logs") return;
        if (state.renderPending) return;
        state.renderPending = true;
        scheduleFrame(() => { state.renderPending = false; renderLogs(); });
    }
    function renderLogs() {
        if (state.destroyed || !state.root || state.root.hidden || !state.logArea || !state.logArea.isConnected || state.panelMode !== "logs") return;
        const subset = [];
        let chars = 0;
        for (let i = state.logs.length - 1; i >= state.head && subset.length < LIMITS.renderEntries; i--) {
            if (chars + state.logs[i].length + 1 > LIMITS.renderChars) break;
            subset.unshift(state.logs[i]); chars += state.logs[i].length + 1;
        }
        const skipped = state.logs.length - state.head - subset.length;
        state.logArea.textContent = (skipped ? `[${skipped} earlier entries retained for copying]\n` : "") + subset.join("\n");
        state.logArea.scrollTop = state.logArea.scrollHeight;
    }

    /* ---------- Clipboard (Tampermonkey, TornPDA, browser) ---------- */
    function copyFallback(text) {
        if (!document.body) return false;
        const input = document.createElement("textarea");
        const previousFocus = document.activeElement;
        const selection = typeof window.getSelection === "function" ? window.getSelection() : null;
        const ranges = [];
        if (selection) for (let i = 0; i < selection.rangeCount; i++) ranges.push(selection.getRangeAt(i).cloneRange());
        let caret = null;
        try { if (previousFocus && typeof previousFocus.selectionStart === "number") caret = [previousFocus.selectionStart, previousFocus.selectionEnd, previousFocus.selectionDirection]; } catch (_) {}
        markUI(input);
        input.value = text;
        input.readOnly = true;
        input.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;z-index:-1";
        try {
            document.body.appendChild(input);
            input.focus();
            input.select();
            input.setSelectionRange(0, text.length);
            return Boolean(document.execCommand("copy"));
        } catch (_) { return false; }
        finally {
            input.remove();
            try { if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
                if (caret) previousFocus.setSelectionRange(...caret);
                else if (selection) { selection.removeAllRanges(); ranges.forEach(range => selection.addRange(range)); } } catch (_) { /* Non-focusable element. */ }
        }
    }
    async function writeClipboard(text) {
        try {
            if (typeof GM_setClipboard === "function") {
                if (await Promise.resolve(GM_setClipboard(text, "text")) !== false) return true;
            }
        } catch (_) { /* Try modern manager. */ }
        try {
            if (typeof GM !== "undefined" && typeof GM.setClipboard === "function") {
                if (await GM.setClipboard(text, "text") !== false) return true;
            }
        } catch (_) { /* Try browser APIs. */ }
        try {
            if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (_) { /* Restricted WebView. */ }
        return copyFallback(text);
    }
    function showCopyResult(button, result) {
        if (state.destroyed || !button || !button.isConnected) return;
        let saved = state.statuses.get(button);
        if (saved) clearTimeout(saved.timer);
        else saved = { nodes: Array.from(button.childNodes), timer: null };
        button.textContent = result;
        // This timer is only UI feedback, never element discovery or polling.
        saved.timer = setTimeout(() => {
            button.replaceChildren(...saved.nodes);
            state.statuses.delete(button);
        }, 1300);
        state.statuses.set(button, saved);
    }
    async function copy(button = null) {
        if (!active()) return false;
        const text = state.logs.slice(state.head).join("\n");
        if (!text) { showCopyResult(button, "Empty"); return false; }
        const success = await writeClipboard(text);
        showCopyResult(button, success ? "Copied!" : "Failed");
        if (!success) warn("Clipboard unavailable. Open debugger to select and copy manually.");
        return success;
    }

    /* ---------- Safe DOM descriptions ---------- */
    function isElement(node) { return Boolean(node && node.nodeType === 1 && node.tagName); }
    function tag(node) { return isElement(node) ? redact(node.tagName.toLowerCase()) : "(none)"; }
    function safeToken(name) {
        return /^[\w-]+$/.test(name) && !SENSITIVE.test(name) && redact(name) === name;
    }
    function firstChildren(element) {
        const list = [];
        for (let child = element.firstElementChild; child && list.length < LIMITS.children; child = child.nextElementSibling) {
            if (!isOurUI(child)) list.push(child);
        }
        return list;
    }
    function describe(node) {
        if (!isElement(node) || isOurUI(node)) return "(none)";
        let text = tag(node);
        const nodeId = node.getAttribute("id");
        if (nodeId && safeToken(nodeId)) text += `#${trim(redact(nodeId), 50)}`;
        const classes = Array.from(node.classList || []).filter(name => safeToken(name)).slice(0, 3);
        if (classes.length) text += "." + classes.map(name => trim(redact(name), 48)).join(".");
        return trim(text, 180);
    }
    function selectorSegment(node) {
        if (!isElement(node)) return "";
        const nodeId = node.getAttribute("id");
        if (nodeId && /^[A-Za-z_][\w-]{0,60}$/.test(nodeId) && safeToken(nodeId)) {
            return `#${nodeId}`;
        }
        let part = tag(node);
        const classNames = Array.from(node.classList || [])
            .filter(name => /^[A-Za-z_][\w-]{0,45}$/.test(name) && safeToken(name))
            .slice(0, 2);
        part += classNames.map(name => `.${name}`).join("");
        if (node.parentElement) {
            const same = Array.from(node.parentElement.children).filter(sibling => sibling.tagName === node.tagName);
            if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
        }
        return part;
    }
    function makeSelector(element) {
        const segments = [];
        let current = element;
        for (let step = 0; step < LIMITS.parents && isElement(current); step++) {
            const segment = selectorSegment(current);
            segments.unshift(segment);
            if (segment.startsWith("#")) break;
            current = current.parentElement;
        }
        const selector = segments.join(" > ");
        if (selector.length > 500) return "(selector exceeds safe length)";
        if (redact(selector) !== selector) return "(selector omitted: possible credential)";
        return selector;
    }
    function safeAttributeText(element) {
        const result = [];
        if (!isElement(element)) return "";
        for (const attr of Array.from(element.attributes || [])) {
            if (!SAFE_ATTRIBUTES.has(attr.name) || SENSITIVE.test(attr.name)) continue;
            if (!attr.value.split(/\s+/).every(safeToken)) continue;
            if (attr.name !== "class" && /\s/.test(attr.value)) continue;
            result.push(`${attr.name}="${escapeHTML(trim(redact(attr.value), 90))}"`);
            if (result.length >= 8) break;
        }
        return result.length ? ` ${result.join(" ")}` : "";
    }
    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[character]);
    }
    function structuralHTML(element) {
        let budget = LIMITS.nodes;
        const skip = /^(script|style|noscript|template|iframe|object|embed)$/i;
        function recurse(node, depth) {
            if (!isElement(node) || budget-- <= 0) return "";
            const name = tag(node);
            const open = `<${name}${safeAttributeText(node)}>`;
            if (skip.test(name)) return `${open}[contents omitted]</${name}>`;
            if (depth >= 2) return `${open}[descendants omitted]</${name}>`;
            const kids = firstChildren(node);
            const nested = kids.map(child => recurse(child, depth + 1)).join("\n");
            const note = node.children.length > LIMITS.children ? "\n[additional children omitted]" : "";
            return `${open}${nested ? `\n${nested}${note}\n` : "[text omitted]"}</${name}>`;
        }
        return trim(recurse(element, 0), LIMITS.html);
    }
    function reactRootHint(element) {
        let node = element;
        for (let i = 0; i < LIMITS.parents && isElement(node); i++, node = node.parentElement) {
            const candidateId = node.getAttribute("id") || "";
            if (/^(?:react-root|root|__next)$/i.test(candidateId) || node.hasAttribute("data-reactroot")) {
                return `${describe(node)} (heuristic only)`;
            }
        }
        return "Not detected (does not rule out React)";
    }
    function getInspectionReport() {
        const element = state.selected;
        if (!active() || !isElement(element) || !element.isConnected) return "No element selected.";
        const ancestors = [];
        let ancestor = element.parentElement;
        for (let i = 0; i < LIMITS.parents && isElement(ancestor); i++, ancestor = ancestor.parentElement) {
            ancestors.push(`  ${i + 1}. ${describe(ancestor)}`);
        }
        const children = firstChildren(element)
            .map((child, index) => `  ${index + 1}. ${describe(child)}`);
        const page = typeof location !== "undefined" && location.hostname === "www.torn.com"
            ? "www.torn.com" : "(origin omitted)";
        return trim([
            `DOM INSPECTION | ${redact(namespace)}`,
            `Time: ${new Date().toISOString()}`,
            `Page (path and query omitted): ${redact(page)}`,
            `Selected: ${describe(element)}`,
            `Connected: ${element.isConnected}`,
            `Selector (best effort): ${makeSelector(element)}`,
            `React container hint: ${reactRootHint(element)}`,
            `Parent chain:\n${ancestors.join("\n") || "  (none)"}`,
            `Immediate children (${element.children.length}):\n${children.join("\n") || "  (none)"}`,
            `Sibling context: previous=${describe(element.previousElementSibling)}, next=${describe(element.nextElementSibling)}`,
            `Structural preview (text nodes, form values, URLs and scripts omitted; review attributes before sharing):\n${structuralHTML(element)}`,
            `Recent observed mutations (${state.changeLog.length}):\n${state.changeLog.join("\n") || "  (none)"}`
        ].join("\n\n"), LIMITS.report);
    }

    /* ---------- On-demand DOM selection and mutation watch ---------- */
    function active() {
        return !state.destroyed && typeof document !== "undefined" && !document.hidden &&
            (typeof document.hasFocus !== "function" || document.hasFocus());
    }
    function markUI(node) { node.setAttribute("data-tw-debug-ui", ""); }
    function isOurUI(node) {
        return Boolean(isElement(node) && ((node.closest && node.closest("[data-tw-debug-ui]")) ||
            (state.root && state.root.contains(node)) || node === state.highlight));
    }
    function leavePage() {
        if (state.selected || state.picking || state.panelMode === "inspect") stopInspection();
    }
    function onVisibility() { if (!active()) leavePage(); }
    function ensureHighlight() {
        if (state.destroyed || !state.selected || !state.root || state.root.hidden || state.panelMode !== "inspect") return null;
        if (state.highlight && state.highlight.isConnected) return state.highlight;
        if (!document.body) return null;
        const node = document.createElement("div");
        markUI(node);
        node.setAttribute("aria-hidden", "true");
        node.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #00dbff;box-shadow:0 0 0 1px #001e28;box-sizing:border-box;display:none";
        document.body.appendChild(node);
        state.highlight = node;
        return node;
    }
    function updateHighlight() {
        if (!active()) return;
        const marker = ensureHighlight();
        if (!marker) return;
        const node = state.selected;
        if (!isElement(node) || !node.isConnected || !state.root || state.root.hidden || state.panelMode !== "inspect") {
            marker.style.display = "none";
            return;
        }
        const rect = node.getBoundingClientRect();
        marker.style.display = "block";
        marker.style.top = `${rect.top}px`;
        marker.style.left = `${rect.left}px`;
        marker.style.width = `${rect.width}px`;
        marker.style.height = `${rect.height}px`;
    }
    function onViewportChanged() {
        if (state.destroyed || !state.selected || state.highlightPending || state.panelMode !== "inspect") return;
        state.highlightPending = true;
        scheduleFrame(() => {
            state.highlightPending = false;
            updateHighlight();
        });
    }
    function setViewportListeners(enable) {
        if (typeof window === "undefined" || enable === state.viewportListeners) return;
        state.viewportListeners = enable;
        const method = enable ? "addEventListener" : "removeEventListener";
        window[method]("blur", leavePage);
        window[method]("pagehide", leavePage);
        document[method]("visibilitychange", onVisibility);
        window[method]("scroll", onViewportChanged, true);
        window[method]("resize", onViewportChanged);
    }
    function removeHighlight() {
        if (state.highlight) { state.highlight.remove(); state.highlight = null; }
    }
    function updateInspector() {
        if (!state.inspectorText || !active() || state.panelMode !== "inspect") return;
        state.inspectorText.textContent = state.selected ? trim([
            `Selected: ${describe(state.selected)}`,
            `Parent: ${describe(state.selected.parentElement)}`,
            `Children: ${state.selected.children.length}`,
            `Selector: ${makeSelector(state.selected)}`,
            `Connected: ${state.selected.isConnected}`,
            `Watch: ${state.watching ? "ON" : "OFF"} | Changes: ${state.changeLog.length}`
        ].join("\n"), 1100) : "Tap Pick, then tap a Torn page element.\nNo page data is collected until inspection is used.";
        if (state.statusBar) state.statusBar.textContent = state.picking ? "PICK MODE: tap a page element or press Esc" : "Inspector idle";
        updateHighlight();
    }
    function suppressPickAction(event) {
        if (isOurUI(event.target)) return;
        event.stopImmediatePropagation();
        // Preserve the browser synthetic click needed for tap selection.
    }
    function onPickClick(event) {
        if (isOurUI(event.target)) return;
        // Capture before Torn/React click handlers so selecting a link does not navigate.
        event.preventDefault();
        event.stopImmediatePropagation();
        if (isElement(event.target)) inspectElement(event.target);
        stopPicker();
    }
    function onPickKey(event) {
        if (event.key === "Escape") {
            event.stopImmediatePropagation();
            event.preventDefault();
            stopPicker();
            updateInspector();
        }
    }
    function startPicker() {
        if (!active() || !state.root || !state.root.isConnected || state.root.hidden || state.picking) return;
        state.picking = true;
        document.addEventListener("click", onPickClick, true);
        ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup"].forEach(type => document.addEventListener(type, suppressPickAction, { capture: true, passive: false }));
        document.addEventListener("keydown", onPickKey, true);
        updateInspector();
    }
    function stopPicker() {
        if (!state.picking) return;
        state.picking = false;
        document.removeEventListener("click", onPickClick, true);
        ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup"].forEach(type => document.removeEventListener(type, suppressPickAction, true));
        document.removeEventListener("keydown", onPickKey, true);
        updateInspector();
    }
    function stopWatch() {
        if (state.observer) state.observer.disconnect();
        state.observer = null;
        state.watching = false;
        state.pendingMutations = 0;
        updateInspector();
    }
    function handleMutations(mutations) {
        if (!active()) { leavePage(); return; }
        if (!state.watching || !state.selected) return;
        const stamp = new Date().toISOString();
        let changed = 0;
        for (const mutation of mutations) {
            if (changed >= 8) break;
            if (isOurUI(mutation.target)) continue;
            if (mutation.type === "childList" &&
                Array.prototype.every.call(mutation.addedNodes, isOurUI) &&
                Array.prototype.every.call(mutation.removedNodes, isOurUI)) continue;
            const detail = mutation.type === "characterData" ? "text node changed (content omitted)" : mutation.type === "attributes"
                ? `attribute ${mutation.attributeName} on ${describe(mutation.target)}`
                : `childList (+${mutation.addedNodes.length}/-${mutation.removedNodes.length}) on ${describe(mutation.target)}`;
            state.changeLog.push(`[${stamp}] ${detail}`);
            changed++;
        }
        while (state.changeLog.length > LIMITS.mutations) state.changeLog.shift();
        if (changed) {
            state.pendingMutations += changed;
            if (!state.mutationLogPending) {
                state.mutationLogPending = true;
                scheduleFrame(() => {
                    state.mutationLogPending = false;
                    const count = state.pendingMutations;
                    state.pendingMutations = 0;
                    if (!active()) { leavePage(); return; }
                    if (count && state.watching) updateInspector();
                    if (count && state.watching) log(`DOM watch: ${count} sampled change(s) near ${describe(state.selected)}`, "DEBUG");
                });
            }
        }
        checkSelection();
    }
    function parentOf(node) {
        return node.parentNode || (node.nodeType === 11 ? node.host : null);
    }
    function checkSelection() {
        if (!state.selected) return;
        if (!active()) { leavePage(); return; }
        if (!state.selected.isConnected || isOurUI(state.selected)) {
            warn("DOM selection detached or replaced. Pick again.");
            stopInspection();
        } else if (state.ancestors.some((node, i) => node !==
            parentOf(i ? state.ancestors[i - 1] : state.selected))) {
            observeParents();
        }
    }
    function observeParents() {
        if (state.parentObserver) state.parentObserver.disconnect();
        state.ancestors = [];
        if (!state.selected || typeof MutationObserver === "undefined") return;
        state.parentObserver = new MutationObserver(records => {
            if (state.watching) handleMutations(records);
            else checkSelection();
        });
        for (let node = state.selected.parentNode; node; node = parentOf(node)) {
            state.ancestors.push(node);
            state.parentObserver.observe(node, { childList: true });
        }
    }
    function watchElement(element = state.selected) {
        if (!active() || !isElement(element) || isOurUI(element) || !element.isConnected || element === document.documentElement || element === document.body) {
            warn("DOM watch requires a specific element, not the document root/body.");
            return false;
        }
        if (typeof MutationObserver === "undefined") {
            warn("MutationObserver is unavailable in this WebView.");
            return false;
        }
        stopWatch();
        if (element !== state.selected && !inspectElement(element)) return false;
        state.changeLog.length = 0;
        // Observe the chosen subtree and direct child lists along its ancestor chain.
        state.observer = new MutationObserver(handleMutations);
        state.observer.observe(element, {
            attributes: true, childList: true, characterData: true, subtree: true,
            attributeFilter: ["class", "id", "role", "aria-expanded", "hidden", "disabled", "data-state"]
        });
        state.watching = true;
        info(`DOM watch enabled: ${describe(element)}`);
        updateInspector();
        return true;
    }
    function moveSelection(direction) {
        const selected = state.selected;
        if (!isElement(selected)) return;
        const next = direction === "parent" ? selected.parentElement : selected.firstElementChild;
        if (next && next !== document.body && next !== document.documentElement) inspectElement(next);
    }
    function inspectElement(element) {
        if (!active() || !isElement(element) || !element.isConnected || (element.ownerDocument && element.ownerDocument !== document) || isOurUI(element) || !ensureUI()) return false;
        if (state.watching && state.selected !== element) stopWatch();
        state.selected = element;
        observeParents();
        if (state.resizeObserver) state.resizeObserver.disconnect();
        if (typeof ResizeObserver === "function") {
            state.resizeObserver = new ResizeObserver(onViewportChanged);
            state.resizeObserver.observe(element);
        }
        state.changeLog.length = 0;
        showPanel("inspect");
        info(`DOM selected: ${describe(element)} | ${makeSelector(element)}`);
        return true;
    }
    function inspect() {
        if (!active() || !showPanel("inspect")) return false;
        startPicker();
        return true;
    }
    function stopInspection() {
        stopPicker();
        stopWatch();
        state.selected = null;
        if (state.parentObserver) state.parentObserver.disconnect();
        state.parentObserver = null;
        state.ancestors = [];
        if (state.resizeObserver) state.resizeObserver.disconnect();
        state.resizeObserver = null;
        state.changeLog.length = 0;
        removeHighlight();
        setViewportListeners(false);
        if (!state.destroyed && state.root && state.root.isConnected && !state.root.hidden) showPanel("logs");
        state.panelMode = "logs";
        if (state.inspectorText) state.inspectorText.textContent = "";
    }
    async function copyInspection(button = null) {
        if (state.destroyed) return false;
        if (!active() || !state.selected || !state.selected.isConnected) { showCopyResult(button, "No selection"); return false; }
        const result = await writeClipboard(getInspectionReport());
        showCopyResult(button, result ? "Copied!" : "Failed");
        return result;
    }

    /* ---------- Compact UI, created on first use ---------- */
    function createButton(text, label, handler) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        button.title = label;
        button.setAttribute("aria-label", label);
        button.className = `${id}-btn`;
        button.addEventListener("click", handler);
        state.controls.set(button, handler);
        return button;
    }
    function ensureStyles() {
        if (state.destroyed) return;
        if (state.style && state.style.isConnected) return;
        if (!document.head && !document.body) return;
        const style = document.createElement("style");
        markUI(style);
        style.id = `${id}-styles`;
        style.textContent = `
          @keyframes ${id}-reset {from{opacity:.7}to{opacity:1}}
          .${id}-flash{animation:${id}-reset 1.3s ease 1}
          #${id}{position:fixed;right:12px;bottom:12px;width:min(430px,calc(100vw - 24px));
            height:320px;max-height:70vh;display:flex;flex-direction:column;gap:8px;padding:10px;
            background:#191919;color:#e2ffe7;border:1px solid #46db85;border-radius:8px;
            box-shadow:0 6px 25px #0009;box-sizing:border-box;font:12px/1.45 monospace;
            z-index:2147483647;touch-action:manipulation}
          #${id}[hidden],#${id} [hidden]{display:none!important}
          #${id} button{font:11px/1.2 sans-serif;min-height:30px;cursor:pointer}
          #${id} .${id}-btn{border:1px solid #616161;border-radius:4px;background:#292929;
            color:#fff;padding:6px;touch-action:manipulation}
          #${id} .${id}-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
          #${id} .${id}-title{font-weight:bold;flex:1 1 120px;min-width:0;overflow:hidden;text-overflow:ellipsis}
          #${id} .${id}-body{flex:1;min-height:0;overflow:auto;white-space:pre-wrap;
            overflow-wrap:anywhere;user-select:text}
          #${id} .${id}-actions{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:5px}
          #${id} .${id}-status{font-size:11px;color:#ace3fc}
          #${id} button:focus-visible{outline:2px solid #91dfff;outline-offset:2px}
          @media(max-width:480px){#${id}{right:8px;bottom:8px;width:calc(100vw - 16px);
            height:290px;font-size:11px}}
          @media(prefers-reduced-motion:reduce){.${id}-flash{animation:none}}
        `;
        (document.head || document.body).appendChild(style);
        state.style = style;
    }
    function ensureUI() {
        if (state.destroyed || typeof document === "undefined") return false;
        if (state.root && state.root.isConnected && state.observedBody === document.body) { ensureStyles(); return true; }
        if (state.root && !state.uiObserver && state.root.isConnected) { ensureStyles(); return true; }
        if (state.root) releasePanel();
        if (!document.body) return false;
        ensureStyles();
        const root = document.createElement("section");
        markUI(root);
        root.id = id;
        root.hidden = true;
        root.setAttribute("aria-label", `Debug console: ${namespace}`);
        const toolbar = document.createElement("div");
        toolbar.className = `${id}-toolbar`;
        const title = document.createElement("span");
        title.className = `${id}-title`;
        title.textContent = `🪲 ${namespace}`;
        toolbar.append(title,
            createButton("Copy", "Copy logs", function () { void copy(this); }),
            createButton("Clear", "Clear logs", clear),
            createButton("🔍", "Inspect Torn DOM element", inspect),
            createButton("Hide", "Hide debugger", () => toggleView()));
        const logArea = document.createElement("pre");
        logArea.className = `${id}-body`;
        logArea.style.margin = "0";
        const inspector = document.createElement("div");
        inspector.className = `${id}-body`;
        inspector.hidden = true;
        const actions = document.createElement("div");
        actions.className = `${id}-actions`;
        actions.append(
            createButton("Pick", "Pick element by tapping it", startPicker),
            createButton("↑ Parent", "Inspect parent element", () => moveSelection("parent")),
            createButton("↓ Child", "Inspect first child element", () => moveSelection("child")),
            createButton("Watch", "Watch selected element for DOM mutations", () => { watchElement(); }),
            createButton("Stop watch", "Stop recording changes", stopWatch),
            createButton("Copy DOM", "Copy sanitized DOM report", function () { void copyInspection(this); }),
            createButton("Exit", "Close inspector", stopInspection));
        const status = document.createElement("div");
        status.className = `${id}-status`;
        const details = document.createElement("pre");
        details.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;margin:5px 0;font:inherit";
        inspector.append(actions, status, details);
        root.append(toolbar, logArea, inspector);
        document.body.appendChild(root);
        Object.assign(state, { root, logArea, inspector, inspectorText: details, statusBar: status });
        attachUIObserver();
        return true;
    }
    function releasePanel() {
        if (state.uiObserver) state.uiObserver.disconnect();
        state.uiObserver = state.observedBody = null;
        for (const [button, handler] of state.controls) {
            button.removeEventListener("click", handler);
            const saved = state.statuses.get(button);
            if (saved) {
                clearTimeout(saved.timer);
                button.replaceChildren(...saved.nodes);
                state.statuses.delete(button);
            }
        }
        state.controls.clear();
        stopInspection();
        if (state.root) state.root.remove();
        state.root = state.logArea = state.inspector = state.inspectorText = state.statusBar = null;
    }
    function attachUIObserver() {
        if (typeof MutationObserver === "undefined" || !document.body) return;
        if (state.uiObserver) state.uiObserver.disconnect();
        // Only direct children of body, not the constantly changing React subtree.
        state.uiObserver = new MutationObserver(() => {
            if (state.root && (!state.root.isConnected || state.observedBody !== document.body)) {
                releasePanel();
            }
        });
        state.uiObserver.observe(document.body, { childList: true });
        if (document.documentElement) state.uiObserver.observe(document.documentElement, { childList: true });
        state.observedBody = document.body;
    }
    function showPanel(panel) {
        if (!ensureUI()) return false;
        state.root.hidden = false;
        state.panelMode = panel;
        setViewportListeners(panel === "inspect");
        state.logArea.hidden = panel !== "logs";
        state.inspector.hidden = panel !== "inspect";
        if (panel === "logs") renderLogs();
        else updateInspector();
        return true;
    }
    function toggleView() {
        if (!ensureUI()) return false;
        if (!state.root.hidden) {
            // A hidden debugger must not keep an active DOM picker or watch.
            stopInspection();
            state.root.hidden = true;
            return false;
        }
        showPanel("logs");
        return true;
    }

    function destroy() {
        if (state.destroyed) return;
        state.destroyed = true;
        releasePanel();

        for (const handle of state.frames) {
            if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(handle);
        }
        state.frames.clear();
        for (const [button, saved] of state.statuses) {
            clearTimeout(saved.timer);
            button.replaceChildren(...saved.nodes);
        }
        state.statuses.clear();
        if (state.style) state.style.remove();
        removeHighlight();
        state.root = state.logArea = state.inspector = state.inspectorText = state.statusBar = state.style = null;
        clear();
    }

    return Object.freeze({
        log, info, warn, error, copy, clear, toggleView,
        inspect, inspectElement, watchElement, stopInspection,
        getInspectionReport, copyInspection, destroy
    });
}


const MyDebug = initializeModularDebugger(GM_info.script.name);
/* W00kie Command Deck 1.0.0 | Client 1.0.0 | Debugger 1.0.5 | Donation UI 1.4 (inline tip) | API Master Codex 1.0.1 | Usage Guide 1.0.1 | OpenAPI 6.24.1 */
/* Local lifecycle for the host. Only public capabilities cross the DOM. */
let wd=null, wdShared=false, wdSlot=null, wdTip=null;
function wdLocal(target) {
    if (target) wdSlot = target;
    if (wdShared || !wdSlot) {wdTip?.remove();return;}
    if (!wdTip) wdTip = deckSupport('marks');
    if (wdTip.parentNode!==wdSlot) wdSlot.append(wdTip);
    return wdTip;
}
function wdJoin(render, info, change) {
    if(wd){wd.refresh();return;}
    wd=createDeckClient('marks', MyDebug, render, joined=>{
        wdShared=joined;wdLocal();change?.(joined);
    },info);
}
function wdRemove(){
    wd?.destroy();wd=null;wdShared=false;wdTip?.remove();wdSlot=null;
}
function wdReport(ok) {
    if(!wd?.mounted)return;
    const msg=document.querySelector('#wdc-host .wdc-status');
    if(msg){msg.textContent=ok?'Settings saved':'Could not save. Check storage.';msg.classList.toggle('wdc-warn',!ok);}
}
function wdActive(){
    return !document.hidden && (typeof document.hasFocus!=='function'||document.hasFocus());
}

/* W00kie Command Deck client 1.0.0 | BSD-3-Clause | ShavedW00kie
 * An owner offers its existing settings element on the current route.
 * Events have no payload. No settings, authentication or network operations via events. */
function createDeckClient(id, debug, provide, after, describe) {
    "use strict";
    if(!/^[a-z][a-z0-9-]{0,23}$/.test(id))throw TypeError('Invalid Deck client ID');
    const doc = document, marker = doc.createElement("span");
    const findHub = () => doc.getElementById("wdc-host");
    marker.hidden = true;
    marker.dataset.wdcClient = id;
    marker.dataset.wdcProtocol = "1";
    let node, origin, restore, host, claimed = false, ownDebug, opened = false, busy = false;
    const send = name => marker.dispatchEvent(new Event("wdc:" + name, {bubbles:true}));
    function release() {
        if (!node) return;
        const old = node;
        node = null;
        try {
            delete old.dataset.wdcPanel;
            if (origin?.parentNode?.isConnected) origin.replaceWith(old);
            else if (!old.isConnected || old.closest("#wdc-host")) doc.body.append(old);
            origin?.remove();
            restore?.();
        } finally {
            origin = restore = null;
            ownDebug?.remove();
            ownDebug = null;
            delete marker.dataset.wdcMounted;
            opened = false;
        }
    }
    function attach() {
        if (busy) return;
        const hub = findHub();
        const slot = hub?.querySelector('[data-wdc-slot="' + id + '"]');
        const valid = hub?.dataset.wdcHub === "1" && hub.parentNode === doc.body && marker.isConnected &&
            marker.dataset.wdcProtocol==='1' && !!hub.querySelector('[data-wdc-owner-tools]');
        if (!valid || !slot || node && !slot.contains(node)) release();
        if (claimed !== valid || host !== hub) {
            host = hub; claimed = !!valid;
            marker.toggleAttribute('data-wdc-joined', claimed);
            after?.(claimed);
        }
        if (!valid || !slot || node) return;
        busy = true;
        try {
            const item = provide();
            if (!item || !item.panel || item.panel.ownerDocument !== doc || item.panel.contains(hub)) return;
            node = item.panel;
            restore = item.restore;
            if (node.parentNode) {
                origin = doc.createComment('Settings return point');
                node.before(origin);
            }
            node.dataset.wdcPanel = id;
            slot.append(node);
            item.show?.();
            const bar = hub.querySelector('[data-wdc-owner-tools]');
            if (bar) {
                ownDebug = deckDebugControls(debug);
                bar.append(ownDebug);
            }
            marker.dataset.wdcMounted = '1';
            opened = true;
        } catch (_) {
            release();
            debug.log({event:'Settings mount failed'},'WARN');
        } finally { busy = false; }
    }
    function publish() {
        if (!doc.body) return;
        if (!marker.isConnected) doc.body.append(marker);
        if (describe) {
            let state;
            try { state = describe(); } catch (_) {}
            if (['session','configured','missing','partial','ready','paused','external'].includes(state) && marker.dataset.wdcAccess !== state)
                marker.dataset.wdcAccess = state;
        }
        attach();
        send("ready");
    }
    function select() {
        if (busy || !findHub() || !marker.isConnected) return false;
        send('select');
        return !!node && opened && node.isConnected;
    }
    function close() { if (!node || busy) return false; send('close'); return !node; }
    const observer = new MutationObserver(records=>{
        if (!marker.isConnected || host !== findHub() || (node && !node.isConnected)) publish();
    });
    function start(){
        if (!doc.body) return;
        if (doc.querySelector('[data-wdc-client="'+id+'"]')) return;
        marker.addEventListener('wdc:layout', attach);
        marker.addEventListener('wdc:query', publish);
        observer.observe(doc.body,{childList:true});
        publish();
    }
    function destroy(){
        doc.removeEventListener('DOMContentLoaded',start);
        observer.disconnect();
        release();
        marker.removeEventListener('wdc:layout',attach);
        marker.removeEventListener('wdc:query',publish);
        marker.remove();
        doc.dispatchEvent(new Event('wdc:removed'));
    }
    if(doc.body) start(); else doc.addEventListener('DOMContentLoaded',start,{once:true});
    return {select,close,refresh:publish,destroy,get active(){return claimed},get mounted(){return !!node}};
}
function deckDebugControls(debug) {
    const group=document.createElement('span');
    group.className='wdc-diag';
    function action(label,call){
        const b=document.createElement('button');
        b.type='button';
        b.textContent=label;
        b.addEventListener('click',function(event){
            if(event.isTrusted) call.call(this);
        });
        group.append(b);
        return b;
    }
    action('View logs',()=>debug.toggleView());
    action('📋 Copy Logs to Clipboard',function(){ void debug.copy(this); });
    return group;
}
function deckPanel(panel, extra) {
    if(!panel) return null;
    const before = [panel.hidden,panel.getAttribute("aria-hidden"),panel.classList.contains('open'),panel.open];
    return {panel,show(){
        panel.hidden=false;
        panel.removeAttribute("aria-hidden");
        if(panel.tagName==='DETAILS')panel.open=true;
        panel.classList.add('open');
        extra?.(true);
    },restore(){
        panel.hidden=before[0];
        if(before[1]!==null)panel.setAttribute('aria-hidden',before[1]);
        if(panel.tagName==='DETAILS')panel.open=before[3];
        panel.classList.toggle('open',before[2]);
        extra?.(false);
    }};
}

// Donation UI Module 1.4, inline in-game option. Real-money control omitted pending permission.
function deckSupport(owner) {
    const tornUserId='2954173';
const tipLink =
    document.createElement("a");

tipLink.href =
    "https://www.torn.com/item.php";

tipLink.target =
    "_blank";

tipLink.rel =
    "noopener noreferrer";

tipLink.className =
    "tw-support-btn tw-torn-tip";

tipLink.title =
    `Opens Items - search "Xanax", ` +
    `tap Send, enter ThaWookie ` +
    `[${tornUserId}]`;

tipLink.setAttribute(
    "aria-label",
    `Send a Xanax tip to ThaWookie ` +
    `[${tornUserId}]`
);

tipLink.textContent =
    "💊 Send a Xanax Tip";
    tipLink.classList.add('wd-tip');
    tipLink.dataset.wdSupport=owner;
    tipLink.style.cssText='display:inline-flex;align-items:center;min-height:36px;color:#a4f1f2;background:#12303a;border:1px solid #366675;border-radius:7px;padding:5px 10px;font:600 13px system-ui;text-decoration:none';
    return tipLink;
}
// Local entry. Never populate a DOM input with a stored credential.
const wdSecrets = new WeakMap();
function wdProtect(input,label='API key') {
    if(!input || wdSecrets.has(input)) return;
    input.value='';
    const shell=document.createElement('span');
    shell.style.cssText="display:inline-block;max-width:100%;min-width:120px;flex:1";
    const root=shell.attachShadow({mode:'closed'});
    const secret=document.createElement('input');
    secret.type='password';secret.autocomplete='off';secret.spellcheck=false;
    secret.placeholder=input.placeholder||label;
    secret.setAttribute('aria-label',label);
    if(input.maxLength>0)secret.maxLength=input.maxLength;
    secret.style.cssText='box-sizing:border-box;display:block;width:100%;min-height:38px;padding:7px;border:1px solid #548496;border-radius:5px;background:#0d1923;color:white;font:16px system-ui';
    for(const event of ['input','beforeinput','change','keydown','keyup','keypress','paste','copy','cut','compositionupdate','drop'])
        secret.addEventListener(event,e=>e.stopPropagation());
    input.hidden=true;input.style.setProperty('display','none','important');input.after(shell);
    root.append(secret);wdSecrets.set(input,secret);
    if(typeof wdTerms==="function")wdTerms(input,input.id==="tmm-history-key"?"history":"marks");
}
function wdField(input) {
    const secret=wdSecrets.get(input);
    if(!secret)throw new Error('Protected entry unavailable. Reopen settings.');
    return secret;
}
function wdPrivateStore(){
    return typeof PDA_storage==='undefined' && typeof PDA_httpGet!=='function' && !window.flutter_inappwebview &&
        typeof GM_info!=='undefined' && /^(Tampermonkey|Violentmonkey|Greasemonkey)$/i.test(GM_info?.scriptHandler||'');
}
function wdTerms(input,id){
    const data={
        tmaa:['Preferences on this device until reset. Catalog cached for 24 h, quotes in memory.','Torn only.','Compare prices and plan trades.','Public or Custom market.itemmarket and/or torn.items.'],
        inv:['Local catalog 24 h, item stats 6 h, inventory 1 h. Cache entries may remain until refresh or removal.','Torn only.','Compare items on the current page.','Minimal, or Custom user.equipment and user.inventory plus torn.items and torn.itemdetails.'],
        clock:['Timer expiry on this device until cleared or replaced.','Torn only.','Track your personal cooldowns.','Minimal or Custom user.cooldowns.'],
        marks:['500 cached reads on this device until evicted or cleared. Synced rows remain until removed in Sheets.','Torn and selected fields to your Google Sheet, accessible to its collaborators.','Update saved player records.','Public or Custom user.profile, user.job, company.profile and user.personalstats. History checks also need user.basic and torn.logtypes.'],
        history:['Temporary preview. Confirmed data in Google Sheets until deleted.','Torn and normalized preview rows to your Sheets deployment.','Review your own history and avoid duplicates.','Full or Custom user.basic and user.log with the required log type.']
    };
    const spec=data[id];if(!spec)return;
    const info=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Torn API data use and access';info.append(summary);info.style.cssText='display:block;margin:6px 0;max-width:100%;overflow:auto;font:13px/1.4 system-ui';
    const table=document.createElement('table'),tr=table.insertRow(),td=table.insertRow();
    const retention=id==='history'||!wdPrivateStore()?'Memory only for this page.':'Manager storage until changed or removed.';
    for(const [title,value] of [['Data storage',spec[0]],['Data sharing',spec[1]],['Purpose of use',spec[2]],['Key storage and sharing',retention+' Only api.torn.com receives the Torn key.'],['Key access level',spec[3]]]){
        const head=document.createElement('th'),cell=td.insertCell();head.textContent=title;tr.append(head);cell.textContent=value;
        for(const n of [head,cell])n.style.cssText='white-space:normal;min-width:100px;padding:4px;border:1px solid #54717e;text-align:left;vertical-align:top';
    }
    const terms=document.createElement('a');terms.textContent='Torn API terms';terms.href='https://www.torn.com/api.html#tos';terms.rel='noopener noreferrer';terms.target='_blank';
    info.append(table,terms);
    if(id==='history'||id==='marks'){const a=terms.cloneNode();a.textContent='Google terms';a.href='https://policies.google.com/terms';info.append(' · ',a);}
    const row=input.closest('label')||input.parentElement;
    row.before(info);
}

// Shared timestamps only. A manager cannot measure other devices or unrelated clients.
const wdLedger=[];
async function wdReserve(){
    if(!wdActive())throw new Error('Return to the active page to continue.');
    function reserve(){
        const now=Date.now(),key='wdc.quota.1';
        let calls=[],shared=true;
        try{calls=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(calls))calls=[];}catch{shared=false;}
        calls=calls.filter(v=>Number.isFinite(v)&&v>now-60050&&v<=now);
        while(wdLedger[0]<=now-60050)wdLedger.shift();
        if(calls.length>=65||wdLedger.length>=(shared?38:12))throw new Error('Local API budget reached. Retry after one minute.');
        calls.push(now);wdLedger.push(now);
        try{localStorage.setItem(key,JSON.stringify(calls));}catch{if(wdLedger.length>12)throw new Error('Storage unavailable. Please wait one minute.');}
    }
    if(navigator.locks?.request)await navigator.locks.request('wdc:quota',reserve);else reserve();
}
async function wdReadTorn(path,key){
    if(!['key/info','user/cooldowns'].includes(path)||!/^[A-Za-z0-9]{16}$/.test(key))throw new Error('Use a 16-character Torn key.');
    await wdReserve();
    const url='https://api.torn.com/v2/'+path;
    const headers={Authorization:'ApiKey '+key,Accept:'application/json','X-Http-Status-Codes':'true'};
    let data;
    if(typeof PDA_httpGet==='function'){
        const result=await PDA_httpGet(url,headers);
        if(result.status!==200||result.redirected||(result.finalUrl&&result.finalUrl!==url))throw new Error('Torn request failed.');
        data=JSON.parse(result.responseText);
    }else if(typeof GM_xmlhttpRequest==='function'){
        const res=await new Promise((resolve,reject)=>{
            const fail=()=>reject(new Error('Torn connection failed.'));
            GM_xmlhttpRequest({method:'GET',url,headers,anonymous:true,redirect:'error',timeout:15000,onload:resolve,onerror:fail,ontimeout:fail,onabort:fail});
        });
        if(res.status!==200||res.redirected||(res.finalUrl&&res.finalUrl!==url))throw new Error('Torn request failed.');
        data=JSON.parse(res.responseText);
    }else{
        const res=await fetch(url,{headers,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(15000):undefined});
        if(!res.ok||res.redirected||res.url!==url)throw new Error('Torn request failed.');
        data=await res.json();
    }
    if(!data||data.error||!wdActive())throw new Error('Check your key, permission or rate limit.');
    return data;
}
async function wdVerify(key,grants=[]){
    const {info}=await wdReadTorn('key/info',key);
    if(!Number.isSafeInteger(info?.user?.id)||info.user.id<1||!info.access?.type||!info.selections)throw new Error('Key access could not be verified.');
    const current=document.body?.dataset?.currentUserId;
    if(current&&/^[1-9]\d+$/.test(current)&&Number(current)!==info.user.id)throw Error('Account changed. Check the key owner.');
    for(const pair of grants){
        const [s,name]=pair.split('.');
        if(!Array.isArray(info.selections[s])||!info.selections[s].includes(name))throw new Error('Missing access to '+pair);
    }
    return info;
}

// Stable storage namespace across all releases. Read legacy 1.0.0 and 1.0.1 keys.
const missing=Symbol('missing');
const decode=(value)=>{if(typeof value!=='string')return value;try{return JSON.parse(value);}catch(_){return value;}};
const readLocal=k=>{try{const v=localStorage.getItem(k);return v===null?missing:decode(v);}catch(_){return missing;}};
const values=new Map(),native=typeof PDA_storage!=='undefined'&&PDA_storage?.get&&PDA_storage?.set?PDA_storage:null;
const storedKeys=['url','token','pending','auto_seen','recent_mugs','public_api_cache','position','zone','minimized','api_key'];
const sensitive=k=>k==='api_key'||k==='token';
await Promise.all(storedKeys.map(async k=>{
 if(sensitive(k)&&!wdPrivateStore())return;
 for(const p of ['tmm_','tmm101_']){
  const name=p+k;
  try{
   let v=native?await native.get(name,null):null;
   if(v==null&&typeof GM_getValue==='function')v=await GM_getValue(name,null);
   if(v==null&&!sensitive(k)&&k!=='url'){const old=readLocal(name);if(old!==missing)v=old;}
   if(v!=null){values.set(k,sensitive(k)?String(v):decode(v));return;}
  }catch{MyDebug.warn({event:'Stored setting unavailable'});}
 }
}));
const get=(k,d='')=>values.has(k)?values.get(k):d;
let saving=Promise.resolve(),failedSave=false;
function persist(k,v){
 const before=values.get(k),copy=JSON.parse(JSON.stringify(v));values.set(k,copy);
 const job=saving.then(async()=>{
  const id='tmm_'+k;
  if(sensitive(k)&&!wdPrivateStore())return;
  if(native){if(await native.set(id,copy)===false)throw Error();}
  else if(typeof GM_setValue==='function'){if(await GM_setValue(id,copy)===false)throw Error();}
  else if(k!=='url')localStorage.setItem(id,JSON.stringify(copy));
  else throw Error();
 });
 saving=job.then(()=>{if(k==='pending')failedSave=false;if(k==='zone')wdReport(true);return true;}).catch(()=>{
   if(values.get(k)===copy){if(before===undefined)values.delete(k);else values.set(k,before);}
   if(k==='pending')failedSave=true;
   wdReport(false);status('Storage unavailable. Keep this page open and retry.');return false;
 });
 return saving;
}
const put=(k,v)=>{void persist(k,v);return true;};
const clockPreference=()=>{
 const local=readLocal('TornClock_useLocalTime');
 const offset=readLocal('TornClock_localOffset');
 // GM storage is isolated by userscript manager; never attempt to read another script's key.
 if(typeof local==='boolean')return {available:true,local,offset:Number.isFinite(Number(offset))?Number(offset):0};
 return {available:false,local:false,offset:0};
};
const style=document.createElement('style');
style.textContent=`#tmm-panel{position:fixed;right:12px;top:12px;z-index:2147483630;background:#15232c;color:#f5f8fa;padding:12px;border:1px solid #dbb547;border-radius:8px;width:min(340px,calc(100vw - 24px));max-height:calc(100dvh - 28px);overflow-y:auto;font:13px Arial;box-shadow:0 5px 20px #0008}#tmm-panel input,#tmm-panel select{width:100%;box-sizing:border-box;margin:4px 0 9px;padding:8px;background:#fff;color:#111;border:1px solid #73828a;border-radius:4px}#tmm-panel button{margin:3px 2px;padding:9px 12px;cursor:pointer;background:#2f5268;color:#fff;border:1px solid #80a4b9;border-radius:5px;font-weight:600;touch-action:manipulation;min-height:38px}#tmm-panel button:focus-visible{outline:2px solid #ffd34f}#tmm-panel button:disabled{opacity:.55}#tmm-panel label{display:block;margin-top:5px}#tmm-panel .tmm-hide{display:none}#tmm-panel a{color:#ffd34f}#tmm-panel #tmm-status{padding:8px 0;color:#b9eac9;overflow-wrap:anywhere}#tmm-panel .tmm-muted{font-size:11px;color:#b4c8d0}#tmm-panel #tmm-main{padding-top:4px}#tmm-panel #tmm-handle{cursor:grab;touch-action:none;user-select:none;min-height:40px;display:flex;align-items:center;justify-content:space-between;gap:6px}#tmm-panel.tmm-minimized{width:46px!important;height:46px!important;min-height:0;padding:0;overflow:hidden;border-radius:9px}#tmm-panel.tmm-minimized #tmm-handle{height:44px;min-height:44px;justify-content:center}#tmm-panel.tmm-minimized #tmm-main,#tmm-panel.tmm-minimized #tmm-title,#tmm-panel.tmm-minimized #tmm-collapse{display:none!important}#tmm-panel #tmm-knife{display:none;background:none;border:none;font-size:24px;padding:0;margin:0;min-height:40px;min-width:40px}#tmm-panel.tmm-minimized #tmm-knife{display:block!important;pointer-events:auto;cursor:pointer;touch-action:manipulation;position:relative;z-index:2}#tmm-panel.tmm-minimized #tmm-handle{cursor:grab}`;
(document.head||document.documentElement).appendChild(style);
const panel=document.createElement('section');panel.id='tmm-panel';
panel.innerHTML=`<div id="tmm-handle"><strong id="tmm-title">🎯 Mug Marks Tracker v1.0.10</strong><button id="tmm-knife" title="Expand or drag tracker" aria-label="Expand tracker">🔪</button><button id="tmm-collapse" title="Collapse to knife">🔪 Minimize</button></div><div id="tmm-main"><label>Target Torn ID<input id="tmm-id" inputmode="numeric" placeholder="Numeric player ID"></label><label>Target name<input id="tmm-name" maxlength="80"></label><label>Pipeline<select id="tmm-pipe"><option>Manual</option><option>HoF Inactive</option><option>Buy-Mug</option><option>Casino</option><option>Overseas</option></select></label><label>Notes<input id="tmm-notes" maxlength="500"></label><button id="tmm-save">Save Target</button><label>Cash yield ($)<input id="tmm-yield" type="number" min="0" value="0"></label><label>Outcome<select id="tmm-outcome"><option>Success</option><option>Failed</option><option>Other</option></select></label><label id="tmm-time-label">Actual mug time (UTC)<input id="tmm-time" type="datetime-local"></label><div class="tmm-muted" id="tmm-time-help">For historical mugs, enter the original attack time, not today's date.</div><button id="tmm-mug">Log Mug at Entered Time</button><button id="tmm-retry">Retry Pending Sync (<span id="tmm-pending">0</span>)</button><button id="tmm-settings-toggle">⚙ Settings</button><div id="tmm-settings" class="tmm-hide"><label>Apps Script web app /exec URL<input id="tmm-url" placeholder="https://script.google.com/macros/s/.../exec"></label><label>Write token<input id="tmm-token" type="password" autocomplete="off"></label><button id="tmm-config-save">Save Connection</button><button id="tmm-bridge-test" type="button">Verify Bridge</button><div class="tmm-muted" id="tmm-bridge-status">Bridge version not checked.</div><label>Entry time zone<select id="tmm-zone"><option value="UTC">TCT / UTC</option><option value="Pacific">Pacific (automatic DST)</option><option value="Clock">Match Torn Global Event Clock (when shared preference available)</option></select></label><div class="tmm-muted">Auto-detection is limited to recognizable completed mug results on Torn's attack page. Unrecognized results need manual entry.</div><div id="tmm-support"></div><button id="tmm-debug">🪲</button><button id="tmm-copy">📋 Copy Logs to Clipboard</button></div><div id="tmm-status" role="status" aria-live="polite"></div></div>`;
const preferencePanel=panel.querySelector('#tmm-settings');
const el=id=>id==='tmm-settings'?preferencePanel:panel.querySelector('#'+id)||preferencePanel.querySelector('#'+id);
const status=t=>{el('tmm-status').textContent=t;if(wd?.mounted){const s=document.querySelector('#wdc-host .wdc-status');if(s)s.textContent=String(t).slice(0,92);}};
for(const parent of [panel,preferencePanel])parent.addEventListener('click',e=>{if(!e.isTrusted)e.stopImmediatePropagation();},true);
const utcInput=dt=>{const d=new Date(dt);return [d.getUTCFullYear(),String(d.getUTCMonth()+1).padStart(2,'0'),String(d.getUTCDate()).padStart(2,'0')].join('-')+'T'+[d.getUTCHours(),d.getUTCMinutes()].map(n=>String(n).padStart(2,'0')).join(':');};
const saneName=n=>String(n||'').replace(/['’]s Profile\s*$/i,'').trim().slice(0,80);
const target=()=>{const id=el('tmm-id').value.trim();if(!/^\d{1,12}$/.test(id)){status('Enter a valid Torn ID');return null;}return {id,name:saneName(el('tmm-name').value),pipeline:el('tmm-pipe').value,notes:el('tmm-notes').value.trim()};};
const uuid=()=> (typeof crypto!=='undefined'&&crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
let queue=Array.isArray(get('pending',[]))?get('pending',[]):[];
let processing=false;
const updatePending=()=>{const q=el('tmm-pending');if(q)q.textContent=String(queue.length);};
const enqueue=data=>{if(data.action==='mug'&&queue.some(x=>x.action==='mug'&&x.eventId===data.eventId))return false;queue.push(data);if(!put('pending',queue)){queue.pop();status('Could not save locally; mug was NOT queued.');return false;}updatePending();void drain();return true;};
async function doRequest(data){
 const url=get('url'),token=get('token');if(!/^https:\/\/script\.google\.com\/macros\/s\/[-A-Za-z0-9_]+\/exec$/.test(url)||!token)throw Error('Configure a valid Apps Script endpoint and device token.');
 const result=await tmmTransport({method:'POST',url,data:JSON.stringify({...data,token}),headers:{'Content-Type':'text/plain;charset=utf-8'}});
 if(!result.ok)throw Error('Bridge rejected request');return result;
}
async function drain(){
 if(processing||!queue.length)return;
 processing=true;
 try{
  await saving;
  if(failedSave&&!await persist('pending',queue))return;
  while(queue.length){
   const item=queue[0];
   try{
    const answer=await doRequest(item);
    // v1.0.0 bridge only appends a Mug Log row. Queue an idempotent target upsert
    // when no explicit server acknowledgment of a Mug Marks write is returned.
    // This also works for an already-logged event (duplicate: true).
    const companion=item.action==='mug'&&answer.marksSynced!==true
      ? {action:'target',id:item.id,name:item.name||'',source:'Automatic DOM'} : null;
    const next=queue.slice(1);const priorQueueLength=queue.length;
    if(companion&&!next.some(x=>x.action==='target'&&x.id===item.id))next.unshift(companion);
    // Do not discard the mug acknowledgment until the remaining queue is durable.
    if(!await persist('pending',next)){
      MyDebug.error({sync:item.action,error:'Cannot persist pending events, retaining current item'});
      status('Local persistence error. Sync queue retained for retry.');break;
    }
    if(queue.length>priorQueueLength){next.push(...queue.slice(priorQueueLength));if(!await persist('pending',next))break;}
    queue=next;
    if(item.action==='historyImport')MyDebug.log({historySync:'completed',imported:answer.imported||0,duplicate:answer.duplicate||0,review:answer.review||0,heldForReview:(answer.results||[]).filter(r=>r.status==='review').length});
    updatePending();
    status(companion?'Mug logged; synchronizing Mug Marks...':answer.duplicate?'Already logged (duplicate prevented)':'Saved to Google Sheets');
    MyDebug.log({sync:item.action,eventId:item.eventId||null,result:'ok',marksSynced:answer.marksSynced===true,bridgeVersion:answer.bridgeVersion||'legacy'});
    if(companion)MyDebug.warn({bridge:'legacy',action:'Queued target upsert because mug response did not confirm Mug Marks synchronization'});
   }catch(e){status('Pending sync ('+queue.length+'): '+e.message);MyDebug.error({sync:item.action,error:e.message});break;}
  }
 }finally{processing=false;}
}
function hydrate(){
 const url=new URL(location.href),profile=url.pathname.toLowerCase()==='/profiles.php';
 const live=['/page.php','/loader.php'].includes(url.pathname.toLowerCase())&&url.searchParams.get('sid')==='attack';
 const id=profile?url.searchParams.get('XID'):live?url.searchParams.get('user2ID'):null;
 if(!/^[1-9]\d{0,11}$/.test(id||''))return;
 el('tmm-id').value=id;
 // A possessive Profile title is evidence of a profile name; arbitrary headings are not.
 if(profile){const match=document.title.match(/^(.+?)[’']s Profile(?:\s*\||$)/i);if(match)el('tmm-name').value=saneName(match[1]);}
}
function recordManual(){const d=target();if(!d)return;const y=Number(el('tmm-yield').value);if(!Number.isFinite(y)||y<0){status('Invalid cash yield');return;}const dateStr=el('tmm-time').value;let when;try{when=entryToUtc(dateStr);}catch(e){status(e.message);return;}if(!dateStr||!Number.isFinite(when.getTime())||when.getTime()>Date.now()+60000){status('Enter a valid UTC attack date/time.');return;}enqueue({...d,action:'mug',eventId:'manual-'+uuid(),time:when.toISOString(),yield:y,outcome:el('tmm-outcome').value,source:'Manual',timeQuality:el('tmm-time-quality').value});}
el('tmm-mug').addEventListener('click',recordManual);
el('tmm-save').addEventListener('click',()=>{const d=target();if(d)enqueue({...d,action:'target',eventId:'target-'+uuid()});});
el('tmm-retry').addEventListener('click',()=>void drain());
el('tmm-bridge-test').addEventListener('click',async()=>{
 const label=el('tmm-bridge-status');label.textContent='Checking bridge version...';
 try{
  const answer=await doRequest({action:'health'});
  label.textContent=answer.marksSynced===true
    ? 'Bridge '+String(answer.bridgeVersion||'unknown')+': Mug Log + Mug Marks integration supported.'
    : 'Bridge responded, but automatic Mug Marks updates are not confirmed. Deploy v1.0.5 Code.gs.';
  MyDebug.log({bridgeCheck:'ok',version:answer.bridgeVersion||'unknown',marksSynced:answer.marksSynced===true});
 }catch(e){
  const legacy=/Unknown action/i.test(e.message);
  label.textContent=legacy?'Older bridge detected. Update Code.gs and deploy a new web-app version.':'Bridge check failed: '+e.message;
  MyDebug.warn({bridgeCheck:'failed',legacy,error:e.message});
 }
});


el('tmm-settings-toggle').addEventListener('click',()=>{if(!wd?.select())preferencePanel.classList.toggle('tmm-hide');});
el('tmm-url').value=get('url');wdProtect(el('tmm-token'),'Apps Script write token');
el('tmm-config-save').addEventListener('click',async()=>{
 const url=el('tmm-url').value.trim(),field=wdField(el('tmm-token'));
 const token=field.value.trim()||(url===get('url')?get('token'):'');field.value='';
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[-A-Za-z0-9_]+\/exec$/.test(url)||!token||token.length>512||/^[a-z0-9]{16}$/i.test(token)){status('Enter the deployment URL and its write token. Never use a Torn key.');return;}
 if(url!==get('url')&&!await persist('token',''))return;
 if(!await persist('url',url)||!await persist('token',token))return;
 status(wdPrivateStore()?'Connection saved.':'Token active for this page.');void drain();
});
const forgetBridge=document.createElement('button');forgetBridge.textContent='Disconnect Sheets';
forgetBridge.onclick=async()=>{if(await persist('token',''))status('Write token cleared.');};
el('tmm-config-save').after(forgetBridge);
// Time entry: Torn logs are always persisted in UTC; only user input/display is converted.
const zone=el('tmm-zone');zone.value=get('zone','Pacific');
zone.addEventListener('change',()=>{put('zone',zone.value);applyTimeZone(true);});
const pacificParts=date=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;};
const chosenZone=()=>{if(zone.value==='Clock'){const c=clockPreference();return c.available&&c.local?'ClockLocal':'UTC';}return zone.value;};
const entryFormat=date=>{
 const z=chosenZone();if(z==='Pacific')return pacificParts(date);
 if(z==='ClockLocal'){const offset=clockPreference().offset;return utcInput(new Date(date.getTime()+offset*3600000));}
 return utcInput(date);
};
const entryToUtc=value=>{
 const z=chosenZone();if(z==='UTC')return new Date(value+'Z');
 if(z==='ClockLocal')return new Date(new Date(value+'Z').getTime()-clockPreference().offset*3600000);
 // Intl-based Pacific DST conversion: test all possible UTC offsets and reject nonexistent/ambiguous local times.
 const valid=[];for(const h of [7,8]){const d=new Date(new Date(value+'Z').getTime()+h*3600000);if(pacificParts(d)===value)valid.push(d);}
 if(valid.length!==1)throw Error(valid.length?'Ambiguous DST time. Use TCT/UTC.':'Nonexistent Pacific time. Use TCT/UTC.');
 return valid[0];
};
function applyTimeZone(reset=false){
 const z=chosenZone();el('tmm-time-label').firstChild.textContent=z==='UTC'?'Actual mug time (TCT / UTC)':z==='Pacific'?'Actual mug time (Pacific local)':'Actual mug time (clock offset)';
 if(reset)el('tmm-time').value=entryFormat(new Date());
 if(zone.value==='Clock'&&!clockPreference().available)el('tmm-time-help').textContent='Clock preference is not shared by your script manager. Using TCT/UTC; select Pacific for local time.';
 else el('tmm-time-help').textContent='Historical entries need the original attack time. Stored in UTC.';
}
// View position is stored in viewport-relative fractions for desktop/PDA size changes.
let minimized=Boolean(get('minimized',false));
const position=get('position',null);
function clampPanel(){const width=panel.getBoundingClientRect().width||46;const height=panel.getBoundingClientRect().height||46;const left=Number.parseFloat(panel.style.left);const top=Number.parseFloat(panel.style.top);panel.style.left=Math.max(0,Math.min(Number.isFinite(left)?left:window.innerWidth-width,Math.max(0,window.innerWidth-width)))+'px';panel.style.top=Math.max(0,Math.min(Number.isFinite(top)?top:12,Math.max(0,window.innerHeight-height)))+'px';}
function restorePosition(){panel.style.right='auto';panel.style.bottom='auto';panel.style.left=((position&&Number.isFinite(position.x)?position.x:1)*Math.max(0,window.innerWidth-panel.getBoundingClientRect().width))+'px';panel.style.top=((position&&Number.isFinite(position.y)?position.y:0)*Math.max(0,window.innerHeight-panel.getBoundingClientRect().height))+'px';clampPanel();}
function setMinimized(v){minimized=Boolean(v);panel.classList.toggle('tmm-minimized',minimized);el('tmm-collapse').textContent='🔪 Minimize';put('minimized',minimized);clampPanel();}
function savePosition(){put('position',{x:parseFloat(panel.style.left)/Math.max(1,window.innerWidth-panel.getBoundingClientRect().width),y:parseFloat(panel.style.top)/Math.max(1,window.innerHeight-panel.getBoundingClientRect().height)});}
let drag=null,ignoreClick=false;
el('tmm-handle').addEventListener('pointerdown',e=>{if(e.target.closest('#tmm-collapse, #tmm-knife'))return;if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:parseFloat(panel.style.left)||0,t:parseFloat(panel.style.top)||0,moved:false};try{el('tmm-handle').setPointerCapture(e.pointerId);}catch(_){};});
el('tmm-handle').addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true;if(!drag.moved)return;panel.style.left=(drag.l+dx)+'px';panel.style.top=(drag.t+dy)+'px';clampPanel();});
const endDrag=e=>{if(!drag||e.pointerId!==drag.id)return;if(drag.moved){savePosition();ignoreClick=true;queueMicrotask(()=>{ignoreClick=false;});}drag=null;};
el('tmm-handle').addEventListener('pointerup',endDrag);el('tmm-handle').addEventListener('pointercancel',endDrag);
el('tmm-collapse').addEventListener('click',()=>{setMinimized(true);savePosition();});
el('tmm-knife').addEventListener('click',e=>{e.stopPropagation();setMinimized(false);savePosition();MyDebug.log({ui:'tracker-restored'});});
window.addEventListener('resize',()=>{clampPanel();savePosition();});
el('tmm-debug').addEventListener('click',()=>MyDebug.toggleView());el('tmm-copy').addEventListener('click',function(){void MyDebug.copy(this);});
el('tmm-debug').dataset.wdDiagnostics='';el('tmm-copy').dataset.wdDiagnostics='';
// Attack completion detector. Only runs on the actual live attack page.
// Attack-log pages are historical evidence, not new attacks, and must not be auto-imported.
const attackPage=()=>location.pathname.toLowerCase()==='/page.php'&&new URLSearchParams(location.search).get('sid')==='attack'
 || /\/loader\.php$/i.test(location.pathname)&&new URLSearchParams(location.search).get('sid')==='attack';
const seenKey='auto_seen';let seen=Array.isArray(get(seenKey,[]))?get(seenKey,[]):[];
const recentKey='recent_mugs';let recent=Array.isArray(get(recentKey,[]))?get(recentKey,[]):[];
const moneyNumber=value=>Number(String(value).replace(/,/g,''));
const patterns=[
 // Live action history: "ThaWookie mugged Ian_790 for $112,878 (+1.69)"
 /\b([\w-]{2,40})\s+mugged\s+([\w-]{2,40})\s+for\s+\$\s*([\d,]+)\b/i,
 // Completed attack modal: "YOU MUGGED IAN_790 AND STOLE $112,878"
 /\byou\s+mugged\s+([\w-]{2,40})\s+and\s+stole\s+\$\s*([\d,]+)\b/i,
 // Alternate: "You mugged TARGET, stealing $..."
 /\byou\s+mugged\s+([\w-]{2,40})\s*(?:,|and)\s*(?:stealing|taking)\s+\$\s*([\d,]+)\b/i
];
function findMugText(){
 // Traverse only text nodes, not an arbitrary global cash amount or chat message.
 const roots=[...document.querySelectorAll('[class*="attack" i],[class*="result" i],[class*="combat" i],[class*="action" i]')];
 // A final body fallback handles React hashed classes on the attack page.
 roots.push(document.body);
 const texts=[];const visited=new Set();
 for(const root of roots){
  if(!root.isConnected||panel.contains(root))continue;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node,visitedCount=0;
  while((node=walker.nextNode())&&visitedCount++<15000){
   if(!/mugged/i.test(node.textContent||''))continue;
   const host=node.parentElement;if(!host||panel.contains(host))continue;
   for(const anc of [host,host.parentElement,host.parentElement?.parentElement]){
    if(!anc||anc===document.body||visited.has(anc))continue;
    const text=(anc.innerText||anc.textContent||'').replace(/\s+/g,' ').trim();
    if(text.length>10&&text.length<550){visited.add(anc);texts.push(text);}
   }
  }
 }
 return texts;
}
function scanAttackResults(){
 if(!wdActive()||!attackPage())return;
 const id=new URLSearchParams(location.search).get('user2ID')||new URLSearchParams(location.search).get('XID');
 if(!/^\d{1,12}$/.test(id||'')){
  // No verified target ID, so never risk assigning the mug to a different player.
  return;
 }
 for(const text of findMugText().sort((a,b)=>Number(/\bmugged\s+[\w-]+\s+for\s+\$/i.test(b))-Number(/\bmugged\s+[\w-]+\s+for\s+\$/i.test(a)))){
  let match=null,targetName='',amountStr='';
  for(let i=0;i<patterns.length;i++){
   const m=text.match(patterns[i]);if(!m)continue;
   match=m;targetName=i===0?m[2]:m[1];amountStr=i===0?m[3]:m[2];break;
  }
  if(!match)continue;
  const yieldCash=moneyNumber(amountStr);
  if(!Number.isSafeInteger(yieldCash)||yieldCash<0)continue;
  const name=saneName(targetName);
  const now=Date.now();
  // Different live elements report the same mug. Prevent those duplicate captures.
  // 10-minute identical-mug guard is deliberately conservative and transparent.
  recent=recent.filter(x=>x&&now-x.at<600000);
  if(recent.some(x=>x.id===id&&x.yield===yieldCash))continue;
  const eventId='auto-'+uuid();
  const data={action:'mug',id,name,pipeline:'Manual',notes:'Automatically detected from live Torn attack page',eventId,time:new Date(now).toISOString(),yield:yieldCash,outcome:'Success',source:'Automatic DOM',timeQuality:'Live detection'};
  if(enqueue(data)){
   recent.push({id,yield:yieldCash,at:now,eventId});put(recentKey,recent.slice(-100));
   el('tmm-id').value=id;el('tmm-name').value=name;el('tmm-yield').value=String(yieldCash);
   status('Detected $'+yieldCash.toLocaleString()+' mug of '+name+'. Queued for Google Sheets.');
   MyDebug.log({detection:'mug',source:'live attack'});
  }
  break;
 }
}
let scanQueued=false;const scheduleScan=()=>{if(scanQueued)return;scanQueued=true;queueMicrotask(()=>{scanQueued=false;scanAttackResults();});};
function attach(){if(document.body&&!panel.isConnected)document.body.append(panel);}
const observer=new MutationObserver(mutations=>{if(!panel.isConnected)attach();if(attackPage()&&mutations.some(m=>!panel.contains(m.target)&&!(m.target.parentElement?.closest('#wdc-host'))))scheduleScan();});
function start(){hydrate();el('tmm-time').value=entryFormat(new Date());applyTimeZone();attach();panel.classList.toggle('tmm-minimized',minimized);
 wdLocal(el('tmm-support'));
 wdJoin(()=>{const was=preferencePanel.classList.contains('tmm-hide');return deckPanel(preferencePanel,show=>preferencePanel.classList.toggle('tmm-hide',!show&&was));},()=>!tmmApiKey?'missing':tmmApiHalted?'paused':!profileScope?'configured':missingAbilities(profileScope).length?'partial':wdPrivateStore()?'ready':'session');
 restorePosition();updatePending();observer.observe(document.body,{childList:true,subtree:attackPage(),characterData:attackPage()});window.addEventListener('online',()=>void drain());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void drain();});scheduleScan();void drain();MyDebug.log('Tracker initialized');}
// Public scouting enrichment. Keys are stored only in userscript-manager storage,
// or memory for this page if manager storage is unavailable. Never sent to Sheets.
let tmmApiKey = '';
tmmApiKey=get('api_key');let profileScope=null,keyEpoch=0;
const missingAbilities=info=>['user.profile','user.job','company.profile','user.personalstats'].filter(s=>{const [group,k]=s.split('.');return !info.selections?.[group]?.includes(k);});
let tmmApiHalted=false, tmmRefreshBusy=false, tmmCancelRefresh=false;
const storedCache=get('public_api_cache',[]);
const tmmCache=new Map(Array.isArray(storedCache)?storedCache.filter(x=>Array.isArray(x)&&x.length===2&&x[1]&&typeof x[1].at==='number').slice(-500):[]);
const apiSettings=document.createElement('div');
apiSettings.innerHTML='<label>Torn API key (Public access)<input id="tmm-api-key" type="password" autocomplete="off" maxlength="16"></label><div class="tmm-muted">Optional public scouting: profiles, jobs, company ratings, public net worth. Selected data is saved to your Google Sheet and visible to anyone you share it with. The key stays in manager storage, or only this page when unavailable. No key is sent to Google.</div><button id="tmm-api-save" type="button">Save API Key</button><button id="tmm-refresh-all" type="button">Refresh Saved Targets</button><button id="tmm-refresh-names" type="button">Update Missing Names</button><button id="tmm-stop-refresh" type="button">Stop Refresh</button><div class="tmm-muted">Cached reads; one request every 6 seconds per browser origin. Other tools also use your Torn quota. No background polling.</div>';
el('tmm-settings').insertBefore(apiSettings,el('tmm-support'));
wdProtect(el('tmm-api-key'),'16-character public Torn API key');
const keyAction=async e=>{
 if(!e.isTrusted||historyBusy||tmmRefreshBusy)return;
 const test=e.currentTarget.id==='tmm-api-test',clear=e.currentTarget.id==='tmm-api-clear';
 const field=wdField(el('tmm-api-key')),key=clear?'':field.value.trim()||tmmApiKey;field.value='';
 const seq=++keyEpoch;
 try{
  const info=clear?null:await wdVerify(key);
  if(seq!==keyEpoch)return;
  const missing=info?missingAbilities(info):[];
  if(test){status(missing.length?'Missing '+missing.join(', '):'Public permissions verified.');return;}
  if(!await persist('api_key',key))return;
  profileScope=info;tmmApiKey=key;tmmApiHalted=false;tmmCache.clear();historyReady=[];el('tmm-history-import').disabled=true;
  await persist('public_api_cache',[]);wd?.refresh();
  status(clear?'Public key cleared.':missing.length?'Missing '+missing.join(', '):wdPrivateStore()?'Verified and saved.':'Verified for this page.');
 }catch(err){status(err.message);}
};
el('tmm-api-save').onclick=keyAction;
for(const [id,name]of [['test','Test key'],['clear','Clear key']]){const b=document.createElement('button');b.id='tmm-api-'+id;b.textContent=name;b.onclick=keyAction;el('tmm-api-save').after(b);}
const note=document.createElement('p');note.textContent='Only Torn receives Torn credentials. Clear key also resets local API cache. Your Sheet retains synced records until removed there.';apiSettings.append(note);
const refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.textContent='Refresh Target Info';refreshButton.id='tmm-refresh';el('tmm-save').after(refreshButton);
const qualityLabel=document.createElement('label');qualityLabel.innerHTML='Historical time accuracy<select id="tmm-time-quality"><option value="Unverified historical">Approximate / uncertain</option><option value="Verified manual">Verified original attack time</option></select>';el('tmm-mug').before(qualityLabel);
// Pacing timers are for network quota, never DOM discovery.
const tmmPause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function tmmPace(){
 const reserve=async()=>{const raw=readLocal('tmm_api_last_start'),last=raw===missing?0:Number(raw)||0;await tmmPause(Math.min(6000,Math.max(0,last+6000-Date.now())));try{localStorage.setItem('tmm_api_last_start',String(Date.now()));}catch(_){};};
 if(navigator.locks&&navigator.locks.request)await navigator.locks.request('tmm-api-quota',reserve);else await reserve();
}
function tmmTransport(options){return new Promise((resolve,reject)=>{
 const complete=r=>{if(options.method==='GET'&&(r.redirected||r.finalUrl&&r.finalUrl!==options.url)){reject(Error('Unexpected API redirect'));return;}if(r.status<200||r.status>=300){reject(Error('HTTP '+r.status));return;}try{resolve(JSON.parse(r.responseText));}catch(_){reject(Error('Invalid JSON response'));}};
 const args={...options,anonymous:true,...(options.method==="GET"?{redirect:"error"}:{}),timeout:20000,onload:complete,onerror:()=>reject(Error('Network error')),ontimeout:()=>reject(Error('Request timed out'))};
 try{if(typeof GM_xmlhttpRequest==='function')GM_xmlhttpRequest(args);
 else if(typeof GM!=='undefined'&&typeof GM.xmlHttpRequest==='function')Promise.resolve(GM.xmlHttpRequest(args)).catch(()=>reject(Error('Network error')));
 else reject(Error('Cross-origin networking unavailable. Enable userscript networking in your manager.'));}catch(_){reject(Error('Could not start network request'));}
});}
async function tmmApi(path,ttl){
 if(tmmCancelRefresh)throw Error('Refresh stopped');if(tmmApiHalted)throw Error('API paused after an error; save a valid key to resume');if(!/^[A-Za-z0-9]{16}$/.test(tmmApiKey))throw Error('Save a Public-access Torn API key in Settings first');
 if(!profileScope)profileScope=await wdVerify(tmmApiKey);
 const grant=path.split('/')[0]+'.'+path.split('/').pop().split('?')[0];
 if(missingAbilities(profileScope).includes(grant))throw Error('Missing '+grant);
 const cached=tmmCache.get(path);if(cached&&Date.now()-cached.at<ttl)return cached;
 await tmmPace();if(tmmCancelRefresh)throw Error('Refresh stopped');
 await wdReserve();
 const key=tmmApiKey;const response=await tmmTransport({headers:{Authorization:'ApiKey '+key,Accept:'application/json'},method:'GET',url:'https://api.torn.com/v2/'+path+(path.includes('?')?'&':'?')+'comment=TMM107'});
 if(response.error){const code=Number(response.error.code);tmmApiHalted=true;MyDebug.log({api:'paused',code});throw Error('Torn API error '+code+'. Refresh stopped; check key and quota before resuming.');}
 // Persist only fields used by this feature, even if a broader key returns more.
 let selected=response;
 if(path.includes('/personalstats'))selected={personalstats:{networth:{total:response.personalstats?.networth?.total}}};
 else if(path.startsWith('company/'))selected={profile:response.profile?{id:response.profile.id,type:response.profile.type}:null};
 else if(path.endsWith('/profile')){const p=response.profile;selected={profile:p?{id:p.id,name:p.name,level:p.level,property:p.property,last_action:p.last_action}:null};}
 else if(path.endsWith('/job'))selected={job:response.job};
 const result={data:selected,at:Date.now()};tmmCache.set(path,result);if(tmmCache.size>500)tmmCache.delete(tmmCache.keys().next().value);put('public_api_cache',[...tmmCache]);MyDebug.log({api:'read',path});return result;
}
function tmmProfileData(id,p,at){if(!p||String(p.id)!==String(id)||typeof p.name!=='string')throw Error('Unexpected profile schema or player ID');
 return {name:p.name,enrichment:{level:Number.isSafeInteger(p.level)?p.level:null,property:typeof p.property?.name==='string'?p.property.name:null,lastSeen:Number.isInteger(p.last_action?.timestamp)&&p.last_action.timestamp>0?new Date(p.last_action.timestamp*1000).toISOString():null,profileChecked:new Date(at).toISOString()}};}
async function tmmEnrich(id){
 if(!/^[1-9]\d{0,11}$/.test(String(id)))throw Error('Invalid player ID');
 const profile=await tmmApi('user/'+id+'/profile',900000),d=tmmProfileData(id,profile.data.profile,profile.at);
 status('Refreshing job for '+d.name+'...');
 const jobResult=await tmmApi('user/'+id+'/job',3600000);if(!Object.prototype.hasOwnProperty.call(jobResult.data,'job'))throw Error('Unexpected job response');const job=jobResult.data.job;
 const e=d.enrichment;e.jobChecked=new Date(jobResult.at).toISOString();
 if(job===null){Object.assign(e,{job:'None',stars:null,companyId:'',companyName:'',position:'',employmentType:'None',payroll:'Not applicable'});}
 else if(job.type==='job'){Object.assign(e,{job:job.name,stars:null,companyId:'',companyName:'',position:job.position,employmentType:'City job',payroll:'Not modeled'});}
 else if(job.type==='company'&&Number.isSafeInteger(job.id)&&job.id>0){
  const company=await tmmApi('company/'+job.id+'/profile',3600000),c=company.data.profile;if(!c||c.id!==job.id||typeof c.type?.name!=='string')throw Error('Unexpected company profile');
  Object.assign(e,{job:c.type.name,stars:Number.isInteger(job.rating)&&job.rating>=0&&job.rating<=10?job.rating:null,companyId:String(job.id),companyName:job.name,position:job.position,employmentType:String(job.position).toLowerCase()==='director'?'Director':'Company employee',payroll:String(job.position).toLowerCase()==='director'?'Not modeled for directors':'Approx. 18:00-18:15 UTC daily'});
 }else throw Error('Unexpected job schema');
 const stats=await tmmApi('user/'+id+'/personalstats?cat=networth',86400000);const nw=stats.data.personalstats?.networth?.total;
 e.networth=Number.isSafeInteger(nw)?nw:null;e.networthChecked=new Date(stats.at).toISOString();
 if(!enqueue({action:'target',id:String(id),name:saneName(d.name),source:'API',enrichment:e}))throw Error('Could not persist enrichment');
 if(el('tmm-id').value.trim()===String(id))el('tmm-name').value=saneName(d.name);
 return d.name;
}
async function tmmRefresh(ids,namesOnly=false){if(tmmRefreshBusy||historyBusy){status('A refresh is already running');return;}tmmRefreshBusy=true;tmmCancelRefresh=false;
 try{const health=await doRequest({action:'health'});if(!health.enrichment)throw Error('Install and deploy bridge 1.0.10 before refreshing target information');
 if(ids===null){ids=[];let offset=0;do{const answer=await doRequest({action:'targets',offset});if(!Array.isArray(answer.targets))throw Error('Unexpected target list');ids.push(...answer.targets.filter(x=>/^[1-9]\d{0,11}$/.test(String(x.id)) && (!namesOnly || tmmMissingName(x.name,x.id))).map(x=>String(x.id)));offset=answer.next;}while(offset!==null);}
 ids=[...new Set(ids)];for(let i=0;i<ids.length;i++){if(tmmCancelRefresh)break;status('Refreshing '+(i+1)+' of '+ids.length+'...');if(namesOnly)await tmmResolveName(ids[i]);else await tmmEnrich(ids[i]);}
 status(tmmCancelRefresh?'Refresh stopped. Completed targets remain queued/saved.':'Target information queued. Pending sync: '+queue.length+'.');
 }catch(e){status(e.message);MyDebug.log({enrichment:'stopped',error:e.message});}finally{tmmRefreshBusy=false;}}
refreshButton.addEventListener('click',()=>{const d=target();if(d)void tmmRefresh([d.id]);});
function tmmMissingName(name,id){const n=String(name||'').trim();return !n||n===String(id)||new RegExp('^Player\\s*'+String(id)+'$','i').test(n);}
async function tmmResolveName(id){
 const profile=await tmmApi('user/'+id+'/profile',900000),d=tmmProfileData(id,profile.data.profile,profile.at);
 if(!d.name.trim())throw Error('Empty player name returned');
 if(!enqueue({action:'target',id:String(id),name:saneName(d.name),source:'API'}))throw Error('Could not queue player name');
 if(el('tmm-id').value.trim()===String(id))el('tmm-name').value=saneName(d.name);
}
el('tmm-refresh-names').addEventListener('click',()=>void tmmRefresh(null,true));
el('tmm-refresh-all').addEventListener('click',()=>void tmmRefresh(null));el('tmm-stop-refresh').addEventListener('click',()=>{tmmCancelRefresh=true;status('Stopping after the current request.');});
const payrollDisplay=document.createElement('div');payrollDisplay.className='tmm-muted';el('tmm-refresh').after(payrollDisplay);
let payrollTimer=null;
function tmmPayroll(){
 clearTimeout(payrollTimer);const now=new Date(),start=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),18),delta=+now-start;
 if(delta>=0&&delta<900000)payrollDisplay.textContent='Company employee payroll: approximate 18:00-18:15 UTC window underway. Receipt not confirmed.';
 else {const next=delta<0?start:start+86400000,mins=Math.ceil((next-+now)/60000);payrollDisplay.textContent='Next company employee payroll window: '+Math.floor(mins/60)+'h '+mins%60+'m (approx. 18:00 UTC; not city jobs/directors).';}
 // Display-clock timer, not an element-loading poll. Pause while the tab is hidden.
 if(!document.hidden)payrollTimer=setTimeout(tmmPayroll,60000);
}
document.addEventListener('visibilitychange',tmmPayroll);tmmPayroll();

// One-time history: no history key persistence, no background import.
const historyBox=document.createElement('details');
historyBox.innerHTML='<summary>Historical mug import</summary><label>History API key (Full access)<input id="tmm-history-key" type="password" maxlength="16" autocomplete="off"></label><div class="tmm-muted">(Only for one time historical data import)</div><div class="tmm-muted">Reads your own Attack mug logs. The key is memory-only and cleared after fetch. Only normalized mug records go to your connected Google Sheet. This does not change your Public scouting key.</div><label>From date (UTC, inclusive)<input id="tmm-history-from" type="date"></label><label>Through date (UTC, inclusive)<input id="tmm-history-to" type="date"></label><button type="button" id="tmm-history-preview">Fetch and Preview</button><button type="button" id="tmm-history-stop">Stop / Clear Key</button><button type="button" id="tmm-history-import" disabled>Import New Records</button><pre id="tmm-history-report" style="white-space:pre-wrap;max-height:220px;overflow:auto;font-size:11px"></pre>';
el('tmm-settings').insertBefore(historyBox,el('tmm-support'));
wdProtect(el('tmm-history-key'),'16-character history key');
el('tmm-history-from').value=new Date(Date.now()-90*86400000).toISOString().slice(0,10);el('tmm-history-to').value=new Date().toISOString().slice(0,10);
let historyBusy=false,historyStop=false,historyReady=[],historyOwner='';
function tmmParseMugLog(row,type,owner,from,to){
 if(!row||row.details?.id!==type||row.details?.title!=='Attack mug')throw Error('Unexpected mug log type');
 if(typeof row.id!=='string'||!/^[-A-Za-z0-9_]{1,64}$/.test(row.id))throw Error('Unexpected log identifier');
 const id=String(row.data?.defender??''),amount=row.data?.money_mugged,t=row.timestamp;
 if(!/^[1-9]\d{0,11}$/.test(id)||!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(t))throw Error('Unexpected mug payload: defender, money_mugged or timestamp');
 if(t<from||t>to)return null;
 return {id,eventId:'history-'+owner+'-'+row.id,time:new Date(t*1000).toISOString(),yield:amount};
}
function tmmHistoryNext(link,type,from,to){
 if(link===null)return null;if(typeof link!=='string')throw Error('Missing history pagination metadata');
 const u=new URL(link,'https://api.torn.com');if(u.origin!=='https://api.torn.com'||u.pathname!=='/v2/user/log')throw Error('Unexpected pagination destination');
 // Rebuild query rather than forwarding credentials or arbitrary returned params.
 const p=new URLSearchParams({log:String(type),limit:'100',from:String(from),to:String(to)});
 for(const k of ['to','from','timestamp','nanostamp']){const v=u.searchParams.get(k);if(v!==null){if(!/^\d+(?:\.\d+)?$/.test(v))throw Error('Unexpected pagination cursor');p.set(k,v);}}
 p.set('from',String(Math.max(from,Number(p.get('from')))));p.set('to',String(Math.min(to,Number(p.get('to')))));
 return 'user/log?'+p.toString();
}
async function tmmHistoryRead(path,key){
 if(historyStop)throw Error('History fetch stopped');await tmmPace();if(historyStop)throw Error('History fetch stopped');
 await wdReserve();
 const r=await tmmTransport({headers:{Authorization:'ApiKey '+key,Accept:'application/json'},method:'GET',url:'https://api.torn.com/v2/'+path+(path.includes('?')?'&':'?')+'comment=TMMHistory108'});
 if(r.error)throw Error('History API error '+Number(r.error.code)+'. Check key permissions or quota.');return r;
}
el('tmm-history-stop').addEventListener('click',()=>{historyStop=true;wdField(el('tmm-history-key')).value='';historyReady=[];el('tmm-history-import').disabled=true;el('tmm-history-report').textContent='Stopped. History key cleared; no additional imports queued. Already queued batches remain in Pending Sync.';});
el('tmm-history-preview').addEventListener('click',async()=>{
 if(historyBusy||tmmRefreshBusy){status('Wait for the current refresh to finish.');return;}
 historyBusy=true;historyStop=false;historyReady=[];el('tmm-history-import').disabled=true;
 let secret=wdField(el('tmm-history-key')).value.trim();wdField(el('tmm-history-key')).value='';const report=el('tmm-history-report');
 try{
  if(!/^[A-Za-z0-9]{16}$/.test(secret))throw Error('Enter a 16-character Full-access history key');if(!/^[A-Za-z0-9]{16}$/.test(tmmApiKey))throw Error('Save your Public scouting key first so both keys can be checked against the same account');
  const f=el('tmm-history-from').value,t=el('tmm-history-to').value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f)||!/^\d{4}-\d{2}-\d{2}$/.test(t))throw Error('Choose both UTC dates');
  const from=Date.parse(f+'T00:00:00Z')/1000,to=Math.min(Math.floor(Date.now()/1000),Date.parse(t+'T23:59:59Z')/1000);if(!Number.isInteger(from)||!Number.isInteger(to)||from>to)throw Error('Invalid date range');
  const a=await wdVerify(tmmApiKey,['user.basic','torn.logtypes']);
  const b=await wdVerify(secret,['user.basic','user.log']);
  if(a.user.id!==b.user.id||historyStop)throw Error('Verify matching key owners before import.');
  const health=await doRequest({action:'health'});if(!health.historyImport)throw Error('Deploy bridge 1.0.10 first');
  report.textContent='Checking account and log type...';
  const normal=await tmmHistoryRead('user/basic',tmmApiKey),priv=await tmmHistoryRead('user/basic',secret);
  historyOwner=String(priv.profile?.id||'');if(!/^[1-9]\d{0,11}$/.test(historyOwner)||historyOwner!==String(normal.profile?.id||''))throw Error('History and Public keys must belong to the same Torn account');
  const types=await tmmHistoryRead('torn/logtypes',tmmApiKey);const matches=Array.isArray(types.logtypes)?types.logtypes.filter(x=>x.title==='Attack mug'):[];
  if(matches.length!==1||!Number.isInteger(matches[0].id))throw Error('Could not uniquely resolve Attack mug log type');const type=matches[0].id;
  if(b.access?.log?.custom_permissions===true&&(!Array.isArray(b.access.log.available)||!b.access.log.available.some(row=>Array.isArray(row.log_ids)&&row.log_ids.includes(type))))throw Error('History permission does not include the required log type.');
  let path='user/log?'+new URLSearchParams({log:String(type),limit:'100',from:String(from),to:String(to)}),pages=0;
  const paths=new Set(),logs=new Map();
  while(path){if(historyStop)throw Error('History fetch stopped');if(pages>=50)throw Error('Range exceeds 50 pages. Select a smaller date range; nothing imported.');if(paths.has(path))throw Error('Pagination repeated; nothing imported. Narrow the range.');paths.add(path);
   const r=await tmmHistoryRead(path,secret);if(!Array.isArray(r.log))throw Error('Unexpected user/log schema');let added=0;
   for(const row of r.log){const mug=tmmParseMugLog(row,type,historyOwner,from,to);if(mug&&!logs.has(mug.eventId)){logs.set(mug.eventId,mug);added++;}}
   pages++;report.textContent='Fetched '+logs.size+' mugs across '+pages+' page(s). No rows imported.';
   if(r.log.length===0)break;
   const next=tmmHistoryNext(r._metadata?.links?.next,type,from,to);
   if(next&&added===0)throw Error('Pagination made no progress; nothing imported. Narrow the range.');path=next;
  }
  secret='';
  const rows=[...logs.values()].sort((a,b)=>a.time.localeCompare(b.time)),statuses=[];
  for(let i=0;i<rows.length;i+=100){if(historyStop)throw Error('History preview stopped');const result=await doRequest({action:'historyPreview',owner:historyOwner,rows:rows.slice(i,i+100)});if(!Array.isArray(result.results))throw Error('Unexpected bridge preview');statuses.push(...result.results);}
  const approved=new Set(statuses.filter(r=>r.status==='new').map(r=>r.eventId));historyReady=rows.filter(r=>approved.has(r.eventId));
  const duplicate=statuses.filter(r=>r.status==='duplicate').length,review=statuses.filter(r=>r.status==='review').length;
  report.textContent='Account '+historyOwner+'; '+f+' through '+t+' UTC\n'+rows.length+' fetched; '+historyReady.length+' new; '+duplicate+' already imported; '+review+' need review.\nHistory key cleared. Only NEW rows will be imported.\n\n'+statuses.map(r=>r.time+' | '+(r.name||r.id)+' ['+r.id+'] | $'+r.yield+' | '+r.status+(r.reason?' ('+r.reason+')':'')).join('\n');
  el('tmm-history-import').disabled=!historyReady.length;
  MyDebug.log({history:'preview',fetched:rows.length,new:historyReady.length,duplicate,review});
 }catch(e){historyReady=[];report.textContent=e.message;MyDebug.log({history:'stopped',error:e.message});}finally{secret='';wdField(el('tmm-history-key')).value='';historyBusy=false;}
});
el('tmm-history-import').addEventListener('click',()=>{
 if(historyBusy||!historyReady.length)return;el('tmm-history-import').disabled=true;
 let count=0;while(historyReady.length){const rows=historyReady.slice(0,25);if(!enqueue({action:'historyImport',owner:historyOwner,rows}))break;historyReady=historyReady.slice(rows.length);count+=rows.length;}
 el('tmm-history-report').textContent=count+' records queued for local storage. Server rechecks duplicates and possible matches before each write. See debugger for imported/duplicate/review counts. Refresh Target Analysis after Pending Sync reaches 0.';
 el('tmm-history-import').disabled=!historyReady.length;
});

if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})(typeof GM_info!=='undefined'&&GM_info?.script?.name?GM_info:{script:{name:'Torn Mug Marks Tracker'}});
