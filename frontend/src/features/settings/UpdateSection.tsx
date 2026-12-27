import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { IconDownload, IconRefresh } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { useApplyUpdate, useCheckUpdate, useUpdateStatus } from "../../api/update";
import { errorMessage } from "../../components/notify";
import { formatSize } from "../../lib/format";
import { Mudancas } from "./Mudancas";

// "Verificar atualizações" em Configurações → Sobre (Etapa 31).
export function UpdateSection() {
  const status = useUpdateStatus();
  const check = useCheckUpdate();
  const apply = useApplyUpdate();
  // Erro da verificação da abertura fica quieto; o de quem clicou aparece.
  const [pediu, setPediu] = useState(false);

  const data = status.data;

  // O selo "nova versão" da barra lateral chega com ?secao=atualizacoes: a
  // página abre já rolada até aqui.
  const [params] = useSearchParams();
  const alvo = params.get("secao") === "atualizacoes";
  const { key } = useLocation(); // clicar no selo de novo, já em Configurações, rola de novo
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (alvo) ref.current?.scrollIntoView({ block: "start" });
  }, [alvo, key]);

  return (
    <Stack gap="xs" ref={ref} id="atualizacoes">
      <Group justify="space-between" wrap="wrap" gap="sm">
        <Text size="sm" fw={500}>
          Atualizações
        </Text>
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} />}
          loading={check.isPending}
          disabled={apply.isPending || apply.isSuccess}
          onClick={() => {
            setPediu(true);
            check.mutate();
          }}
        >
          Verificar atualizações
        </Button>
      </Group>

      {check.isError && <Text size="sm" c="red">{errorMessage(check.error)}</Text>}

      {data?.status === "current" && (
        <Text size="sm" c="dimmed">
          Você está na versão mais recente.
        </Text>
      )}

      {data?.status === "error" && pediu && (
        <Text size="sm" c="red">
          {data.message}
        </Text>
      )}

      {data?.status === "available" && (
        <Alert variant="light" color="blue" title={`Versão ${data.latest} disponível`}>
          <Stack gap="sm">
            <Text size="sm">
              {data.mode === "patch"
                ? `Download de ${formatSize(data.downloadSize ?? 0)}, só com o que mudou.`
                : `Download de ${formatSize(data.downloadSize ?? 0)} (o aplicativo inteiro).`}
            </Text>

            {(data.releases ?? []).map((release) => (
              <Mudancas key={release.version} release={release} mostrarVersao />
            ))}

            {apply.isError && (
              <Text size="sm" c="red">
                {errorMessage(apply.error)}
              </Text>
            )}

            {data.canApply ? (
              <Group>
                <Button
                  leftSection={<IconDownload size={16} />}
                  loading={apply.isPending}
                  disabled={apply.isSuccess}
                  onClick={() => apply.mutate()}
                >
                  Atualizar e reiniciar
                </Button>
                {apply.isPending && (
                  <Text size="sm" c="dimmed">
                    Baixando…
                  </Text>
                )}
                {apply.isSuccess && (
                  <Text size="sm" c="dimmed">
                    Reiniciando…
                  </Text>
                )}
              </Group>
            ) : (
              <Text size="xs" c="dimmed">
                A atualização só funciona no app instalado, não no modo de desenvolvimento.
              </Text>
            )}
          </Stack>
        </Alert>
      )}
    </Stack>
  );
}
