"use client";
import React, { useState, useRef, useEffect } from "react";

type FilterDropdownProps = {
  label: string;
  options: { value: string; label: string }[];
  selectedValue: string;
  onSelect: (value: string) => void;
  icon?: string;
};

export default function FilterDropdown({ label, options, selectedValue, onSelect, icon }: FilterDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedLabel = options.find(opt => opt.value === selectedValue)?.label || label;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm transition-all"
        style={{
          borderColor: "var(--color-paper-line)",
          background: "var(--card)",
          color: "var(--color-ink)",
        }}
      >
        {icon && <span className="material-icons-round text-[18px]" style={{ color: "var(--color-blush)" }}>{icon}</span>}
        <span className="font-medium">{selectedLabel}</span>
        <span className="material-icons-round text-[18px]" style={{ color: "var(--color-ink-soft)" }}>
          {isOpen ? "expand_less" : "expand_more"}
        </span>
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-2 z-50 min-w-[200px] rounded-xl shadow-lg overflow-hidden" style={{ background: "var(--card)", borderColor: "var(--color-paper-line)" }}>
          <div className="py-1">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onSelect(option.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                  selectedValue === option.value
                    ? "font-medium"
                    : ""
                }`}
                style={{
                  color: selectedValue === option.value ? "var(--color-ink)" : "var(--color-ink-soft)",
                  background: selectedValue === option.value ? "var(--color-blush)" : "transparent",
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
