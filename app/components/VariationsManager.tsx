"use client";

import React, { useMemo, useCallback } from "react";
import VariationSelector from "./VariationSelector";

interface StockVariant {
  cantidad: number;
  precio?: number;
  attributes?: Record<string, string>;
  label?: string;
  variantKey?: string;
  talla?: string;
  color?: string;
}

interface VariationsManagerProps {
  stockVariants: StockVariant[];
  variationAttributeIds: string[];
  attributeNames: Record<string, string>; // Mapeo de ID -> nombre del atributo
  attributesData: any[]; // Datos completos de atributos con precios
  selectedVariations: Record<string, string>; // Mapeo de atributoId -> valor seleccionado
  onVariationChange: (attrId: string, value: string) => void;
  onStockChange?: (stock: number) => void;
  variacionFijaPrecioMap?: Record<string, string>; // Mapeo de variaciones a tipos de precio
  selectedPrecioId?: string; // ID del tipo de precio seleccionado
  multiPrecios?: any[]; // Array de multiprecios del producto
}

export default function VariationsManager({
  stockVariants,
  variationAttributeIds,
  attributeNames,
  attributesData,
  selectedVariations,
  onVariationChange,
  onStockChange,
  variacionFijaPrecioMap = {},
  selectedPrecioId = "",
  multiPrecios = [],
}: VariationsManagerProps) {
  // Calcular opciones disponibles para cada atributo
  const availableOptions = useMemo(() => {
    const formatted: Record<string, Array<{ nombre: string; precio?: number }>> = {};

    variationAttributeIds.forEach((targetAttrId) => {
      const valuesSet = new Set<string>();

      stockVariants.forEach((variant) => {
        if (variant.cantidad <= 0) {
          return;
        }

        const attrs = variant.attributes || {};
        const normalizedAttrs: Record<string, string> = {};
        Object.entries(attrs).forEach(([k, v]: [string, any]) => {
          normalizedAttrs[k] = typeof v === "object" && v !== null ? String(v.nombre ?? "") : String(v ?? "");
        });
        const isCompatibleWithOtherSelections = variationAttributeIds.every((attrId) => {
          if (attrId === targetAttrId) {
            return true;
          }

          if (!selectedVariations[attrId]) {
            return true;
          }

          return normalizedAttrs[attrId] === selectedVariations[attrId];
        });

        if (isCompatibleWithOtherSelections && normalizedAttrs[targetAttrId]) {
          valuesSet.add(normalizedAttrs[targetAttrId]);
        }
      });

      // Obtener datos de precios del atributo
      const attrData = attributesData.find((a: any) => a.id === targetAttrId);
      const valoresConPrecio = Array.from(valuesSet).map(valorNombre => {
        const valorData = attrData?.valores?.find((v: any) => v.nombre === valorNombre);
        return {
          nombre: valorNombre,
          precio: valorData?.precio
        };
      });

      // Filtrar por tipo de precio si hay multiprecios configurados
      const filteredValores = valoresConPrecio.filter((valor: any) => {
        // Si no hay multiprecios o no hay tipo seleccionado, mostrar todos
        if (!multiPrecios || multiPrecios.length === 0 || !selectedPrecioId) {
          return true;
        }

        const mapKey = `${targetAttrId}:${valor.nombre}`;
        const precioTipoId = variacionFijaPrecioMap[mapKey];

        // Si el valor está configurado en el mapa
        if (precioTipoId) {
          // Mostrar solo si es "todos" o coincide con el tipo seleccionado
          return precioTipoId === "todos" || precioTipoId === selectedPrecioId;
        } else {
          // Si NO está configurado en el mapa, mostrar para todos (comportamiento por defecto)
          return true;
        }
      });

      formatted[targetAttrId] = filteredValores.sort((a, b) => a.nombre.localeCompare(b.nombre));
    });

    return formatted;
  }, [stockVariants, variationAttributeIds, selectedVariations, attributesData, variacionFijaPrecioMap, selectedPrecioId, multiPrecios]);

  // Calcular stock disponible
  const currentStock = useMemo(() => {
    // Verificar si todas las variaciones requeridas están seleccionadas
    const allSelected = variationAttributeIds.every(
      (attrId) => selectedVariations[attrId]
    );

    if (!allSelected) {
      return 0;
    }

    // Encontrar la variante que coincida
    const matchingVariants = stockVariants.filter((variant) => {
      const attrs = variant.attributes || {};
      return variationAttributeIds.every((attrId) => {
        const v: any = attrs[attrId];
        const valor = typeof v === "object" && v !== null ? String(v.nombre ?? "") : String(v ?? "");
        return valor === selectedVariations[attrId];
      });
    });

    return matchingVariants.reduce((sum, variant) => sum + (variant.cantidad || 0), 0);
  }, [stockVariants, variationAttributeIds, selectedVariations]);

  // Notificar cambio de stock
  React.useEffect(() => {
    onStockChange?.(currentStock);
  }, [currentStock, onStockChange]);

  // Seleccionar por defecto la primera opción de la primera variación cuando exista.
  React.useEffect(() => {
    const firstAttrId = variationAttributeIds[0];
    if (!firstAttrId) return;

    const firstOption = availableOptions[firstAttrId]?.[0];
    if (!firstOption) return;

    if (!selectedVariations[firstAttrId]) {
      onVariationChange(firstAttrId, firstOption);
    }
  }, [variationAttributeIds, availableOptions, selectedVariations, onVariationChange]);

  // Manejar cambio de variación - limpiar opciones dependientes
  const handleVariationChange = useCallback(
    (attrId: string, value: string) => {
      // Encontrar el índice del atributo actual
      const currentIndex = variationAttributeIds.indexOf(attrId);

      // Limpiar valores de atributos posteriores
      const newSelections = { ...selectedVariations };
      newSelections[attrId] = value;

      variationAttributeIds.slice(currentIndex + 1).forEach((laterAttrId) => {
        delete newSelections[laterAttrId];
      });

      // Aplicar cambios uno por uno
      onVariationChange(attrId, value);
      variationAttributeIds.slice(currentIndex + 1).forEach((laterAttrId) => {
        onVariationChange(laterAttrId, "");
      });
    },
    [variationAttributeIds, selectedVariations, onVariationChange]
  );

  return (
    <div className="space-y-4 border-t border-slate-100 dark:border-white/6 pt-4">
      {variationAttributeIds.map((attrId, index) => {
        const attrName = attributeNames[attrId];
        // Sin nombre resuelto (atributos aún cargando / ID de Firestore):
        // no renderizar el selector para no exponer el ID interno
        if (!attrName) return null;
        const options = availableOptions[attrId] || [];
        const isEnabled = index === 0 || selectedVariations[variationAttributeIds[index - 1]];

        return (
          <VariationSelector
            key={attrId}
            label={attrName}
            options={options}
            selectedValue={selectedVariations[attrId] || ""}
            onSelect={(value) => handleVariationChange(attrId, value)}
            disabled={!isEnabled || options.length === 0}
          />
        );
      })}

      {/* Mostrar stock disponible */}
      {variationAttributeIds.every((attrId) => selectedVariations[attrId]) && (
        <div className="pt-2 border-t border-slate-100 dark:border-white/6">
          <p className="text-xs text-slate-600 dark:text-white/50">
            <span className="font-semibold">Stock disponible:</span>{" "}
            <span className={currentStock > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
              {currentStock} unidades
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
