import { Button, Center, Group, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconExternalLink, IconWindowOff, IconX } from "@tabler/icons-react";
import { openUrl } from "../../api/desktop";
import { notifyError } from "../../components/notify";

// Tela 7: o próprio site proíbe ser exibido dentro de outro programa.
export function BlockedSite({ url, onClose }: { url: string; onClose: () => void }) {
  const host = new URL(url).host;

  return (
    <Center h="100%" p="xl">
      <Stack align="center" gap="xs" maw={520}>
        <ThemeIcon variant="transparent" color="gray" size={48}>
          <IconWindowOff size={48} stroke={1.5} />
        </ThemeIcon>
        <Text fw={600} ta="center">
          Este site não permite ser aberto dentro do app
        </Text>
        <Text c="dimmed" size="sm" ta="center">
          O bloqueio vem do próprio site ({host}). Você pode abrir o link no navegador.
        </Text>
        <Group mt="xs">
          <Button leftSection={<IconExternalLink size={16} />} onClick={() => openUrl(url).catch(notifyError)}>
            Abrir no navegador
          </Button>
          <Button variant="default" leftSection={<IconX size={16} />} onClick={onClose}>
            Fechar aba
          </Button>
        </Group>
      </Stack>
    </Center>
  );
}
