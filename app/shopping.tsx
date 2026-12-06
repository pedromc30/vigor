import { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button, Card, ChipSingle, ErrorText, Screen, Text } from '../src/components/ui';
import { getRecipesByIds, listPlan } from '../src/lib/diet';
import { buildShoppingList, formatGrams, scaleShoppingList } from '../src/lib/diet-math';
import { loadPref, savePref } from '../src/lib/local-prefs';
import { useFocusData } from '../src/lib/use-focus-data';
import { spacing, useTheme } from '../src/theme';

const CHECKED_KEY = 'vigor.shopping.checked';
const WEEKS_KEY = 'vigor.shopping.weeks';
type Weeks = '1' | '2' | '4';

/** Lista de la compra de la semana del planificador, para 1, 2 o 4 semanas. Lo marcado como comprado se recuerda en este móvil. */
export default function Shopping() {
  const router = useRouter();
  const { colors } = useTheme();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [weeks, setWeeks] = useState<Weeks>('1');
  useEffect(() => {
    void Promise.all([loadPref<string[]>(CHECKED_KEY, []), loadPref<Weeks>(WEEKS_KEY, '1')]).then(([c, w]) => {
      setChecked(new Set(Array.isArray(c) ? c : []));
      setWeeks(w === '2' || w === '4' ? w : '1');
    });
  }, []);
  const { data, error, loading } = useFocusData(async () => {
    const plan = await listPlan();
    const recipeIds = [...new Set(plan.map((p) => p.recipe_id).filter(Boolean))] as string[];
    const recipes = await getRecipesByIds(recipeIds);
    const map = Object.fromEntries(
      recipes.map((r) => [
        r.id,
        {
          servings: r.servings,
          items: r.recipe_items.filter((i) => i.foods).map((i) => ({ food_id: i.food_id, name: i.foods!.name, grams: i.grams })),
        },
      ]),
    );
    return { list: buildShoppingList(plan, map), planned: plan.length };
  });

  const persist = (next: Set<string>) => {
    setChecked(next);
    void savePref(CHECKED_KEY, [...next]);
  };
  const toggle = (key: string) => {
    const next = new Set(checked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    persist(next);
  };

  const factor = Number(weeks);
  const list = scaleShoppingList(data?.list ?? [], factor);
  const fmt = (i: { grams: number; units?: number }) => [i.grams > 0 ? formatGrams(i.grams) : null, i.units ? `${i.units} ud.` : null].filter(Boolean).join(' · ');

  const share = async () => {
    if (!list.length) return;
    const text = [`Lista de la compra (Vigor) · ${weeks === '1' ? '1 semana' : `${weeks} semanas`}`, ...list.map((i) => `- ${i.name}: ${fmt(i)}`)].join('\n');
    try {
      await Share.share({ message: text });
    } catch {
      // El usuario canceló o la plataforma no soporta compartir.
    }
  };

  return (
    <Screen>
      <Text variant="title">Lista de la compra</Text>
      <Text muted>Suma de todo lo que has planificado para la semana, multiplicada por las semanas que elijas. Las recetas se descomponen en ingredientes. En las dietas importadas de un archivo, los ingredientes se sacan del texto de cada comida: es una estimación.</Text>
      <ChipSingle<Weeks>
        value={weeks}
        onChange={(v) => {
          const w = v ?? '1';
          setWeeks(w);
          void savePref(WEEKS_KEY, w);
        }}
        options={[
          { key: '1', label: '1 semana' },
          { key: '2', label: '2 semanas' },
          { key: '4', label: '4 semanas' },
        ]}
      />
      <ErrorText>{error}</ErrorText>
      {loading ? <Text muted>Cargando…</Text> : null}
      {data && !data.planned ? <Text muted>Aún no has planificado ninguna comida. Añade alimentos o recetas en el planificador.</Text> : null}
      {data && data.planned > 0 && !data.list.length ? (
        <Text muted>Lo planificado no tiene alimentos que se puedan comprar (por ejemplo, porque se borraron).</Text>
      ) : null}

      {list.length ? (
        <Card>
          {list.map((i) => {
            const on = checked.has(i.key);
            return (
              <Pressable
                key={i.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggle(i.key)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 }}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.primary : colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ textDecorationLine: on ? 'line-through' : 'none', opacity: on ? 0.5 : 1 }}>{i.name}</Text>
                </View>
                <Text muted>{fmt(i)}</Text>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      {list.length ? <Button title="Compartir lista" variant="secondary" onPress={() => void share()} /> : null}
      {checked.size ? <Button title={`Desmarcar todo (${checked.size})`} variant="ghost" onPress={() => persist(new Set())} /> : null}
      <Button title="Volver" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
