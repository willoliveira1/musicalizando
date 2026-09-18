import { Button, Center } from "@mantine/core";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import { useLocation, useRouteError } from "react-router";
import { errorFields } from "../lib/log/errors";
import { log } from "../log";
import { EmptyState } from "./EmptyState";

// errorElement da rota raiz: uma tela que quebrou ao desenhar mostra isto no
// lugar da tela de erro padrão do react-router, e o erro vai para o log.
export function RouteError() {
  const error = useRouteError();
  const location = useLocation();
  const logged = useRef(false);

  useEffect(() => {
    if (logged.current) return;
    logged.current = true;
    log.error("ui.render_error", { ...errorFields(error), path: location.pathname });
  }, [error, location.pathname]);

  return (
    <Center h="100%">
      <EmptyState
        icon={<IconAlertTriangle size={40} color="var(--mantine-color-yellow-6)" />}
        title="Algo deu errado nesta tela"
        description="O erro foi registrado no log do app."
        action={
          <Button leftSection={<IconRefresh size={16} />} onClick={() => window.location.reload()}>
            Recarregar
          </Button>
        }
      />
    </Center>
  );
}
