import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from './bottom-sheet';
import { Button, ErrorText, Text, TextField } from './ui';
import { MEAL_LABELS } from '../lib/diet-math';
import { WEEKDAY_LONG } from '../lib/labels';
import type { ImportEntry } from '../lib/diet-import';
import { parseDecimal, rangeError } from '../lib/validation';
import { spacing } from '../theme';

const str = (n: number | null | undefined) => (n == null || n === 0 ? '' : String(n).replace('.', ','));

/** Corrige una comida de la dieta leída (nombre, cantidad, calorías y macros) o la quita, antes de aplicarla al planificador. */
export function EntryEditSheet({ entry, onSave, onDelete, onClose }: { entry: ImportEntry; onSave: (patch: Partial<ImportEntry>) => void; onDelete: () => void; onClose: () => void }) {
  const [name, setName] = useState(entry.name);
  const [qty, setQty] = useState(str(entry.quantity_g));
  const [kcal, setKcal] = useState(str(entry.kcal));
  const [protein, setProtein] = useState(str(entry.protein_g));
  const [carbs, setCarbs] = useState(str(entry.carbs_g));
  const [fat, setFat] = useState(str(entry.fat_g));
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const num = (t: string) => (t.trim() === '' ? 0 : parseDecimal(t));
  const save = () => {
    const v = { kcal: num(kcal), protein: num(protein), carbs: num(carbs), fat: num(fat), qty: qty.trim() === '' ? null : parseDecimal(qty) };
    const e = {
      name: name.trim() ? (name.trim().length > 160 ? 'Máximo 160 letras' : null) : 'Escribe el nombre',
      qty: v.qty === null && qty.trim() !== '' ? 'Introduce un número válido' : v.qty !== null ? rangeError(v.qty, 1, 5000, 'g') : null,
      kcal: rangeError(v.kcal, 0, 10000, 'kcal'),
      protein: rangeError(v.protein, 0, 1000, 'g'),
      carbs: rangeError(v.carbs, 0, 2000, 'g'),
      fat: rangeError(v.fat, 0, 1000, 'g'),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    onSave({
      name: name.trim(),
      quantity_g: v.qty,
      servings: v.qty === null ? 1 : null,
      kcal: v.kcal as number,
      protein_g: v.protein as number,
      carbs_g: v.carbs as number,
      fat_g: v.fat as number,
    });
  };

  return (
    <BottomSheet visible onClose={onClose}>
      <Text variant="heading">Corregir comida</Text>
      <Text variant="caption" muted>
        {WEEKDAY_LONG[entry.weekday][0].toUpperCase() + WEEKDAY_LONG[entry.weekday].slice(1)} · {MEAL_LABELS[entry.meal]}
      </Text>
      <TextField label="Qué es" value={name} onChangeText={setName} error={errors.name} multiline />
      <TextField label="Cantidad (opcional)" suffix="g" keyboardType="decimal-pad" value={qty} onChangeText={setQty} error={errors.qty} />
      <TextField label="Calorías" suffix="kcal" keyboardType="decimal-pad" value={kcal} onChangeText={setKcal} error={errors.kcal} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField label="Proteína" suffix="g" keyboardType="decimal-pad" value={protein} onChangeText={setProtein} error={errors.protein} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Hidratos" suffix="g" keyboardType="decimal-pad" value={carbs} onChangeText={setCarbs} error={errors.carbs} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Grasa" suffix="g" keyboardType="decimal-pad" value={fat} onChangeText={setFat} error={errors.fat} />
        </View>
      </View>
      {Object.values(errors).some(Boolean) ? <ErrorText>Revisa los campos marcados.</ErrorText> : null}
      <Button title="Guardar cambios" onPress={save} />
      <Button title="Quitar esta comida" variant="danger" onPress={onDelete} />
      <Button title="Cancelar" variant="ghost" onPress={onClose} />
    </BottomSheet>
  );
}
