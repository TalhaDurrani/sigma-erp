"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string; disabled: boolean; hidden: boolean; group?: string };
type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "multiple"> & { multiple?: false; placeholder?: string };
function textOf(children: React.ReactNode): string {
  return React.Children.toArray(children).map(child => typeof child === "string" || typeof child === "number" ? String(child) : React.isValidElement<{ children?: React.ReactNode }>(child) ? textOf(child.props.children) : "").join("");
}
function optionsOf(children: React.ReactNode, group?: string, groupDisabled = false): Option[] {
  return React.Children.toArray(children).flatMap(child => {
    if (!React.isValidElement<{ children?: React.ReactNode; value?: string | number; label?: string; disabled?: boolean; hidden?: boolean }>(child)) return [];
    if (child.type === "option") return [{ value: String(child.props.value ?? textOf(child.props.children)), label: child.props.label ?? textOf(child.props.children), disabled: groupDisabled || !!child.props.disabled, hidden: !!child.props.hidden, group }];
    return optionsOf(child.props.children, child.type === "optgroup" ? child.props.label : group, groupDisabled || (child.type === "optgroup" && !!child.props.disabled));
  });
}

/** A keyboard-accessible dropdown backed by a native select for forms and React change events. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select({ children, className, value, defaultValue, disabled, required, placeholder = "Select an option", onInvalid, ...props }, forwardedRef) {
  const native = React.useRef<HTMLSelectElement>(null), trigger = React.useRef<HTMLButtonElement>(null), panel = React.useRef<HTMLDivElement>(null), filter = React.useRef<HTMLInputElement>(null);
  const optionNodes = React.useRef(new Map<string, HTMLButtonElement>());
  React.useImperativeHandle(forwardedRef, () => native.current!, []);
  const id = React.useId(), listId = `erp-select-${id}`;
  const [open, setOpen] = React.useState(false), [query, setQuery] = React.useState("");
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue == null ? undefined : String(defaultValue));
  const [label, setLabel] = React.useState(props["aria-label"] ?? ""), [invalid, setInvalid] = React.useState(false);
  const [position, setPosition] = React.useState({ left: 0, top: 0, width: 0, maxHeight: 280, upward: false });
  const explicitLabel = props["aria-label"], inputId = props.id, inputName = props.name;
  const options = optionsOf(children), selectedValue = value == null ? uncontrolled ?? options.find(o => !o.disabled)?.value ?? "" : String(value);
  const selected = options.find(o => o.value === selectedValue), searchable = options.filter(o => !o.hidden).length > 8;
  const visible = options.filter(o => !o.hidden && (!query || `${o.label} ${o.group ?? ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())));
  const typeahead = React.useRef({ text: "", time: 0 });
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const source = native.current?.labels?.[0];
      if (source && !explicitLabel) { const copy = source.cloneNode(true) as HTMLElement; copy.querySelectorAll("[data-erp-select]").forEach(n => n.remove()); setLabel(copy.textContent?.trim() ?? ""); }
    });
    return () => cancelAnimationFrame(frame);
  }, [inputId, inputName, explicitLabel]);
  React.useEffect(() => {
    const form = native.current?.form;
    function reset() { requestAnimationFrame(() => { setUncontrolled(native.current?.value); setInvalid(false); setOpen(false); }); }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  function close(returnFocus = false) { setOpen(false); setQuery(""); if (returnFocus) trigger.current?.focus(); }
  function updatePosition() {
    const rect = trigger.current?.getBoundingClientRect(); if (!rect) return;
    const below = window.innerHeight - rect.bottom - 12, above = rect.top - 12;
    const upward = below < 220 && above > below, maxHeight = Math.min(320, Math.max(120, upward ? above : below));
    const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 24);
    setPosition({ left: Math.min(Math.max(12, rect.left), window.innerWidth - width - 12), top: upward ? rect.top - 5 : rect.bottom + 5, width, maxHeight, upward });
  }
  function show() { if (disabled) return; updatePosition(); setQuery(""); setOpen(true); }
  React.useLayoutEffect(() => {
    if (!open) return;
    if (searchable) filter.current?.focus();
    else (optionNodes.current.get(selectedValue) ?? [...optionNodes.current.values()].find(el => !el.disabled))?.focus();
  }, [open, searchable, selectedValue]);
  React.useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) { const target = event.target as Node; if (!trigger.current?.contains(target) && !panel.current?.contains(target)) setOpen(false); }
    function reposition() { updatePosition(); }
    document.addEventListener("pointerdown", outside, true); window.addEventListener("resize", reposition); window.addEventListener("scroll", reposition, { capture: true, passive: true });
    return () => { document.removeEventListener("pointerdown", outside, true); window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true); };
  }, [open, searchable, selectedValue]);
  function choose(option: Option) {
    if (option.disabled || !native.current) return;
    native.current.value = option.value;
    setUncontrolled(option.value); setInvalid(false);
    native.current.dispatchEvent(new Event("change", { bubbles: true }));
    close(true);
  }
  function menuKey(event: React.KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === "Tab") {
      const root = trigger.current?.closest("dialog[open]") ?? document;
      const focusable = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]')].filter(el => !panel.current?.contains(el) && !el.closest('[aria-hidden="true"]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      const index = focusable.indexOf(trigger.current!), next = focusable[index + (event.shiftKey ? -1 : 1)];
      close(true); if (next) { event.preventDefault(); next.focus(); } return;
    }
    const enabled = visible.filter(o => !o.disabled), focused = enabled.findIndex(o => optionNodes.current.get(o.value) === document.activeElement);
    let index = -1;
    if (event.key === "ArrowDown") index = Math.min(enabled.length - 1, focused + 1);
    if (event.key === "ArrowUp") index = focused < 0 ? enabled.length - 1 : Math.max(0, focused - 1);
    if (event.key === "Home" && event.target !== filter.current) index = 0;
    if (event.key === "End" && event.target !== filter.current) index = enabled.length - 1;
    if (index >= 0 && enabled[index]) { event.preventDefault(); optionNodes.current.get(enabled[index].value)?.focus(); return; }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && event.target !== filter.current) {
      const now = Date.now(); typeahead.current = { text: (now - typeahead.current.time < 700 ? typeahead.current.text : "") + event.key.toLocaleLowerCase(), time: now };
      const found = enabled.find(o => o.label.toLocaleLowerCase().startsWith(typeahead.current.text));
      if (found) { event.preventDefault(); optionNodes.current.get(found.value)?.focus(); }
    }
  }
  const accessibleName = label || props.name || placeholder;
  const target = typeof document === "undefined" ? null : trigger.current?.closest("dialog[open]") ?? document.body;
  return <span className="erp-select" data-erp-select>
    <select {...props} ref={native} value={value} defaultValue={defaultValue} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none", clipPath: "inset(50%)", margin: 0, padding: 0, border: 0 }} onInvalid={e => { onInvalid?.(e); e.preventDefault(); setInvalid(true); trigger.current?.focus(); }} onChange={e => { setUncontrolled(e.target.value); setInvalid(false); props.onChange?.(e); }}>{children}</select>
    <button ref={trigger} type="button" role="combobox" aria-autocomplete="none" disabled={disabled} className={cn("erp-select-trigger", className)} aria-label={`${accessibleName}: ${selected?.label ?? placeholder}`} aria-labelledby={props["aria-labelledby"] ? `${props["aria-labelledby"]} ${listId}-value` : undefined} aria-describedby={props["aria-describedby"]} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-required={required} aria-invalid={invalid || props["aria-invalid"]} onClick={() => open ? close() : show()} onKeyDown={e => { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } else if (e.key === "Escape") close(); }}><span id={`${listId}-value`} className={!selected?.value ? "erp-select-placeholder" : ""}>{selected?.label ?? placeholder}</span><ChevronDown size={15} aria-hidden="true" className={open ? "is-expanded" : ""}/></button>
    {invalid && <span className="erp-select-invalid" role="alert">Please select an option.</span>}
    {open && target && createPortal(<div ref={panel} className="erp-select-panel" style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight, transform: position.upward ? "translateY(-100%)" : undefined }} onKeyDown={menuKey}>{searchable && <div className="erp-select-filter"><Search size={15} aria-hidden="true"/><input ref={filter} aria-label={`Filter ${accessibleName} options`} value={query} placeholder="Search options…" onChange={e => setQuery(e.target.value)}/></div>}<div id={listId} role="listbox" aria-label={accessibleName} className="erp-select-options">{visible.map((option, index) => <React.Fragment key={option.value}>{option.group && option.group !== visible[index - 1]?.group && <div className="erp-select-group" role="presentation">{option.group}</div>}<button ref={node => { if (node) optionNodes.current.set(option.value, node); else optionNodes.current.delete(option.value); }} type="button" role="option" aria-selected={option.value === selectedValue} aria-posinset={index + 1} aria-setsize={visible.length} disabled={option.disabled} tabIndex={-1} className="erp-select-option" onClick={() => choose(option)}><span>{option.label}</span>{option.value === selectedValue && <Check size={15} aria-hidden="true"/>}</button></React.Fragment>)}{!visible.length && <p className="erp-select-empty">No matching options</p>}</div></div>, target)}
  </span>;
});
