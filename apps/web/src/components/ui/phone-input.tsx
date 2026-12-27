"use client";

import * as React from "react";
import {
  UA_PHONE_MAX_LENGTH,
  UA_PHONE_PLACEHOLDER,
  extractUaLocalDigits,
  formatUaPhoneInput,
} from "@ses-helper/shared";
import { Input } from "@/components/ui/input";

export interface PhoneInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange"
  > {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
}

const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  (
    {
      value,
      defaultValue,
      onValueChange,
      onChange,
      onBlur,
      onKeyDown,
      placeholder = UA_PHONE_PLACEHOLDER,
      ...props
    },
    ref
  ) => {
    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = React.useState(() =>
      formatUaPhoneInput(defaultValue ?? "")
    );

    const currentValue = isControlled ? value : internalValue;

    const commitValue = (
      nextFormatted: string,
      event?: React.ChangeEvent<HTMLInputElement>
    ) => {
      if (!isControlled) {
        setInternalValue(nextFormatted);
      }
      onValueChange?.(nextFormatted);
      if (event && onChange) {
        onChange(event);
      }
    };

    const handleChange: React.ChangeEventHandler<HTMLInputElement> = (
      event
    ) => {
      const nextFormatted = formatUaPhoneInput(event.target.value);
      commitValue(nextFormatted, event);
    };

    const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (
      event
    ) => {
      if (event.key === "Backspace") {
        const input = event.currentTarget;
        const start = input.selectionStart;
        const end = input.selectionEnd;

        // Якщо курсор стоїть одразу після роздільника маски — стираємо попередню цифру
        if (
          start !== null &&
          end !== null &&
          start === end &&
          start > 0 &&
          /\D/.test(currentValue[start - 1] ?? "")
        ) {
          event.preventDefault();
          const local = extractUaLocalDigits(currentValue);
          const nextFormatted =
            local.length <= 1
              ? ""
              : formatUaPhoneInput(`380${local.slice(0, -1)}`);
          commitValue(nextFormatted);
        }
      }
      onKeyDown?.(event);
    };

    const handleBlur: React.FocusEventHandler<HTMLInputElement> = (event) => {
      // Якщо залишився лише незаповнений префікс `+380 (`, очищуємо поле
      if (currentValue && extractUaLocalDigits(currentValue).length === 0) {
        commitValue("");
      }
      onBlur?.(event);
    };

    return (
      <Input
        ref={ref}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={UA_PHONE_MAX_LENGTH}
        placeholder={placeholder}
        value={currentValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        {...props}
      />
    );
  }
);
PhoneInput.displayName = "PhoneInput";

export { PhoneInput };
