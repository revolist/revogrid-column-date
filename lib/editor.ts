import './style.css';
import { parseIsoDate as parseUtcDate } from '@revolist/ui/dates';
import {
  formatMaskedDraft,
  handleMaskedBeforeInput,
  handleMaskedPaste,
  handleMaskedHistory,
  normalizeMaskedInput,
  parseMaskedDraft,
} from '@revolist/ui/masked-input';
import type {
  EditCell,
  EditorBase,
  HyperFunc,
  VNode,
} from '@revolist/revogrid';
import { calendarIcon, mountCalendar, unmountCalendar } from './calendar';
import { takeCalendarRequest } from './calendar-request';
import {
  createDate,
  isDate,
  isoAdapter,
  isoDate,
  parseIsoDate,
  utcDate,
} from './keyboard-input';
import type { DateConfig } from './type';

export class ColumnEditor implements EditorBase {
  private revoFloat?: HTMLElement;
  private input?: HTMLInputElement;
  private formInput?: HTMLInputElement;
  private dialog?: HTMLDialogElement;
  private picker?: HTMLElement;
  private toggle?: HTMLButtonElement;
  private initialized = false;
  private restoreInputFocus = false;

  element?: HTMLElement | null;
  editCell?: EditCell;

  constructor(
    private data: DateConfig,
    private saveCallback: (value: any, preventFocus?: boolean) => void,
    private closeCallback: (focusNext?: boolean) => void = () => {},
  ) {}

  private get keyboardFirst() {
    return this.data.column.openCalendarOnEdit !== true;
  }

  private get adapter() {
    return this.data.column.dateAdapter ?? isoAdapter;
  }

  private get inputMask() {
    const { inputMask, dateAdapter } = this.data.column;
    return inputMask === undefined
      ? dateAdapter
        ? false
        : 'YYYY-MM-DD'
      : inputMask;
  }

  private get maskOptions() {
    return this.inputMask
      ? { mask: this.inputMask.replace(/[YMD]/g, '0') }
      : undefined;
  }

