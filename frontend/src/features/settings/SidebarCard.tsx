import { Card, Stack, Switch, Text, Title } from "@mantine/core";
import { useSidebarSettings, useUpdateSidebarSettings } from "../../api/settings";
import { navScreens } from "../../components/navScreens";
import { QueryState } from "../../components/QueryState";
import { notifyError } from "../../components/notify";
import { toggleHidden, type SidebarId } from "../../lib/sidebar/order";
import { log } from "../../log";

// Quais telas aparecem no menu lateral (Etapa 21). A ordem se muda arrastando
// na própria sidebar; aqui é só mostrar/esconder.
export function SidebarCard() {
  const sidebar = useSidebarSettings();
  const salvar = useUpdateSidebarSettings();

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Menu lateral</Title>
        <QueryState query={sidebar}>
          {(data) => (
            <Stack gap="xs">
              {data.items.map((item) => (
                <Switch
                  key={item.id}
                  label={navScreens[item.id].label}
                  checked={!item.hidden}
                  onChange={() => {
                    log.info("sidebar.toggle_hidden", { id: item.id, hidden: !item.hidden });
                    salvar.mutate(toggleHidden(data.items, item.id as SidebarId), { onError: notifyError });
                  }}
                />
              ))}
              <Text size="xs" c="dimmed">
                Desligue as telas que você não usa para elas saírem do menu — o recurso continua funcionando, só deixa
                de aparecer ali. Para trocar a ordem, arraste os itens na própria barra lateral. "Configurações" fica
                sempre no fim.
              </Text>
            </Stack>
          )}
        </QueryState>
      </Stack>
    </Card>
  );
}
