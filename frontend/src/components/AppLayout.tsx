import { ActionIcon, AppShell, Box, Group, NavLink, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core";
import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconPlugConnectedX,
} from "@tabler/icons-react";
import { useState, type DragEvent, type MouseEvent } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useHealth } from "../api/health";
import { useSidebarSettings, useUpdateSidebarSettings } from "../api/settings";
import { defaultSidebarItems, moveItem, visibleItems } from "../lib/sidebar/order";
import { navScreens, settingsScreen } from "./navScreens";
import { RepertoireDrawer } from "../features/workspace/RepertoireDrawer";
import { SiteFrames } from "../features/workspace/SiteFrames";
import { TabBar } from "../features/workspace/TabBar";
import { useWorkspace } from "../features/workspace/WorkspaceProvider";

// As telas que aparecem no menu, na ordem escolhida pelo usuário, com
// "Configurações" fixo no fim (Etapa 21).
function useNavScreens() {
  const sidebar = useSidebarSettings();
  const items = sidebar.data?.items ?? defaultSidebarItems;
  const telas = visibleItems(items).map((item) => ({ id: item.id, ...navScreens[item.id] }));
  return { items, telas };
}

export function AppLayout() {
  const { sidebarCollapsed, tabs } = useWorkspace();
  const hasTabs = tabs.length > 0;

  return (
    <AppShell
      layout="alt"
      header={{ height: 40, collapsed: !hasTabs }}
      navbar={{ width: sidebarCollapsed ? 56 : 220, breakpoint: 0 }}
      padding={0}
    >
      {hasTabs && (
        <AppShell.Header>
          <TabBar />
        </AppShell.Header>
      )}

      <AppShell.Navbar p={sidebarCollapsed ? 0 : "md"}>
        {sidebarCollapsed ? <CollapsedNav /> : <ExpandedNav />}
      </AppShell.Navbar>

      <AppShell.Main h="100dvh" style={{ display: "flex", flexDirection: "column" }}>
        <Box style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Outlet />
          <SiteFrames />
          <RepertoireDrawer />
        </Box>
      </AppShell.Main>
    </AppShell>
  );
}

// Com abas abertas, "Repertório" abre e fecha a gaveta em vez de navegar; ele
// fica destacado com a gaveta aberta ou no Repertório em tela cheia.
function useNavItem() {
  const location = useLocation();
  const { tabs, drawerOpen, toggleDrawer, openFullList } = useWorkspace();

  return (path: string) => {
    if (path !== "/") {
      return { active: location.pathname === path, onClick: undefined, onDoubleClick: undefined };
    }
    const comAbas = tabs.length > 0;
    const onClick = comAbas
      ? (e: MouseEvent) => {
          e.preventDefault();
          toggleDrawer();
        }
      : undefined;
    // Clique duplo vai direto para a lista completa (Etapa 25). O primeiro
    // clique já abriu a gaveta; ela some quando a lista entra.
    const onDoubleClick = comAbas
      ? (e: MouseEvent) => {
          e.preventDefault();
          openFullList();
        }
      : undefined;
    return { active: drawerOpen || location.pathname === "/", onClick, onDoubleClick };
  };
}

