import { Alert, Button, Center, Loader } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorMessage } from "./notify";

type QueryStateProps<T> = {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
};

export function QueryState<T>({ query, children }: QueryStateProps<T>) {
  if (query.isPending) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    );
  }

  if (query.isError) {
    return (
      <Alert color="red" icon={<IconAlertCircle size={18} />} title="Não foi possível carregar">
        {errorMessage(query.error)}
        <Button mt="sm" size="xs" variant="light" color="red" onClick={() => query.refetch()}>
          Tentar de novo
        </Button>
      </Alert>
    );
  }

  return <>{children(query.data as T)}</>;
}
