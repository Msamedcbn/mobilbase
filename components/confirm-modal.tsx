"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type ConfirmOptions = { danger?: boolean; confirmLabel?: string; cancelLabel?: string };
type DialogState = { message: string; options?: ConfirmOptions; text?: string };

/** Tarayıcının kendi onay ve yazı pencereleri yerine, panelin görünümünde çalışan pencere. */
export function useConfirm() {
  const [state, setState] = useState<DialogState | null>(null);
  const resolver = useRef<((value: boolean | string | null) => void) | null>(null);

  const open = useCallback((next: DialogState) => {
    setState(next);
    return new Promise<any>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const confirm = useCallback(
    (message: string, options?: ConfirmOptions): Promise<boolean> => open({ message, options }).then(Boolean),
    [open],
  );
  /** Kısa bir metin ister; vazgeçilirse null döner. */
  const askText = useCallback(
    (message: string, initial = "", options?: ConfirmOptions): Promise<string | null> =>
      open({ message, options, text: initial }).then((value) => (typeof value === "string" ? value : null)),
    [open],
  );

  const close = useCallback((value: boolean | string | null) => {
    setState(null);
    resolver.current?.(value);
    resolver.current = null;
  }, []);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state, close]);

  const confirmDialog = state
    ? createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 p-4">
          <form
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-message"
            className="w-full max-w-sm space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              close(state.text === undefined ? true : state.text);
            }}
          >
            <p id="confirm-message" className="text-sm font-medium leading-relaxed text-slate-800">{state.message}</p>
            {state.text !== undefined && (
              <input
                autoFocus
                className="field"
                aria-labelledby="confirm-message"
                value={state.text}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setState({ ...state, text: e.target.value })}
              />
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="plain-btn" onClick={() => close(null)}>{state.options?.cancelLabel ?? "Vazgeç"}</button>
              <button
                type="submit"
                autoFocus={state.text === undefined}
                className={`primary-btn ${state.options?.danger ? "!bg-rose-700 hover:!bg-rose-800" : ""}`}
              >
                {state.options?.confirmLabel ?? "Onayla"}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )
    : null;

  return { confirm, askText, confirmDialog };
}
