import { Card, SegmentedControl, Stack, Text, Title } from "@mantine/core";
import { useSiteSettings, useUpdateSiteSettings } from "../../api/settings";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import type { CifraClubVersion } from "../../lib/sites/cookiePatch";
import { log } from "../../log";

export function SiteSettingsCard() {
  const sites = useSiteSettings();
  const update = useUpdateSiteSettings();

  const change = (version: CifraClubVersion) =>
    update.mutate(version, {
      onSuccess: () => {
        log.info("settings.cifraclub_version", { version });
        notifySuccess("Versão do Cifra Club salva");
      },
      onError: notifyError,
    });

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Sites</Title>
        <QueryState query={sites}>
          {(data) => (
            <Stack gap={6}>
              <Text size="sm" fw={500}>
                Cifra Club
              </Text>
              <SegmentedControl
                aria-label="Versão do Cifra Club"
                w={320}
                data={[
                  { value: "current", label: "Versão atual" },
                  { value: "legacy", label: "Versão anterior" },
                ]}
                value={data.cifraClubVersion}
                onChange={(value) => change(value as CifraClubVersion)}
              />
              <Text size="xs" c="dimmed">
                A versão anterior tem menos propaganda e a barra de ferramentas na lateral. A troca vale na próxima vez
                que a página carregar.
              </Text>
            </Stack>
          )}
        </QueryState>
      </Stack>
    </Card>
  );
}
