import { Box, ScrollArea, Stack } from "@mantine/core";
import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";

type PageProps = {
  title: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  scrollLabel: string;
  children: ReactNode;
};

// Título, ações e toolbar ficam fixos; só o conteúdo rola, e a barra de
// rolagem só aparece quando ele passa da altura.
export function Page({ title, actions, toolbar, scrollLabel, children }: PageProps) {
  return (
    <Stack gap={0} style={{ flex: 1, minHeight: 0 }}>
      <Box px="md" pt="md">
        <PageHeader title={title} actions={actions} />
        {toolbar && <Box mb="md">{toolbar}</Box>}
      </Box>
      <ScrollArea
        type="auto"
        offsetScrollbars="present"
        px="md"
        style={{ flex: 1, minHeight: 0 }}
        viewportProps={{ role: "region", "aria-label": scrollLabel }}
      >
        <Box pb="md">{children}</Box>
      </ScrollArea>
    </Stack>
  );
}