function ExpandedNav() {
  const navItem = useNavItem();
  const health = useHealth();
  const { toggleSidebar } = useWorkspace();
  const { items, telas } = useNavScreens();
  const salvar = useUpdateSidebarSettings();
  // Índices dentro da lista visível: quem está sendo arrastado e onde cairia.
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<number | null>(null);

  // A lista salva inclui as escondidas; a arrastada, não. A troca acontece nas
  // posições reais da lista salva.
  const soltar = (destino: number) => {
    if (arrastando === null || arrastando === destino) return;
    const posicao = (visivel: number) => items.findIndex((item) => item.id === telas[visivel].id);
    salvar.mutate(moveItem(items, posicao(arrastando), posicao(destino)));
    setArrastando(null);
    setAlvo(null);
  };

  return (
    <>
      <Group justify="space-between" wrap="nowrap" gap="xs" mb="md">
        <Text fw={700} size="lg">
          Agrega Músicas
        </Text>
        <ActionIcon variant="subtle" color="gray" aria-label="Minimizar menu" onClick={toggleSidebar}>
          <IconLayoutSidebarLeftCollapse size={18} />
        </ActionIcon>
      </Group>

      <Stack gap={4} style={{ flex: 1 }}>
        {telas.map((tela, index) => (
          <Box
            key={tela.id}
            data-sidebar-item={tela.id}
            draggable
            onDragStart={(event: DragEvent) => {
              // Sem isto o Firefox/WebView2 não inicia o arrasto.
              event.dataTransfer.setData("text/plain", tela.id);
              event.dataTransfer.effectAllowed = "move";
              setArrastando(index);
            }}
            onDragOver={(event: DragEvent) => {
              event.preventDefault();
              setAlvo(index);
            }}
            onDrop={(event: DragEvent) => {
              event.preventDefault();
              soltar(index);
            }}
            onDragEnd={() => {
              setArrastando(null);
              setAlvo(null);
            }}
            style={{
              opacity: arrastando === index ? 0.4 : 1,
              cursor: arrastando === null ? undefined : "grabbing",
              // Onde o item vai cair.
              borderTop:
                alvo === index && arrastando !== null && arrastando > index
                  ? "2px solid var(--mantine-primary-color-filled)"
                  : "2px solid transparent",
              borderBottom:
                alvo === index && arrastando !== null && arrastando < index
                  ? "2px solid var(--mantine-primary-color-filled)"
                  : "2px solid transparent",
            }}
          >
            <NavItemLink tela={tela} item={navItem(tela.path)} />
          </Box>
        ))}

        <NavItemLink tela={settingsScreen} item={navItem(settingsScreen.path)} />
      </Stack>

      {health.isError ? (
        <Text size="xs" c="red">
          API offline
        </Text>
      ) : (
        health.data && (
          <Text size="xs" c="dimmed">
            v{health.data.version} · API ok
          </Text>
        )
      )}
    </>
  );
}

// O item do menu: os dois usos (as telas arrastáveis e as Configurações) têm
// os mesmos adornos.
function NavItemLink({
  tela,
  item,
}: {
  tela: { label: string; path: string; icon: typeof IconPlugConnectedX };
  item: ReturnType<ReturnType<typeof useNavItem>>;
}) {
  return (
    <NavLink
      component={Link}
      to={tela.path}
      draggable={false}
      label={tela.label}
      leftSection={<tela.icon size={18} />}
      active={item.active}
      onClick={item.onClick}
      onDoubleClick={item.onDoubleClick}
    />
  );
}

// Recolhido só mostra ícones: a ordem e as escondidas valem igual, mas não se
// arrasta aqui — o alvo é pequeno demais para valer a pena.
function CollapsedNav() {
  const navItem = useNavItem();
  const health = useHealth();
  const { toggleSidebar } = useWorkspace();
  const { telas } = useNavScreens();

  return (
    <Stack align="center" gap={6} py={14} style={{ flex: 1 }}>
      <ActionIcon variant="light" size={36} aria-label="Expandir menu" onClick={toggleSidebar} mb={10}>
        <IconLayoutSidebarLeftExpand size={20} />
      </ActionIcon>

      {[...telas, settingsScreen].map((item) => {
        const { active, onClick, onDoubleClick } = navItem(item.path);
        return (
          <Tooltip key={item.path} label={item.label} position="right">
            <ActionIcon
              component={Link}
              to={item.path}
              size={36}
              variant={active ? "light" : "subtle"}
              color={active ? undefined : "gray"}
              aria-label={item.label}
              data-active={active || undefined}
              onClick={onClick}
              onDoubleClick={onDoubleClick}
            >
              <item.icon size={20} />
            </ActionIcon>
          </Tooltip>
        );
      })}

      {health.isError && (
        <Tooltip label="API offline" position="right">
          <ThemeIcon variant="transparent" color="red" size={36} role="img" aria-label="API offline" mt="auto">
            <IconPlugConnectedX size={20} />
          </ThemeIcon>
        </Tooltip>
      )}
    </Stack>
  );
}
