import { useCallback, useRef, useState, type FormEvent } from "react";

/** Fields marked with `data-form-ignore` (searches, filtered lists) are not tracked. */
function snapshot(form: HTMLFormElement) {
  return Array.from(form.elements)
    .filter((element) => !(element instanceof HTMLElement && element.closest("[data-form-ignore]")))
    .map((element) => {
      if (element instanceof HTMLInputElement) {
        return element.type === "checkbox" || element.type === "radio"
          ? String(element.checked)
          : element.value;
      }
      if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
        return element.value;
      }
      return "";
    })
    .join("\u0000");
}

/**
 * Tracks whether a form's fields differ from what they held when it mounted, so its save
 * button can stay disabled until there is something to save. Spread `formProps` on the
 * <form>; call `reset()` after a successful save if the form stays open.
 */
export function useFormChanged() {
  const formRef = useRef<HTMLFormElement | null>(null);
  const initial = useRef<string | null>(null);
  const [changed, setChanged] = useState(false);

  const ref = useCallback((form: HTMLFormElement | null) => {
    formRef.current = form;
    if (form && initial.current === null) initial.current = snapshot(form);
  }, []);

  const check = useCallback((event: FormEvent<HTMLFormElement>) => {
    setChanged(snapshot(event.currentTarget) !== initial.current);
  }, []);

  const reset = useCallback(() => {
    if (formRef.current) initial.current = snapshot(formRef.current);
    setChanged(false);
  }, []);

  return { changed, reset, formProps: { ref, onChange: check, onInput: check } };
}
