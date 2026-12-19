import { List, Stack, Text } from "@mantine/core";
import type { Release } from "../../api/changelog";

// A lista de novidades de uma versão: usada nas Novidades de Sobre e nas
// versões novas da atualização.
export function Mudancas({ release, mostrarVersao }: { release: Release; mostrarVersao?: boolean }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {mostrarVersao ? `Versão ${release.version} — ${release.date}` : release.date}
      </Text>
      <List size="sm" spacing={2}>
        {release.changes.map((mudanca) => (
          <List.Item key={mudanca}>{mudanca}</List.Item>
        ))}
      </List>
    </Stack>
  );
}
