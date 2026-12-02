"use client";

import React from "react";

interface VariationSelectorProps {
  label: string;
  options: string[] | Array<{ nombre: string; precio?: number }>;
  selectedValue: string;
  onSelect: (value: string) => void;
  disabled?: boolean;
}

export default function VariationSelector({
  label,
  options,
  selectedValue,
  onSelect,
  disabled = false,
}: VariationSelectorProps) {
  const handleClick = (option: string) => {
    if (disabled) return;
    // Si ya está seleccionado, deselecciona (pasa string vacío)
    // Si no está seleccionado, lo selecciona
    if (selectedValue === option) {
      onSelect("");
    } else {
      onSelect(option);
    }
  };

  // Normalizar opciones a formato { nombre, precio }
  const normalizedOptions = options.map(opt => {
    if (typeof opt === 'string') {
      return { nombre: opt, precio: undefined };
    }
    return opt;
  });

  return (
    <div className="flex flex-col gap-2.5">
      <label className="text-xs font-semibold text-slate-700 dark:text-white/80 uppercase tracking-wide">
        {label}
      </label>

      <div className="flex flex-wrap gap-2">
        {normalizedOptions.map((option) => (
          <button
            key={option.nombre}
            onClick={() => handleClick(option.nombre)}
            disabled={disabled}
            className={`
              px-4 py-2 rounded-lg font-medium text-sm transition-all
              border whitespace-nowrap bg-white text-slate-900
              ${
                selectedValue === option.nombre
                  ? "border-black bg-white text-black shadow-sm"
                  : "border-slate-300 text-slate-900 hover:border-black/60 hover:shadow-sm"
              }
              ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
            `}
            title={selectedValue === option.nombre ? `Haz clic para deseleccionar ${option.nombre}` : `Haz clic para seleccionar ${option.nombre}`}
          >
            {option.nombre}
            {option.precio !== undefined && option.precio !== null && (
              <span className="ml-1 text-xs text-rose-600">(+${option.precio})</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