  private maskedDate(date: Date) {
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    if (this.inputMask === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
    if (this.inputMask === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
    return `${day}/${month}/${year}`;
  }

  private selectPart(position: number) {
    const input = this.input;
    if (!input || !this.inputMask) return;
    const separator = this.inputMask === 'YYYY-MM-DD' ? '-' : '/';
    const bounds = this.inputMask.split(separator).map((part) => part.length);
    let start = 0;
    for (const length of bounds) {
      const end = start + length;
      if (position <= end || end === this.inputMask.length) {
        input.setSelectionRange(start, end);
        return;
      }
      start = end + 1;
    }
  }

  private onBeforeInput = (event: InputEvent) => {
    const options = this.maskOptions;
    if (
      this.keyboardFirst &&
      this.input &&
      options &&
      handleMaskedBeforeInput(this.input, event, options)
    ) {
      this.input.removeAttribute('aria-invalid');
    }
  };

  private onPaste = (event: ClipboardEvent) => {
    const options = this.maskOptions;
    if (this.keyboardFirst && this.input && options)
      handleMaskedPaste(this.input, event, options);
  };

  private get originalValue() {
    return this.editCell?.model?.[this.editCell.prop];
  }

  private get originalIsoValue(): string {
    const value = this.originalValue;
    return isDate(value) ? utcDate(value) : value == null ? '' : String(value);
  }

  componentDidRender() {
    if (!this.element || !this.revoFloat || !this.input) return;
    const { appendTo } = this.data.column;
    const parent =
      !appendTo || appendTo === 'body'
        ? this.element.ownerDocument.body
        : appendTo;
    if (this.dialog && this.dialog.parentElement !== parent) {
      const style = this.element.ownerDocument.defaultView?.getComputedStyle(
        this.element,
      );
      if (style) {
        this.dialog.style.fontFamily = style.fontFamily;
        this.dialog.style.fontSize = style.fontSize;
        this.dialog.style.lineHeight = style.lineHeight;
        this.dialog.classList.toggle(
          'revo-date-editor-dark',
          style.colorScheme === 'dark',
        );
      }
      parent.append(this.dialog);
    }
    if (
      appendTo instanceof HTMLFormElement &&
      !appendTo.id &&
      this.formInput &&
      this.formInput.parentElement !== appendTo
    ) {
      appendTo.append(this.formInput);
    }
    if (this.initialized) return;
    this.initialized = true;

    if (!this.keyboardFirst || takeCalendarRequest(this.element, this.data)) {
      this.openCalendar();
      return;
    }

    this.input.focus({ preventScroll: true });
    const entered = this.editCell?.val;
    if (typeof entered === 'string' && entered && entered !== this.data.value) {
      this.input.value = this.maskOptions
        ? formatMaskedDraft(entered, this.maskOptions)
        : entered;
      if (this.maskOptions)
        this.input.setSelectionRange(entered.length, entered.length);
    } else if (this.data.column.selectOnFocus !== false) {
      if (this.inputMask) this.selectPart(0);
      else this.input.select();
    }
  }

  private openCalendar = () => {
    const { dialog, picker, input, revoFloat } = this;
    const column = this.data.column;
    if (
      !dialog ||
      !picker ||
      !input ||
      !revoFloat ||
      dialog.open ||
      column.disabled
    )
      return;
    const draft = this.getDate(input.value);
    const date = draft ? isoDate(draft) : this.originalIsoValue;
    mountCalendar(picker, column, date, (value) => {
      const selected = parseIsoDate(value);
      if (!selected) return;
      dialog.close();
      this.saveCallback(this.storageValue(selected));
    });

    dialog.show();
    dialog.ownerDocument.addEventListener(
      'pointerdown',
      this.onOutsidePointerDown,
      true,
    );
    this.toggle?.setAttribute('aria-expanded', 'true');
    const anchor = revoFloat.getBoundingClientRect();
    const { width, height } = dialog.getBoundingClientRect();
    const viewport = dialog.ownerDocument.documentElement;
    const top =
      anchor.bottom + height <= viewport.clientHeight
        ? anchor.bottom
        : Math.max(0, anchor.top - height);
    const left =
      column.direction === 'left' ? anchor.right - width : anchor.left;
    dialog.style.top = `${top}px`;
    dialog.style.left = `${Math.max(0, Math.min(left, viewport.clientWidth - width))}px`;
  };

  private onOutsidePointerDown = (event: PointerEvent) => {
    if (
      !this.dialog?.open ||
      this.dialog.contains(event.target as Node) ||
      this.toggle?.contains(event.target as Node)
    )
      return;
    this.dialog.close();
  };

  private onCalendarClose = () => {
    if (this.dialog?.open) return;
    this.dialog?.ownerDocument.removeEventListener(
      'pointerdown',
      this.onOutsidePointerDown,
      true,
    );
    if (this.picker) unmountCalendar(this.picker);
    this.toggle?.setAttribute('aria-expanded', 'false');
    if (this.restoreInputFocus) this.input?.focus({ preventScroll: true });
    this.restoreInputFocus = false;
  };

  private onInput = (event: InputEvent) => {
    const input = this.input;
    if (!input || event.isComposing) return;
    input.removeAttribute('aria-invalid');
    if (this.keyboardFirst) {
      if (this.maskOptions) normalizeMaskedInput(input, this.maskOptions);
    } else {
      const draft = this.readDraft();
      if (draft !== undefined) this.saveCallback(this.draftValue(draft));
    }
  };

  private onKeyDown = (event: KeyboardEvent) => {
    // Keep grid keyboard handlers from intercepting text input.
    if (event.key !== 'Enter' && event.key !== 'Tab') event.stopPropagation();
    if (event.isComposing) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      this.openCalendar();
    } else if (
      this.keyboardFirst &&
      this.maskOptions &&
      this.input &&
      handleMaskedHistory(this.input, event)
    ) {
      return;
    } else if (
      this.keyboardFirst &&
      this.inputMask &&
      this.input &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      const start = this.input.selectionStart ?? 0;
      const end = this.input.selectionEnd ?? start;
      event.preventDefault();
      this.selectPart(
        event.key === 'ArrowLeft'
          ? Math.max(0, start - 2)
          : Math.min(this.input.value.length, end + 1),
      );
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeCallback(false);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      const draft = this.readDraft();
      if (draft === undefined) {
        event.preventDefault();
        event.stopPropagation();
        this.input?.setAttribute('aria-invalid', 'true');
        return;
      }
      this.saveCallback(this.draftValue(draft), event.key === 'Tab');
    }
  };

  private getDate(text: string) {
    const mask =
      this.keyboardFirst && !this.data.column.dateAdapter
        ? this.inputMask
        : false;
    const parts =
      mask && mask !== 'YYYY-MM-DD'
        ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
        : null;
    const date = parts
      ? isoAdapter.parse(
          `${parts[3]}-${mask === 'MM/DD/YYYY' ? parts[1] : parts[2]}-${mask === 'MM/DD/YYYY' ? parts[2] : parts[1]}`,
          createDate,
        )
      : this.adapter.parse(text, createDate);
    if (!isDate(date) || date.getFullYear() < 100 || date.getFullYear() > 9999)
      return undefined;
    const value = isoDate(date);
    const column = this.data.column;
    if (
      (column.min && value < column.min) ||
      (column.max && value > column.max) ||
      column.isDateDisabled?.(date)
    )
      return undefined;
    return date;
  }

  private storageValue(date: Date) {
    const value = isoDate(date);
    if (!this.data.column.valueAsDate) return value;
    if (!this.keyboardFirst) return date;

    const original = this.originalValue;
    if (isDate(original) && utcDate(original) === value) return original;
    return parseUtcDate(value);
  }

  beforeAutoSave(value: unknown) {
    return value !== undefined;
  }

  private readDraft() {
    const column = this.data.column;
    if (!this.input || column.disabled) return undefined;
    if (!this.input.value) return column.required ? undefined : '';
    if (
      this.maskOptions &&
      parseMaskedDraft(this.input.value, this.maskOptions).value === null &&
      !/\d/.test(this.input.value)
    )
      return column.required ? undefined : '';
    return this.getDate(this.input.value);
  }

  private draftValue(draft: Date | '') {
    if (draft) return this.storageValue(draft);
    if (!this.data.column.valueAsDate) return '';
    return this.keyboardFirst ? null : undefined;
  }

  getValue() {
    const draft = this.readDraft();
    if (draft === undefined) return undefined;
    if (this.keyboardFirst) return this.draftValue(draft);
    // Calendar-first callers and grid autosave historically get an ISO string.
    return draft ? isoDate(draft) : '';
  }

  disconnectedCallback() {
    this.dialog?.ownerDocument.removeEventListener(
      'pointerdown',
      this.onOutsidePointerDown,
      true,
    );
    this.input = undefined;
    this.formInput?.remove();
    this.formInput = undefined;
    this.dialog?.close();
    if (this.picker) unmountCalendar(this.picker);
    this.dialog?.remove();
    this.picker = this.toggle = this.dialog = this.revoFloat = undefined;
  }

  render(h: HyperFunc<VNode>) {
    const { column } = this.data;
    const form =
      column.appendTo instanceof HTMLFormElement
        ? column.appendTo.id || undefined
        : undefined;
    const date = parseIsoDate(this.originalIsoValue);
    const text = column.localization ?? {};
    const label = text.buttonLabel ?? 'Choose date';
    const selectedDate =
      date &&
      new Intl.DateTimeFormat(text.locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    const buttonLabel = selectedDate
      ? `${label}, ${text.selectedDateMessage ?? 'Selected date is'} ${selectedDate}`
      : label;
    return h('div', { class: 'revo-holder' }, [
      h(
        'div',
        {
          class: 'revo-float revo-date-editor',
          onMouseUp: (event: MouseEvent) => event.stopPropagation(),
          ref: (el: HTMLElement) => {
            this.revoFloat = el;
          },
        },
        [
          h('input', {
            class: 'revo-date-input',
            type: 'text',
            id: column.identifier,
            form,
            role: column.role,
            placeholder: text.placeholder ?? 'YYYY-MM-DD',
            'aria-label': text.placeholder ?? 'YYYY-MM-DD',
            disabled: column.disabled,
            required: column.required,
            autocomplete: 'off',
            'aria-autocomplete': 'none',
            value:
              this.keyboardFirst && this.maskOptions
                ? date
                  ? this.maskedDate(date)
                  : formatMaskedDraft(this.originalIsoValue, this.maskOptions)
                : date
                  ? this.adapter.format(date)
                  : this.originalIsoValue,
            ref: (el: HTMLInputElement) => {
              if (el && this.input !== el) {
                el.addEventListener('beforeinput', this.onBeforeInput);
                el.addEventListener('paste', this.onPaste);
              }
              this.input = el;
              if (el && form) el.setAttribute('form', form);
            },
            onInput: this.onInput,
            onClick: () => {
              if (
                this.keyboardFirst &&
                this.inputMask &&
                this.input &&
                this.input.selectionStart === this.input.selectionEnd
              )
                this.selectPart(this.input.selectionStart ?? 0);
            },
            onKeyDown: this.onKeyDown,
          }),
          h('input', {
            type: 'hidden',
            form,
            ref: (el: HTMLInputElement) => {
              this.formInput = el;
              if (el && form) el.setAttribute('form', form);
            },
            name: column.name ?? 'date',
            value: this.originalIsoValue,
          }),
          h('button', {
            type: 'button',
            class: 'revo-date-toggle',
            'aria-label': buttonLabel,
            'aria-haspopup': 'dialog',
            'aria-expanded': 'false',
            disabled: column.disabled,
            innerHTML: calendarIcon,
            ref: (el: HTMLButtonElement) => {
              this.toggle = el;
            },
            onClick: () => {
              if (this.dialog?.open) {
                this.restoreInputFocus = true;
                this.dialog.close();
              } else this.openCalendar();
            },
          }),
          h(
            'dialog',
            {
              class: 'revo-date-dialog',
              'aria-label': text.calendarHeading ?? label,
              ref: (el: HTMLDialogElement) => {
                this.dialog = el;
              },
              onKeyDown: (event: KeyboardEvent) => {
                event.stopPropagation();
                if (event.key === 'Escape') {
                  event.preventDefault();
                  this.restoreInputFocus = true;
                  this.dialog?.close();
                }
              },
              onMouseUp: (event: MouseEvent) => event.stopPropagation(),
              onTouchEnd: (event: TouchEvent) => event.stopPropagation(),
              onClose: this.onCalendarClose,
            },
            [
              h('div', {
                ref: (el: HTMLElement) => {
                  this.picker = el;
                },
              }),
            ],
          ),
        ],
      ),
    ]);
  }
}
