import { Card, SegmentedControl, Stack, Switch, Text, Title } from "@mantine/core";
import { useSiteSettings, useUpdateSiteSettings, type SiteSettings } from "../../api/settings";
import { QueryState } from "../../components/QueryState";
import { notifyError, notifySuccess } from "../../components/notify";
import type { CifraClubVersion } from "../../lib/sites/cookiePatch";
import { log } from "../../log";

export function SiteSettingsCard() {
  const sites = useSiteSettings();
  const update = useUpdateSiteSettings();

  const save = (next: SiteSettings, message: string) =>
    update.mutate(next, {
      onSuccess: () => notifySuccess(message),
      onError: notifyError,
    });

  return (
    <Card withBorder>
      <Stack>
        <Title order={3}>Sites</Title>
        <QueryState query={sites}>
          {(data) => (
            <Stack gap="md">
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
                  onChange={(value) => {
                    const cifraClubVersion = value as CifraClubVersion;
                    log.info("settings.cifraclub_version", { version: cifraClubVersion });
                    save({ ...data, cifraClubVersion }, "Versão do Cifra Club salva");
                  }}
                />
                <Text size="xs" c="dimmed">
                  A versão anterior tem menos propaganda e a barra de ferramentas na lateral. A troca vale na próxima
                  vez que a página carregar.
                </Text>
              </Stack>

              <Stack gap={6}>
                <Switch
                  label="Forçar tema escuro nos sites"
                  checked={data.darkTheme === "on"}
                  onChange={(event) => {
                    const darkTheme = event.currentTarget.checked ? "on" : "off";
                    log.info("settings.site_dark_theme", { darkTheme });
                    save({ ...data, darkTheme }, darkTheme === "on" ? "Tema escuro ligado" : "Tema escuro desligado");
                  }}
                />
                <Text size="xs" c="dimmed">
                  Os sites que têm tema escuro passam a abrir escuros; os que não têm são escurecidos pelo app (as
                  cores mudam de tom, mas as fotos continuam normais). Vale na próxima vez que a página carregar.
                </Text>
              </Stack>
            </Stack>
          )}
        </QueryState>
      </Stack>
    </Card>
  );
}
