import { Card, Group, NumberInput, Stack, Switch, Text, Title } from "@mantine/core";
import { useRef, useState, type KeyboardEvent } from "react";
import { ApiError } from "../../api/client";
import { useTabLimits, useUpdateTabLimits, type TabLimits } from "../../api/settings";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import { log } from "../../log";
import {
  MAX_LOADED_LIMIT,
  MAX_OPEN_LIMIT,
  adjustLoaded,
  fromTabLimits,
  sameAsSaved,
  toTabLimits,
  validateTabLimits,
  type TabLimitsErrors,
  type TabLimitsForm,
} from "./tabLimitsForm";

export function TabLimitsCard() {
  const limitsQuery = useTabLimits();

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Abas</Title>
        <QueryState query={limitsQuery}>{(limits) => <TabLimitsFields saved={limits} />}</QueryState>
      </Stack>
    </Card>
  );
}

const toFieldValue = (value: number | string): number | "" => (typeof value === "number" ? value : "");

// Sem botão de salvar: os números salvam ao sair do campo (ou com Enter) e o
// "Sem limite" no clique. Enquanto se digita nada é salvo, para "15" nunca
// salvar "1" no meio do caminho (o que fecharia abas na hora).
function TabLimitsFields({ saved }: { saved: TabLimits }) {
  const [form, setForm] = useState<TabLimitsForm>(() => fromTabLimits(saved));
  const [errors, setErrors] = useState<TabLimitsErrors>({});
  // Último valor enviado: evita um segundo PUT igual (Enter seguido de sair do campo).
  const lastSent = useRef<TabLimits>(saved);
  const update = useUpdateTabLimits();

  function commit(next: TabLimitsForm) {
    const adjusted = adjustLoaded(next);
    setForm(adjusted);

    const validation = validateTabLimits(adjusted);
    setErrors(validation);
    if (Object.keys(validation).length > 0 || sameAsSaved(adjusted, lastSent.current)) {
      return;
    }

    const previous = lastSent.current;
    const limits = toTabLimits(adjusted);
    lastSent.current = limits;
    update.mutate(limits, {
      onSuccess: () => {
        log.info("settings.tab_limits_saved", { max_open: limits.maxOpen, max_loaded: limits.maxLoaded });
        notifySuccess("Limites de abas salvos");
      },
      onError: (error) => {
        lastSent.current = previous;
        if (error instanceof ApiError && error.fields) {
          setErrors({ maxOpen: error.fields.maxOpen, maxLoaded: error.fields.maxLoaded });
        } else {
          notifyError(error);
        }
      },
    });
  }

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      commit(form);
    }
  };

  return (
    <Stack gap="lg">
      <Stack gap={6}>
        <Group align="flex-end" gap="md">
          <NumberInput
            label="Máximo de abas abertas"
            w={120}
            min={1}
            max={MAX_OPEN_LIMIT}
            allowDecimal={false}
            allowNegative={false}
            clampBehavior="none"
            disabled={form.unlimited}
            value={form.maxOpen}
            error={errors.maxOpen}
            onChange={(value) => setForm((prev) => ({ ...prev, maxOpen: toFieldValue(value) }))}
            onBlur={() => commit(form)}
            onKeyDown={onEnter}
            styles={{ label: { whiteSpace: "nowrap" } }}
          />
          <Switch
            label="Sem limite"
            mb={8}
            checked={form.unlimited}
            onChange={(e) => commit({ ...form, unlimited: e.currentTarget.checked })}
          />
        </Group>
        <Text size="xs" c="dimmed">
          Ao abrir uma aba além do limite, a aba que você olhou há mais tempo é fechada.
        </Text>
      </Stack>

      <Stack gap={6}>
        <NumberInput
          label="Máximo de abas carregadas"
          w={120}
          min={1}
          max={form.unlimited || form.maxOpen === "" ? MAX_LOADED_LIMIT : Math.min(MAX_LOADED_LIMIT, form.maxOpen)}
          allowDecimal={false}
          allowNegative={false}
          clampBehavior="none"
          value={form.maxLoaded}
          error={errors.maxLoaded}
          onChange={(value) => setForm((prev) => ({ ...prev, maxLoaded: toFieldValue(value) }))}
          onBlur={() => commit(form)}
          onKeyDown={onEnter}
          styles={{ label: { whiteSpace: "nowrap" } }}
        />
        <Text size="xs" c="dimmed">
          As outras abas continuam abertas, mas só carregam de novo quando você clica nelas. Mais abas carregadas = mais
          memória em uso.
        </Text>
      </Stack>
    </Stack>
  );
}
